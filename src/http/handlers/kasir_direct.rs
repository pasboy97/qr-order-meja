use laravel::auth::Authenticated;
use laravel::db;
use laravel::prelude::*;
use serde_json::{Value, json};

use crate::actions::cash::record_cash_payment;
use crate::actions::order_items::OrderLine;
use crate::actions::orders::{self, OrderDraft};
use crate::actions::payments;
use crate::actions::shift;
use crate::actions::sumopod_settings;
use crate::config::SumoPod;
use crate::models::{Pengaturan, Staf};
use crate::services::sumopod;
use crate::support::qr;

#[laravel::input]
#[serde(rename_all = "camelCase")]
#[validate(authenticated)]
pub struct DirectOrder {
    tipe: String,
    meja_id: Option<i64>,
    nama_pelanggan: Option<String>,
    items: Vec<OrderLine>,
    metode: String,
}

#[derive(db::FromRow)]
struct MejaRow {
    id: i64,
    nama: String,
}

fn normalisasi_nama(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
}

async fn discard_order(pesanan_id: i64) -> laravel::Result<()> {
    db::transaction(async |tx| {
        db::query!(
            tx,
            "DELETE FROM item_pesanan_modifier
             WHERE item_pesanan_id IN (SELECT id FROM item_pesanan WHERE pesanan_id = {pesanan_id})"
        )
        .delete()
        .await?;
        db::query!(tx, "DELETE FROM item_pesanan WHERE pesanan_id = {pesanan_id}")
            .delete()
            .await?;
        db::query!(tx, "DELETE FROM pembayaran WHERE pesanan_id = {pesanan_id}")
            .delete()
            .await?;
        db::query!(
            tx,
            "DELETE FROM pesanan WHERE id = {pesanan_id} AND status = 'menunggu_pembayaran'"
        )
        .delete()
        .await?;

        Ok(())
    })
    .await
}

async fn discard_or_log(pesanan_id: i64) {
    if let Err(error) = discard_order(pesanan_id).await {
        tracing::warn!(pesanan_id, error = %error, "Pesanan langsung QRIS gagal dibatalkan setelah pembayaran gagal");
    }
}

