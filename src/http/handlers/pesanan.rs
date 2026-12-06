use std::time::{Duration, Instant};

use laravel::db;
use laravel::head::{self, Head};
use laravel::http::Created;
use laravel::http::sse::{Event, EventStream};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::task;
use laravel::time::ToSpan;
use serde::Serialize;
use serde_json::{Value, json};

use crate::actions::orders::{self, OrderDraft};
use crate::actions::payments;
use crate::actions::sumopod_settings;
use crate::config::SumoPod;
use crate::models::Pengaturan;
use crate::services::sumopod;
use crate::support::qr;

const PING_INTERVAL: Duration = Duration::from_secs(25);

#[laravel::input]
#[serde(rename_all = "camelCase")]
struct NewOrder {
    token_meja: String,
    items: Vec<crate::actions::order_items::OrderLine>,
    #[serde(default)]
    nama_pelanggan: Option<String>,
    #[serde(default)]
    metode: Option<String>,
    #[serde(default)]
    pelanggan_hp: Option<String>,
    #[serde(default)]
    pelanggan_email: Option<String>,
}

#[derive(db::FromRow)]
struct MejaRow {
    id: i64,
}

#[derive(db::FromRow)]
struct OrderRow {
    id: i64,
    kode: String,
    status: String,
    subtotal: i64,
    pajak: i64,
    service: i64,
    total: i64,
    pajak_persen: i64,
    service_persen: i64,
    mode_pajak: String,
    pelanggan_hp: Option<String>,
    pelanggan_email: Option<String>,
    tipe: String,
    nama_pelanggan: Option<String>,
    dibuat_pada: i64,
    meja_nama: Option<String>,
}

#[derive(db::FromRow, Serialize)]
#[serde(rename_all = "camelCase")]
struct OrderModifier {
    nama_grup: String,
    nama_opsi: String,
    harga_tambahan: i64,
}

