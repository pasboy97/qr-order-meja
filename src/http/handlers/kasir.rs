use laravel::auth::Authenticated;
use laravel::db;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;
use serde_json::json;

use crate::actions::cash::record_cash_payment;
use crate::actions::shift;
use crate::models::{Pengaturan, Staf};
use crate::support::day::today_window;

#[derive(db::FromRow)]
struct KasirOrderRow {
    id: i64,
    kode: String,
    status: String,
    total: i64,
    dibuat_pada: i64,
    meja_nama: Option<String>,
    tipe: String,
    nama_pelanggan: Option<String>,
    bill_id: Option<i64>,
    payment_status: Option<String>,
}

#[derive(db::FromRow)]
struct KasirItemRow {
    id: i64,
    name: String,
    price: i64,
    quantity: i64,
    catatan: Option<String>,
}

#[derive(db::FromRow, Serialize)]
#[serde(rename_all = "camelCase")]
struct KasirModifier {
    nama_grup: String,
    nama_opsi: String,
    harga_tambahan: i64,
}

#[derive(Serialize)]
struct KasirItem {
    name: String,
    price: i64,
    quantity: i64,
    catatan: Option<String>,
    modifiers: Vec<KasirModifier>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KasirOrder {
    id: i64,
    code: String,
    table: String,
    created_at: i64,
    status: String,
    tipe: String,
    nama_pelanggan: Option<String>,
    bill_id: Option<i64>,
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
                m.nama AS meja_nama, p.tipe, p.nama_pelanggan, p.bill_id,
                COALESCE(pb.status_sumopod, bill_pb.status_sumopod) AS payment_status
         FROM pesanan p
         LEFT JOIN meja m ON m.id = p.meja_id
         LEFT JOIN pembayaran pb ON pb.pesanan_id = p.id
         LEFT JOIN pembayaran bill_pb ON bill_pb.id = (
             SELECT id FROM pembayaran WHERE bill_id = p.bill_id ORDER BY id DESC LIMIT 1
         )
         WHERE p.dibuat_pada >= {start}
           AND p.dibuat_pada < {end}
         ORDER BY p.dibuat_pada DESC, p.id DESC"
    )
    .select_as::<KasirOrderRow>()
    .await?;

    let mut orders = Vec::with_capacity(rows.len());

    for row in rows {
        let pesanan_id = row.id;
        let item_rows = db::query!(
            "SELECT id, nama_menu AS name, harga AS price, jumlah AS quantity, catatan
             FROM item_pesanan
             WHERE pesanan_id = {pesanan_id}
             ORDER BY id"
        )
        .select_as::<KasirItemRow>()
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
            .select_as::<KasirModifier>()
            .await?;

            items.push(KasirItem {
                name: item.name,
                price: item.price,
                quantity: item.quantity,
                catatan: item.catatan,
                modifiers,
            });
        }

        let table = row
            .meja_nama
            .or_else(|| (row.tipe == "takeaway").then(|| "Take Away".to_owned()))
            .unwrap_or_else(|| "Tanpa meja".to_owned());

        orders.push(KasirOrder {
            id: row.id,
            code: row.kode,
            table,
            created_at: row.dibuat_pada,
            status: row.status,
            tipe: row.tipe,
            nama_pelanggan: row.nama_pelanggan,
            bill_id: row.bill_id,
            total: row.total,
            payment_status: row.payment_status,
            items,
        });
    }

    Ok(orders)
}

pub async fn page() -> laravel::Result<Page> {
    head::merge(
        Head::new()
            .title("Kasir")
            .description("Kasir ringkas: pilih mode, menu, lalu meja atau pembayaran pada langkah terakhir."),
    );

    let pengaturan = Pengaturan::current().await?;

    Ok(inertia::render("Kasir", props! { pengaturan }))
}

pub async fn orders() -> laravel::Result<Json<Vec<KasirOrder>>> {
    Ok(Json(kasir_orders().await?))
}

pub async fn cash(
    staf: Authenticated<Staf>,
    Params(pesanan_id): Params<i64>,
) -> laravel::Result<Json<serde_json::Value>> {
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
    let kode = order.kode;
    let now = laravel::now().timestamp().as_second();
    let kasir_id = staf.id;

    db::transaction(async |tx| {
        shift::require_active(tx, kasir_id).await?;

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

        record_cash_payment(tx, pesanan_id, None, &kode, total, now, kasir_id).await?;

        Ok(())
    })
    .await?;

    Ok(Json(json!({
        "id": pesanan_id,
        "status": "dibayar",
        "paymentStatus": "tunai",
    })))
}