pub async fn store(staf: Authenticated<Staf>, Valid(input): Valid<DirectOrder>) -> laravel::Result<Json<Value>> {
    let tipe = input.tipe.to_ascii_lowercase();
    let metode = input.metode.to_ascii_lowercase();

    if !matches!(tipe.as_str(), "dine_in" | "takeaway") {
        return Err(laravel::abort_with(422, "Tipe pesanan harus dine_in atau takeaway."));
    }

    if !matches!(metode.as_str(), "tunai" | "qris") {
        return Err(laravel::abort_with(422, "Metode pembayaran harus tunai atau qris."));
    }

    let nama_pelanggan = normalisasi_nama(input.nama_pelanggan.as_deref());

    if nama_pelanggan.as_deref().is_some_and(|nama| nama.chars().count() > 100) {
        return Err(laravel::abort_with(422, "Nama pelanggan maksimal 100 karakter."));
    }

    let (meja_id, meja_nama) = if tipe == "dine_in" {
        let meja_id = input
            .meja_id
            .ok_or_else(|| laravel::abort_with(422, "Pilih meja untuk pesanan di tempat."))?;
        let meja = db::query!("SELECT id, nama FROM meja WHERE id = {meja_id} AND aktif = 1")
            .select_one_as::<MejaRow>()
            .await?
            .ok_or_else(|| laravel::abort_with(422, "Meja tidak ditemukan atau tidak aktif."))?;

        (Some(meja.id), meja.nama)
    } else {
        (None, "Take Away".to_owned())
    };

    let pengaturan = Pengaturan::current().await?;
    let now = laravel::now().timestamp().as_second();
    let date = laravel::now().strftime("%y%m%d").to_string();
    let table = meja_nama.clone();
    let kasir_id = staf.id;

    if metode == "tunai" {
        let (_, kode, biaya) = db::transaction(async |tx| {
            shift::require_active(tx, kasir_id).await?;

            let (pesanan_id, kode, biaya) = orders::create(
                tx,
                OrderDraft {
                    meja_id,
                    bill_id: None,
                    status: "dibayar",
                    tipe: &tipe,
                    nama_pelanggan: nama_pelanggan.as_deref(),
                    dibayar_pada: Some(now),
                    items: &input.items,
                    pengaturan: &pengaturan,
                    pelanggan_hp: None,
                    pelanggan_email: None,
                },
                now,
                &date,
            )
            .await?;

            record_cash_payment(tx, pesanan_id, None, &kode, biaya.total, now, kasir_id).await?;

            Ok((pesanan_id, kode, biaya))
        })
        .await?;

        return Ok(Json(json!({
            "kode": kode,
            "status": "dibayar",
            "tipe": tipe,
            "table": table,
            "namaPelanggan": nama_pelanggan,
            "total": biaya.total,
            "createdAt": now,
            "paymentStatus": "tunai",
        })));
    }

    let config = laravel::config();
    let sumopod = sumopod_settings::resolve().await?;
    let api_key = sumopod.api_key.clone();
    let base_url = sumopod.base_url.clone();
    let expiry_seconds = config.section::<SumoPod>().qris_expiry_minutes.max(1) * 60;
    let app_url = config.app.url.trim_end_matches('/').to_owned();
    let expires_at = now + expiry_seconds;

    let (pesanan_id, kode, biaya) = db::transaction(async |tx| {
        let (pesanan_id, kode, biaya) = orders::create(
            tx,
            OrderDraft {
                meja_id,
                bill_id: None,
                status: "menunggu_pembayaran",
                tipe: &tipe,
                nama_pelanggan: nama_pelanggan.as_deref(),
                dibayar_pada: None,
                items: &input.items,
                pengaturan: &pengaturan,
                pelanggan_hp: None,
                pelanggan_email: None,
            },
            now,
            &date,
        )
        .await?;

        let kode_db = kode.as_str();
        let placeholder_id = kode_db;
        let empty_qr = "";
        let total = biaya.total;

        db::query!(
            tx,
            "INSERT INTO pembayaran
                (pesanan_id, sumopod_order_id, transaksi_id, qr_url, payment_code, nominal, status_sumopod, kedaluwarsa_pada)
             VALUES
                ({pesanan_id}, {placeholder_id}, NULL, {empty_qr}, NULL, {total}, 'pending', {expires_at})"
        )
        .insert()
        .await?;

        Ok((pesanan_id, kode, biaya))
    })
    .await?;

    let return_url = format!("{app_url}/kasir");
    let payment_result = match api_key.as_deref() {
        Some(api_key) => {
            sumopod::create_payment(&base_url, api_key, &kode, biaya.total, &return_url, &return_url).await
        }
        None => Err(laravel::Error::msg("SUMOPOD_API_KEY belum diisi di environment.")),
    };

    let payment = match payment_result {
        Ok(payment) if payment.payment_link_url.is_some() => payment,
        Ok(_) => {
            discard_or_log(pesanan_id).await;
            return Err(laravel::abort_with(
                502,
                "QRIS belum bisa dibuat karena SumoPod tidak mengembalikan tautan pembayaran. Pesanan tidak diteruskan.",
            ));
        }
        Err(error) => {
            tracing::warn!(kode = %kode, error = %error, "Pembuatan QRIS pesanan langsung gagal");
            discard_or_log(pesanan_id).await;
            return Err(laravel::abort_with(
                502,
                "QRIS belum bisa dibuat. Pesanan tidak diteruskan, coba lagi atau bayar tunai.",
            ));
        }
    };

    if let Err(error) = payments::store_qris_payment(pesanan_id, &payment).await {
        tracing::warn!(kode = %kode, error = %error, "Data pembayaran QRIS pesanan langsung gagal disimpan");
        discard_or_log(pesanan_id).await;
        return Err(laravel::abort_with(
            502,
            "QRIS belum bisa disimpan. Pesanan tidak diteruskan, coba lagi atau bayar tunai.",
        ));
    }

    let payment_link_url = payment.payment_link_url.clone().unwrap_or_default();
    let qr_svg = match qr::svg(&payment_link_url) {
        Ok(svg) => Some(svg),
        Err(error) => {
            tracing::warn!(kode = %kode, error = %error, "QR pesanan langsung gagal dibuat");
            None
        }
    };

    Ok(Json(json!({
        "kode": kode,
        "status": "menunggu_pembayaran",
        "tipe": tipe,
        "table": table,
        "namaPelanggan": nama_pelanggan,
        "total": biaya.total,
        "createdAt": now,
        "paymentStatus": payment.status,
        "amountGross": payment.amount_gross,
        "fee": payment.fee,
        "paymentLinkUrl": payment_link_url,
        "qrSvg": qr_svg,
    })))
}
