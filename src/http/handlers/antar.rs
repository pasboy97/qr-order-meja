use std::collections::HashMap;
use std::time::{Duration, Instant};

use laravel::db;
use laravel::head::{self, Head};
use laravel::http::sse::{Event, EventStream};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::task;
use laravel::time::ToSpan;
use serde::Serialize;
use serde_json::json;

use crate::support::day::today_window;

const PING_INTERVAL: Duration = Duration::from_secs(25);

#[derive(db::FromRow)]
struct StateRow {
    id: i64,
    status: String,
}

#[derive(db::FromRow)]
struct DeliveryOrderRow {
    id: i64,
    kode: String,
    status: String,
    total: i64,
    dibuat_pada: i64,
    meja_nama: Option<String>,
    tipe: String,
    nama_pelanggan: Option<String>,
}

#[derive(db::FromRow)]
struct DeliveryItemRow {
    id: i64,
    name: String,
    price: i64,
    quantity: i64,
    catatan: Option<String>,
}

#[derive(db::FromRow, Serialize)]
#[serde(rename_all = "camelCase")]
struct DeliveryModifier {
    nama_grup: String,
    nama_opsi: String,
    harga_tambahan: i64,
}

#[derive(Serialize)]
struct DeliveryItem {
    name: String,
    price: i64,
    quantity: i64,
    catatan: Option<String>,
    modifiers: Vec<DeliveryModifier>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeliveryOrder {
    id: i64,
    code: String,
    table: String,
    tipe: String,
    nama_pelanggan: Option<String>,
    created_at: i64,
    status: String,
    total: i64,
    items: Vec<DeliveryItem>,
}

async fn ready_states() -> laravel::Result<HashMap<i64, String>> {
    let (start, end) = today_window()?;
    let rows = db::query!(
        "SELECT id, status
         FROM pesanan
         WHERE status = 'siap'
           AND dibuat_pada >= {start}
           AND dibuat_pada < {end}
         ORDER BY dibuat_pada ASC, id ASC"
    )
    .select_as::<StateRow>()
    .await?;

    Ok(rows.into_iter().map(|row| (row.id, row.status)).collect())
}

async fn ready_orders() -> laravel::Result<Vec<DeliveryOrder>> {
    let (start, end) = today_window()?;
    let rows = db::query!(
        "SELECT p.id, p.kode, p.status, p.total, p.dibuat_pada, m.nama AS meja_nama,
                p.tipe, p.nama_pelanggan
         FROM pesanan p
         LEFT JOIN meja m ON m.id = p.meja_id
         WHERE p.status = 'siap'
           AND p.dibuat_pada >= {start}
           AND p.dibuat_pada < {end}
         ORDER BY p.dibuat_pada ASC, p.id ASC"
    )
    .select_as::<DeliveryOrderRow>()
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
        .select_as::<DeliveryItemRow>()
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
            .select_as::<DeliveryModifier>()
            .await?;

            items.push(DeliveryItem {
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

        orders.push(DeliveryOrder {
            id: row.id,
            code: row.kode,
            table,
            tipe: row.tipe,
            nama_pelanggan: row.nama_pelanggan,
            created_at: row.dibuat_pada,
            status: row.status,
            total: row.total,
            items,
        });
    }

    Ok(orders)
}

pub async fn page() -> Page {
    head::merge(
        Head::new()
            .title("Antar Pesanan")
            .description("Daftar pesanan siap yang perlu diantar ke meja atau diserahkan sebagai take away."),
    );

    inertia::render("Antar", props! {})
}

pub async fn orders() -> laravel::Result<Json<Vec<DeliveryOrder>>> {
    Ok(Json(ready_orders().await?))
}

pub async fn deliver(Params(pesanan_id): Params<i64>) -> laravel::Result<Json<serde_json::Value>> {
    let row = db::query!("SELECT status FROM pesanan WHERE id = {pesanan_id}")
        .select_one()
        .await?
        .ok_or_else(|| laravel::abort(404))?;
    let status: String = row.try_get("status")?;

    if status != "siap" {
        return Err(laravel::abort_with(422, "Pesanan ini tidak sedang berstatus siap."));
    }

    let affected = db::query!(
        "UPDATE pesanan
         SET status = 'diantar'
         WHERE id = {pesanan_id} AND status = 'siap'"
    )
    .update()
    .await?;

    if affected == 0 {
        return Err(laravel::abort_with(
            409,
            "Status pesanan sudah berubah. Muat ulang halaman lalu coba lagi.",
        ));
    }

    Ok(Json(json!({
        "id": pesanan_id,
        "status": "diantar",
    })))
}

pub async fn stream() -> EventStream {
    EventStream::channel(async move |sender| {
        let mut previous = ready_states().await?;
        let mut last_ping = Instant::now();

        loop {
            task::sleep(2.seconds()).await;

            let current = ready_states().await?;

            for (id, status) in &current {
                match previous.get(id) {
                    None => {
                        sender
                            .send(Event::new("pesanan_baru", Json(json!({ "id": id, "status": status }))))
                            .await?;
                    }
                    Some(previous_status) if previous_status != status => {
                        sender
                            .send(Event::new(
                                "status_berubah",
                                Json(json!({ "id": id, "status": status })),
                            ))
                            .await?;
                    }
                    _ => {}
                }
            }

            for id in previous.keys() {
                if !current.contains_key(id) {
                    sender
                        .send(Event::new(
                            "status_berubah",
                            Json(json!({ "id": id, "status": "dihilangkan" })),
                        ))
                        .await?;
                }
            }

            previous = current;

            if last_ping.elapsed() >= PING_INTERVAL {
                sender.send(Event::new("ping", Json(json!({ "status": "ok" })))).await?;
                last_ping = Instant::now();
            }
        }
    })
}