#[derive(db::FromRow)]
struct OrderItemRow {
    id: i64,
    nama: String,
    harga: i64,
    jumlah: i64,
    catatan: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct OrderItem {
    id: i64,
    nama: String,
    harga: i64,
    jumlah: i64,
    catatan: Option<String>,
    modifiers: Vec<OrderModifier>,
}

#[derive(db::FromRow)]
struct PaymentRow {
    qr_url: String,
    payment_link_url: Option<String>,
    amount_gross: Option<i64>,
    fee: Option<i64>,
    status_sumopod: String,
    kedaluwarsa_pada: i64,
}

async fn expire_pending_orders() -> laravel::Result<()> {
    let config = laravel::config();
    let sumopod = config.section::<SumoPod>();
    let expiry_seconds = sumopod.qris_expiry_minutes.max(1) * 60;
    let now = laravel::now().timestamp().as_second();
    let status = "kedaluwarsa";

    db::query!(
        "UPDATE pesanan
         SET status = {status}
         WHERE status = 'menunggu_pembayaran'
           AND dibuat_pada + {expiry_seconds} < {now}"
    )
    .update()
    .await?;

    Ok(())
}

fn invalid_order(message: impl Into<String>) -> laravel::Error {
    laravel::abort_with(422, message)
}

pub async fn show(Params(kode): Params<String>) -> laravel::Result<Page> {
    expire_pending_orders().await?;

    let kode_ref = kode.as_str();
    let order = db::query!(
        "SELECT p.id, p.kode, p.status,
                CASE WHEN p.subtotal > 0 THEN p.subtotal ELSE p.total END AS subtotal,
                p.pajak, p.service, p.total, p.pajak_persen, p.service_persen, p.mode_pajak,
                p.pelanggan_hp, p.pelanggan_email, p.tipe, p.nama_pelanggan,
                p.dibuat_pada, m.nama AS meja_nama
         FROM pesanan p
         LEFT JOIN meja m ON m.id = p.meja_id
         WHERE p.kode = {kode_ref}"
    )
    .select_one_as::<OrderRow>()
    .await?
    .ok_or_else(|| laravel::abort(404))?;

    let pesanan_id = order.id;
    let item_rows = db::query!(
        "SELECT id, nama_menu AS nama, harga, jumlah, catatan
         FROM item_pesanan
         WHERE pesanan_id = {pesanan_id}
         ORDER BY id"
    )
    .select_as::<OrderItemRow>()
    .await?;

    let mut items = Vec::with_capacity(item_rows.len());

    for row in item_rows {
        let item_id = row.id;
        let modifiers = db::query!(
            "SELECT nama_grup, nama_opsi, harga_tambahan
             FROM item_pesanan_modifier
             WHERE item_pesanan_id = {item_id}
             ORDER BY id"
        )
        .select_as::<OrderModifier>()
        .await?;

        items.push(OrderItem {
            id: row.id,
            nama: row.nama,
            harga: row.harga,
            jumlah: row.jumlah,
            catatan: row.catatan,
            modifiers,
        });
    }

    let payment = db::query!(
        "SELECT qr_url, payment_link_url, amount_gross, fee, status_sumopod, kedaluwarsa_pada
         FROM pembayaran
         WHERE pesanan_id = {pesanan_id}"
    )
    .select_one_as::<PaymentRow>()
    .await?;

    let config = laravel::config();
    let sumopod = config.section::<SumoPod>();
    let expiry_seconds = sumopod.qris_expiry_minutes.max(1) * 60;
    let expires_at = payment
        .as_ref()
        .map(|payment| payment.kedaluwarsa_pada)
        .unwrap_or(order.dibuat_pada + expiry_seconds);
    let payment_link_url = payment.as_ref().and_then(|payment| {
        payment
            .payment_link_url
            .clone()
            .filter(|url| !url.is_empty())
            .or_else(|| (!payment.qr_url.is_empty()).then(|| payment.qr_url.clone()))
    });
    let payment_amount = payment
        .as_ref()
        .and_then(|payment| payment.amount_gross)
        .unwrap_or(order.total);
    let payment_fee = payment.as_ref().and_then(|payment| payment.fee);
    let qr_source = payment_link_url.as_deref();
    let qr_svg = match qr_source {
        Some(source) => match qr::svg(source) {
            Ok(svg) => Some(svg),
            Err(error) => {
                tracing::warn!(kode = %order.kode, error = %error, "QR pembayaran gagal dibuat");
                None
            }
        },
        None => None,
    };
    let payment_status = payment.map(|payment| payment.status_sumopod);
    let table_name = order.meja_nama.unwrap_or_else(|| "Take Away".to_owned());

    head::merge(Head::new().title(format!("Pembayaran Pesanan {kode}")));

    Ok(inertia::render(
        "Pesanan/Show",
        props! {
            tableName => table_name,
            orderCode => order.kode,
            tipe => order.tipe,
            namaPelanggan => order.nama_pelanggan,
            status => order.status,
            subtotal => order.subtotal,
            pajak => order.pajak,
            service => order.service,
            total => order.total,
            pajakPersen => order.pajak_persen,
            servicePersen => order.service_persen,
            modePajak => order.mode_pajak,
            pelangganHp => order.pelanggan_hp,
            pelangganEmail => order.pelanggan_email,
            expiresAt => expires_at,
            items => items,
            paymentStatus => payment_status,
            paymentAmount => payment_amount,
            paymentFee => payment_fee,
            paymentLinkUrl => payment_link_url,
            qrSvg => qr_svg,
        },
    ))
}

pub async fn stream(Params(kode): Params<String>) -> laravel::Result<EventStream> {
    expire_pending_orders().await?;

    let kode_ref = kode.as_str();
    let row = db::query!("SELECT status FROM pesanan WHERE kode = {kode_ref}")
        .select_one()
        .await?
        .ok_or_else(|| laravel::abort(404))?;
    let initial: String = row.try_get("status")?;

    Ok(EventStream::channel(async move |sender| {
        let mut status = initial;
        sender
            .send(Event::new("status", Json(json!({ "status": status }))))
            .await?;
        let mut last_ping = Instant::now();

        loop {
            task::sleep(2.seconds()).await;
            expire_pending_orders().await?;

            let kode_ref = kode.as_str();
            let row = db::query!("SELECT status FROM pesanan WHERE kode = {kode_ref}")
                .select_one()
                .await?;
            let Some(row) = row else {
                break;
            };
            let next: String = row.try_get("status")?;

            if next != status {
                status = next;
                sender
                    .send(Event::new("status", Json(json!({ "status": status }))))
                    .await?;
            }

            if last_ping.elapsed() >= PING_INTERVAL {
                sender.send(Event::new("ping", Json(json!({ "status": "ok" })))).await?;
                last_ping = Instant::now();
            }
        }

        Ok(())
    }))
}

fn normalisasi_kontak(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
}

fn validasi_kontak(hp: Option<&str>, email: Option<&str>) -> laravel::Result<()> {
    if hp.is_some_and(|hp| hp.chars().count() > 30) {
        return Err(invalid_order("Nomor HP maksimal 30 karakter."));
    }

    if let Some(email) = email
        && (email.chars().count() > 255
            || !email.contains('@')
            || email.starts_with('@')
            || email.ends_with('@')
            || email.chars().any(char::is_whitespace))
    {
        return Err(invalid_order("Email tidak valid. Periksa kembali alamat email Anda."));
    }

    Ok(())
}

pub async fn store(request: Request) -> laravel::Result<Created<Value>> {
    let input: NewOrder = request.parse()?;
    let nama_pelanggan = normalisasi_kontak(input.nama_pelanggan.as_deref());
    let pelanggan_hp = normalisasi_kontak(input.pelanggan_hp.as_deref());
    let pelanggan_email = normalisasi_kontak(input.pelanggan_email.as_deref());

    if nama_pelanggan.as_deref().is_some_and(|nama| nama.chars().count() > 100) {
        return Err(invalid_order("Nama pelanggan maksimal 100 karakter."));
    }

    let metode = input.metode.as_deref().unwrap_or("qris").trim().to_ascii_lowercase();

    if !matches!(metode.as_str(), "qris" | "tunai") {
        return Err(invalid_order("Metode pembayaran harus tunai atau qris."));
    }

    let cash = metode == "tunai";

    validasi_kontak(pelanggan_hp.as_deref(), pelanggan_email.as_deref())?;
    let pengaturan = Pengaturan::current().await?;

    let now = laravel::now();
    let now_seconds = now.timestamp().as_second();
    let date = now.strftime("%y%m%d").to_string();
    let token = input.token_meja.as_str();
    let config = laravel::config();
    let sumopod = sumopod_settings::resolve().await?;
    let api_key = sumopod.api_key.clone();
    let base_url = sumopod.base_url.clone();
    let expiry_seconds = config.section::<SumoPod>().qris_expiry_minutes.max(1) * 60;
    let app_url = config.app.url.trim_end_matches('/').to_owned();
    let expires_at = now_seconds + expiry_seconds;

    let (kode, total, pesanan_id) = db::transaction(async |tx| {
        let meja = db::query!(
            tx,
            "SELECT id FROM meja WHERE token = {token} AND aktif = 1"
        )
        .select_one_as::<MejaRow>()
        .await?
        .ok_or_else(|| invalid_order("Meja tidak ditemukan. Minta bantuan staf."))?;

        let (pesanan_id, kode, biaya) = orders::create(
            tx,
            OrderDraft {
                meja_id: Some(meja.id),
                bill_id: None,
                status: "menunggu_pembayaran",
                tipe: "dine_in",
                nama_pelanggan: nama_pelanggan.as_deref(),
                dibayar_pada: None,
                items: &input.items,
                pengaturan: &pengaturan,
                pelanggan_hp: pelanggan_hp.as_deref(),
                pelanggan_email: pelanggan_email.as_deref(),
            },
            now_seconds,
            &date,
        )
        .await?;

        let total = biaya.total;
        let kode_db = kode.as_str();
        let cash_id = format!("TUNAI-{kode}");
        let placeholder_id = if cash { cash_id.as_str() } else { kode_db };
        let empty_qr = "";
        let payment_status = if cash { "tunai" } else { "pending" };

        db::query!(
            tx,
            "INSERT INTO pembayaran
                (pesanan_id, sumopod_order_id, transaksi_id, qr_url, payment_code, nominal, status_sumopod, kedaluwarsa_pada)
             VALUES
                ({pesanan_id}, {placeholder_id}, NULL, {empty_qr}, NULL, {total}, {payment_status}, {expires_at})"
        )
        .insert()
        .await?;

        Ok((kode, total, pesanan_id))
    })
    .await?;

    if cash {
        return Ok(Created(json!({
            "kode": kode,
            "total": total,
        })));
    }

    let success_url = format!("{app_url}/pesanan/{kode}");
    let payment_result = match api_key.as_deref() {
        Some(api_key) => sumopod::create_payment(&base_url, api_key, &kode, total, &success_url, &success_url).await,
        None => Err(laravel::Error::msg("SUMOPOD_API_KEY belum diisi di environment.")),
    };

    match payment_result {
        Ok(payment) => {
            if payment.payment_link_url.is_none() {
                tracing::warn!(
                    kode = %kode,
                    "SumoPod tidak mengembalikan tautan pembayaran"
                );

                if let Err(error) = payments::mark_failed(pesanan_id).await {
                    tracing::warn!(
                        kode = %kode,
                        error = %error,
                        "Status pembayaran gagal disimpan"
                    );
                }
            } else if let Err(error) = payments::store_qris_payment(pesanan_id, &payment).await {
                tracing::warn!(
                    kode = %kode,
                    error = %error,
                    "Data pembayaran SumoPod gagal disimpan"
                );
            }
        }
        Err(error) => {
            tracing::warn!(
                kode = %kode,
                error = %error,
                "Pembuatan pembayaran SumoPod gagal"
            );

            if let Err(update_error) = payments::mark_failed(pesanan_id).await {
                tracing::warn!(
                    kode = %kode,
                    error = %update_error,
                    "Status pembayaran gagal disimpan"
                );
            }
        }
    }

    Ok(Created(json!({
        "kode": kode,
        "total": total,
    })))
}
