use laravel::db;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

use crate::support::day::today_window;

#[derive(db::FromRow)]
struct KasirOrderRow {
    id: i64,
    kode: String,
    status: String,
    total: i64,
    dibuat_pada: i64,
    meja_nama: String,
    payment_status: Option<String>,
}

#[derive(db::FromRow, Serialize)]
struct KasirItem {
    name: String,
    price: i64,
    quantity: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KasirOrder {
    id: i64,
    code: String,
    table: String,
    created_at: i64,
    status: String,
    total: i64,
    payment_status: Option<String>,
    items: Vec<KasirItem>,
}

#[derive(db::FromRow)]
struct CashOrder {
    kode: String,
    status: String,
    total: i64,
}

async fn kasir_orders() -> laravel::Result<Vec<KasirOrder>> {
    let (start, end) = today_window()?;
    let rows = db::query!(
        "SELECT p.id, p.kode, p.status, p.total, p.dibuat_pada,
                m.nama AS meja_nama, pb.status_sumopod AS payment_status
         FROM pesanan p
         JOIN meja m ON m.id = p.meja_id
         LEFT JOIN pembayaran pb ON pb.pesanan_id = p.id
         WHERE p.dibuat_pada >= {start}
           AND p.dibuat_pada < {end}
         ORDER BY p.dibuat_pada DESC, p.id DESC"
    )
    .select_as::<KasirOrderRow>()
    .await?;

    let mut orders = Vec::with_capacity(rows.len());

    for row in rows {
        let pesanan_id = row.id;
        let items = db::query!(
            "SELECT nama_menu AS name, harga AS price, jumlah AS quantity
             FROM item_pesanan
             WHERE pesanan_id = {pesanan_id}
             ORDER BY id"
        )
        .select_as::<KasirItem>()
        .await?;

        orders.push(KasirOrder {
            id: row.id,
            code: row.kode,
            table: row.meja_nama,
            created_at: row.dibuat_pada,
            status: row.status,
            total: row.total,
            payment_status: row.payment_status,
            items,
        });
    }

    Ok(orders)
}

pub async fn page() -> Page {
    head::merge(
        Head::new()
            .title("Kasir")
            .description("Konfirmasi pembayaran tunai dan cetak struk pesanan hari ini."),
    );

    inertia::render("Kasir", props! {})
}

pub async fn orders() -> laravel::Result<Json<Vec<KasirOrder>>> {
    Ok(Json(kasir_orders().await?))
}

pub async fn cash(Params(pesanan_id): Params<i64>) -> laravel::Result<Json<serde_json::Value>> {
    let order = db::query!("SELECT kode, status, total FROM pesanan WHERE id = {pesanan_id}")
        .select_one_as::<CashOrder>()
        .await?
        .ok_or_else(|| laravel::abort(404))?;

    if order.status != "menunggu_pembayaran" {
        return Err(laravel::abort_with(
            422,
            "Pesanan ini tidak sedang menunggu pembayaran.",
        ));
    }

    let total = order.total;
    let cash_id = format!("TUNAI-{}", order.kode);
    let cash_id_ref = cash_id.as_str();
    let status = "tunai";
    let empty_qr = "";
    let now = laravel::now().timestamp().as_second();

    db::transaction(async |tx| {
        let updated = db::query!(
            tx,
            "UPDATE pesanan
             SET status = 'dibayar', dibayar_pada = {now}
             WHERE id = {pesanan_id} AND status = 'menunggu_pembayaran'"
        )
        .update()
        .await?;

        if updated == 0 {
            return Err(laravel::abort_with(
                409,
                "Status pesanan sudah berubah. Muat ulang halaman lalu coba lagi.",
            ));
        }

        let payment_updated = db::query!(
            tx,
            "UPDATE pembayaran
             SET sumopod_order_id = {cash_id_ref},
                 payment_id = NULL,
                 payment_link_url = NULL,
                 qr_url = {empty_qr},
                 amount_gross = {total},
                 fee = 0,
                 net_amount = {total},
                 nominal = {total},
                 status_sumopod = {status},
                 expires_at = NULL,
                 kedaluwarsa_pada = {now},
                 transaksi_id = NULL
             WHERE pesanan_id = {pesanan_id}"
        )
        .update()
        .await?;

        if payment_updated == 0 {
            db::query!(
                tx,
                "INSERT INTO pembayaran
                    (pesanan_id, sumopod_order_id, transaksi_id, qr_url, nominal, status_sumopod,
                     kedaluwarsa_pada, payment_id, payment_link_url, amount_gross, fee, net_amount, expires_at)
                 VALUES
                    ({pesanan_id}, {cash_id_ref}, NULL, {empty_qr}, {total}, {status},
                     {now}, NULL, NULL, {total}, 0, {total}, NULL)"
            )
            .insert()
            .await?;
        }

        Ok(())
    })
    .await?;

    Ok(Json(json!({
        "id": pesanan_id,
        "status": "dibayar",
        "paymentStatus": "tunai",
    })))
}
