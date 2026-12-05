use laravel::auth::Authenticated;
use laravel::db;
use laravel::http::Created;
use laravel::prelude::*;
use serde::Serialize;
use serde_json::{Value, json};

use crate::actions::cash::record_cash_payment;
use crate::actions::menu_catalog::{MenuView, menu_catalog};
use crate::actions::order_items::OrderLine;
use crate::actions::orders::{self, OrderDraft};
use crate::actions::shift;
use crate::actions::sumopod_settings;
use crate::config::SumoPod;
use crate::models::{Pengaturan, Staf};
use crate::services::sumopod;
use crate::support::qr;

#[laravel::input]
#[serde(rename_all = "camelCase")]
#[validate(authenticated)]
pub struct CreateBill {
    meja_id: i64,
    #[serde(default)]
    nama_pelanggan: Option<String>,
    items: Vec<OrderLine>,
}

#[laravel::input]
#[serde(rename_all = "camelCase")]
#[validate(authenticated)]
pub struct AddBillOrder {
    #[serde(default)]
    nama_pelanggan: Option<String>,
    items: Vec<OrderLine>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct CloseBill {
    metode: String,
}

#[derive(db::FromRow)]
struct MejaRow {
    id: i64,
}

#[derive(db::FromRow)]
struct BillRow {
    kode: String,
    meja_id: i64,
    meja_nama: String,
}

#[derive(db::FromRow)]
struct BillOrderRow {
    id: i64,
    kode: String,
    status: String,
    total: i64,
    dibuat_pada: i64,
}

#[derive(db::FromRow)]
struct BillItemRow {
    id: i64,
    name: String,
    price: i64,
    quantity: i64,
    catatan: Option<String>,
}

#[derive(db::FromRow, Serialize)]
#[serde(rename_all = "camelCase")]
struct BillModifier {
    nama_grup: String,
    nama_opsi: String,
    harga_tambahan: i64,
}

#[derive(Serialize)]
struct BillItem {
    name: String,
    price: i64,
    quantity: i64,
    catatan: Option<String>,
    modifiers: Vec<BillModifier>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct BillOrder {
    id: i64,
    code: String,
    status: String,
    total: i64,
    created_at: i64,
    items: Vec<BillItem>,
}

#[derive(db::FromRow)]
struct BillPaymentRow {
    status_sumopod: String,
    payment_link_url: Option<String>,
    qr_url: String,
    amount_gross: Option<i64>,
}

#[derive(db::FromRow)]
struct PendingBillPayment {
    status_sumopod: String,
    payment_link_url: Option<String>,
    qr_url: String,
    amount_gross: Option<i64>,
    fee: Option<i64>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenBill {
    code: String,
    table_id: i64,
    table_name: String,
    total: i64,
    orders: Vec<BillOrder>,
    payment_status: Option<String>,
    payment_link_url: Option<String>,
    qr_svg: Option<String>,
    payment_amount: Option<i64>,
}

#[derive(db::FromRow, Serialize)]
pub struct TableOption {
    id: i64,
    nama: String,
}

#[derive(db::FromRow)]
struct BillCloseOrder {
    id: i64,
    kode: String,
    total: i64,
}

#[derive(db::FromRow)]
struct OpenBillRow {
    id: i64,
    kode: String,
}

async fn load_bill(bill_id: i64) -> laravel::Result<OpenBill> {
    let bill = db::query!(
        "SELECT b.id, b.kode, b.meja_id, m.nama AS meja_nama
         FROM bill b
         JOIN meja m ON m.id = b.meja_id
         WHERE b.id = {bill_id}"
    )
    .select_one_as::<BillRow>()
    .await?
    .ok_or_else(|| laravel::abort(404))?;

    let rows = db::query!(
        "SELECT id, kode, status, total, dibuat_pada
         FROM pesanan
         WHERE bill_id = {bill_id}
         ORDER BY id"
    )
    .select_as::<BillOrderRow>()
    .await?;

    let mut orders = Vec::with_capacity(rows.len());
    let mut total = 0_i64;

    for row in rows {
        let pesanan_id = row.id;
        let item_rows = db::query!(
            "SELECT id, nama_menu AS name, harga AS price, jumlah AS quantity, catatan
             FROM item_pesanan
             WHERE pesanan_id = {pesanan_id}
             ORDER BY id"
        )
        .select_as::<BillItemRow>()
        .await?;
        let mut items = Vec::with_capacity(item_rows.len());

        for item in item_rows {
            let item_id = item.id;
            let modifiers = db::query!(
                "SELECT nama_grup, nama_opsi, harga_tambahan
                 FROM item_pesanan_modifier
                 WHERE item_pesanan_id = {item_id}
                 ORDER BY id"
            )
            .select_as::<BillModifier>()
            .await?;

            items.push(BillItem {
                name: item.name,
                price: item.price,
                quantity: item.quantity,
                catatan: item.catatan,
                modifiers,
            });
        }

        total += row.total;
        orders.push(BillOrder {
            id: row.id,
            code: row.kode,
            status: row.status,
            total: row.total,
            created_at: row.dibuat_pada,
            items,
        });
    }

    let payment = db::query!(
        "SELECT status_sumopod, payment_link_url, qr_url, amount_gross
         FROM pembayaran
         WHERE bill_id = {bill_id}
         ORDER BY id DESC
         LIMIT 1"
    )
    .select_one_as::<BillPaymentRow>()
    .await?;

    let payment_link_url = payment.as_ref().and_then(|payment| {
        payment
            .payment_link_url
            .clone()
            .filter(|url| !url.is_empty())
            .or_else(|| (!payment.qr_url.is_empty()).then(|| payment.qr_url.clone()))
    });
    let qr_svg = payment_link_url.as_deref().and_then(|url| match qr::svg(url) {
        Ok(svg) => Some(svg),
        Err(error) => {
            tracing::warn!(bill = %bill.kode, error = %error, "QR bill gagal dibuat");
            None
        }
    });
    let payment_status = payment.as_ref().map(|payment| payment.status_sumopod.clone());
    let payment_amount = payment.as_ref().and_then(|payment| payment.amount_gross);

    Ok(OpenBill {
        code: bill.kode,
        table_id: bill.meja_id,
        table_name: bill.meja_nama,
        total,
        orders,
        payment_status,
        payment_link_url,
        qr_svg,
        payment_amount,
    })
}

async fn generate_bill_code(
    tx: &mut laravel::db::AnyTransaction<'_>,
    meja_id: i64,
    date: &str,
) -> laravel::Result<String> {
    loop {
        let suffix = laravel::str::random(4).to_uppercase();
        let candidate = format!("BILL-{meja_id}-{date}-{suffix}");
        let candidate_ref = candidate.as_str();
        let exists = db::query!(tx, "SELECT 1 FROM bill WHERE kode = {candidate_ref}")
            .select_one()
            .await?;

        if exists.is_none() {
            return Ok(candidate);
        }
    }
}

async fn open_bill_for_meja(
    tx: &mut laravel::db::AnyTransaction<'_>,
    meja_id: i64,
) -> laravel::Result<Option<OpenBillRow>> {
    db::query!(
        tx,
        "SELECT id, kode FROM bill WHERE meja_id = {meja_id} AND status = 'open'"
    )
    .select_one_as::<OpenBillRow>()
    .await
}

fn normalisasi_nama_pelanggan(value: Option<&str>) -> laravel::Result<Option<String>> {
    let nama = value
        .map(str::trim)
        .filter(|nama| !nama.is_empty())
        .map(ToOwned::to_owned);

    if nama.as_deref().is_some_and(|nama| nama.chars().count() > 100) {
        return Err(laravel::abort_with(422, "Nama pelanggan maksimal 100 karakter."));
    }

    Ok(nama)
}

pub async fn tables() -> laravel::Result<Json<Vec<TableOption>>> {
    let rows = db::query!("SELECT id, nama FROM meja WHERE aktif = 1 ORDER BY id")
        .select_as::<TableOption>()
        .await?;

    Ok(Json(rows))
}

pub async fn menu() -> laravel::Result<Json<Vec<MenuView>>> {
    Ok(Json(menu_catalog().await?))
}

pub async fn index() -> laravel::Result<Json<Vec<OpenBill>>> {
    let ids = db::query!("SELECT id FROM bill WHERE status = 'open' ORDER BY dibuat_pada ASC, id ASC")
        .select_as::<i64>()
        .await?;

    let mut bills = Vec::with_capacity(ids.len());

    for id in ids {
        bills.push(load_bill(id).await?);
    }

    Ok(Json(bills))
}

pub async fn store(Valid(input): Valid<CreateBill>) -> laravel::Result<Created<OpenBill>> {
    let now = laravel::now().timestamp().as_second();
    let date = laravel::now().strftime("%y%m%d").to_string();
    let meja_id = input.meja_id;
    let nama_pelanggan = normalisasi_nama_pelanggan(input.nama_pelanggan.as_deref())?;
    let pengaturan = Pengaturan::current().await?;

    let bill_id = db::transaction(async |tx| {
        let meja = db::query!(tx, "SELECT id FROM meja WHERE id = {meja_id} AND aktif = 1")
            .select_one_as::<MejaRow>()
            .await?
            .ok_or_else(|| laravel::abort_with(422, "Meja tidak ditemukan atau tidak aktif."))?;

        if open_bill_for_meja(tx, meja.id).await?.is_some() {
            return Err(laravel::abort_with(409, "Meja ini sudah punya bill terbuka."));
        }

        let bill_kode = generate_bill_code(tx, meja.id, &date).await?;
        let bill_kode_ref = bill_kode.as_str();

        let bill_id = db::query!(
            tx,
            "INSERT INTO bill (kode, meja_id, status, dibuat_pada)
             VALUES ({bill_kode_ref}, {meja_id}, 'open', {now})
             RETURNING id"
        )
        .insert_returning_id()
        .await?
        .ok_or_else(|| laravel::Error::msg("ID bill tidak diterima dari database."))?;

        orders::create(
            tx,
            OrderDraft {
                meja_id: Some(meja_id),
                bill_id: Some(bill_id),
                status: "open_bill",
                tipe: "dine_in",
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

        Ok(bill_id)
    })
    .await?;

    Ok(Created(load_bill(bill_id).await?))
}

pub async fn add(Params(meja_id): Params<i64>, Valid(input): Valid<AddBillOrder>) -> laravel::Result<Json<OpenBill>> {
    let now = laravel::now().timestamp().as_second();
    let date = laravel::now().strftime("%y%m%d").to_string();
    let nama_pelanggan = normalisasi_nama_pelanggan(input.nama_pelanggan.as_deref())?;
    let pengaturan = Pengaturan::current().await?;

    let bill_id = db::transaction(async |tx| {
        let bill = open_bill_for_meja(tx, meja_id)
            .await?
            .ok_or_else(|| laravel::abort_with(422, "Meja ini tidak punya bill terbuka."))?;
        let bill_id = bill.id;

        let pending = db::query!(
            tx,
            "SELECT 1 FROM pembayaran
             WHERE bill_id = {bill_id} AND status_sumopod = 'pending'"
        )
        .select_one()
        .await?;

        if pending.is_some() {
            return Err(laravel::abort_with(
                422,
                "Bill sedang menunggu pembayaran QRIS. Selesaikan atau tutup dengan tunai dulu.",
            ));
        }

        orders::create(
            tx,
            OrderDraft {
                meja_id: Some(meja_id),
                bill_id: Some(bill_id),
                status: "open_bill",
                tipe: "dine_in",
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

        Ok(bill_id)
    })
    .await?;

    Ok(Json(load_bill(bill_id).await?))
}

pub async fn close(
    staf: Authenticated<Staf>,
    Params(meja_id): Params<i64>,
    Valid(input): Valid<CloseBill>,
) -> laravel::Result<Json<Value>> {
    let metode = input.metode.to_ascii_lowercase();
    let kasir_id = staf.id;
    let bill = db::query!("SELECT id, kode FROM bill WHERE meja_id = {meja_id} AND status = 'open'")
        .select_one_as::<OpenBillRow>()
        .await?
        .ok_or_else(|| laravel::abort_with(422, "Meja ini tidak punya bill terbuka."))?;
    let bill_id = bill.id;

    let orders = db::query!("SELECT id, kode, total FROM pesanan WHERE bill_id = {bill_id} ORDER BY id")
        .select_as::<BillCloseOrder>()
        .await?;

    if orders.is_empty() {
        return Err(laravel::abort_with(422, "Bill ini belum punya pesanan."));
    }

    let total = orders.iter().map(|order| order.total).sum::<i64>();
    let now = laravel::now().timestamp().as_second();

    if metode == "tunai" {
        db::transaction(async |tx| {
            shift::require_active(tx, kasir_id).await?;

            db::query!(
                tx,
                "UPDATE pesanan
                 SET status = CASE WHEN status = 'open_bill' THEN 'dibayar' ELSE status END,
                     dibayar_pada = COALESCE(dibayar_pada, {now})
                 WHERE bill_id = {bill_id}"
            )
            .update()
            .await?;

            for order in &orders {
                record_cash_payment(tx, order.id, Some(bill_id), &order.kode, order.total, now, kasir_id).await?;
            }

            let closed = db::query!(
                tx,
                "UPDATE bill SET status = 'closed', ditutup_pada = {now}
                 WHERE id = {bill_id} AND status = 'open'"
            )
            .update()
            .await?;

            if closed == 0 {
                return Err(laravel::abort_with(
                    409,
                    "Bill sudah ditutup. Muat ulang halaman lalu coba lagi.",
                ));
            }

            Ok(())
        })
        .await?;

        return Ok(Json(json!({
            "status": "closed",
            "metode": "tunai",
            "billCode": bill.kode,
            "total": total,
        })));
    }

    if metode != "qris" {
        return Err(laravel::abort_with(422, "Metode pembayaran harus tunai atau qris."));
    }

    let pending = db::query!(
        "SELECT status_sumopod, payment_link_url, qr_url, amount_gross, fee
         FROM pembayaran
         WHERE bill_id = {bill_id}
           AND status_sumopod = 'pending'
           AND kedaluwarsa_pada > {now}
         ORDER BY id DESC
         LIMIT 1"
    )
    .select_one_as::<PendingBillPayment>()
    .await?;

    if let Some(payment) = pending {
        let PendingBillPayment {
            status_sumopod,
            payment_link_url,
            qr_url,
            amount_gross,
            fee,
        } = payment;
        let link = payment_link_url
            .filter(|url| !url.is_empty())
            .or_else(|| (!qr_url.is_empty()).then_some(qr_url));

        if let Some(link) = link {
            let qr_svg = match qr::svg(&link) {
                Ok(svg) => Some(svg),
                Err(error) => {
                    tracing::warn!(bill = %bill.kode, error = %error, "QR bill gagal dibuat");
                    None
                }
            };

            return Ok(Json(json!({
                "status": "pending",
                "metode": "qris",
                "billCode": bill.kode,
                "total": total,
                "amountGross": amount_gross.unwrap_or(total),
                "fee": fee,
                "paymentStatus": status_sumopod,
                "paymentLinkUrl": link,
                "qrSvg": qr_svg,
            })));
        }
    }

    let config = laravel::config();
    let sumopod_config = sumopod_settings::resolve().await?;
    let api_key = sumopod_config.api_key.clone().ok_or_else(|| {
        laravel::abort_with(
            502,
            "QRIS belum bisa dibuat karena kunci SumoPod belum diisi. Bill tetap terbuka, coba lagi atau bayar tunai.",
        )
    })?;
    let base_url = sumopod_config.base_url.clone();
    let expiry_seconds = config.section::<SumoPod>().qris_expiry_minutes.max(1) * 60;
    let app_url = config.app.url.trim_end_matches('/').to_owned();
    let return_url = format!("{app_url}/kasir");

    let payment = sumopod::create_payment(&base_url, &api_key, &bill.kode, total, &return_url, &return_url)
        .await
        .map_err(|error| {
            tracing::warn!(bill = %bill.kode, error = %error, "Pembuatan QRIS bill gagal");
            laravel::abort_with(
                502,
                "QRIS belum bisa dibuat. Bill tetap terbuka, coba lagi atau bayar tunai.",
            )
        })?;

    let Some(payment_link_url) = payment.payment_link_url.clone() else {
        tracing::warn!(bill = %bill.kode, "SumoPod tidak mengembalikan tautan pembayaran bill");
        return Err(laravel::abort_with(
            502,
            "QRIS belum bisa dibuat. Bill tetap terbuka, coba lagi atau bayar tunai.",
        ));
    };

    let anchor_id = orders
        .first()
        .map(|order| order.id)
        .ok_or_else(|| laravel::abort_with(422, "Bill ini belum punya pesanan."))?;
    let payment_id = payment.payment_id.as_str();
    let payment_link = payment_link_url.as_str();
    let amount_gross = payment.amount_gross;
    let fee = payment.fee;
    let net_amount = payment.net_amount.unwrap_or(total);
    let status = payment.status.as_str();
    let expires_at = payment.expires_at.as_deref();
    let expires_at_ts = now + expiry_seconds;

    db::transaction(async |tx| {
        let updated = db::query!(
            tx,
            "UPDATE pembayaran
             SET bill_id = {bill_id},
                 payment_id = {payment_id},
                 sumopod_order_id = {payment_id},
                 payment_link_url = {payment_link},
                 qr_url = {payment_link},
                 amount_gross = {amount_gross},
                 fee = {fee},
                 net_amount = {net_amount},
                 nominal = {net_amount},
                 status_sumopod = {status},
                 expires_at = {expires_at},
                 kedaluwarsa_pada = {expires_at_ts},
                 transaksi_id = NULL
             WHERE pesanan_id = {anchor_id}"
        )
        .update()
        .await?;

        if updated == 0 {
            db::query!(
                tx,
                "INSERT INTO pembayaran
                    (pesanan_id, bill_id, sumopod_order_id, transaksi_id, qr_url, nominal,
                     status_sumopod, kedaluwarsa_pada, payment_id, payment_link_url,
                     amount_gross, fee, net_amount, expires_at)
                 VALUES
                    ({anchor_id}, {bill_id}, {payment_id}, NULL, {payment_link}, {net_amount},
                     {status}, {expires_at_ts}, {payment_id}, {payment_link},
                     {amount_gross}, {fee}, {net_amount}, {expires_at})"
            )
            .insert()
            .await?;
        }

        Ok(())
    })
    .await?;

    let qr_svg = match qr::svg(&payment_link_url) {
        Ok(svg) => Some(svg),
        Err(error) => {
            tracing::warn!(bill = %bill.kode, error = %error, "QR bill gagal dibuat");
            None
        }
    };

    Ok(Json(json!({
        "status": "pending",
        "metode": "qris",
        "billCode": bill.kode,
        "total": total,
        "amountGross": amount_gross,
        "fee": fee,
        "paymentStatus": status,
        "paymentLinkUrl": payment_link_url,
        "qrSvg": qr_svg,
    })))
}
