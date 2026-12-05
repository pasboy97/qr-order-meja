use std::collections::HashMap;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

use laravel::auth::Authenticated;
use laravel::db;
use laravel::head::{self, Head};
use laravel::http::sse::{Event, EventStream};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::task;
use laravel::time::ToSpan;
use serde::Serialize;
use serde_json::json;

use crate::models::Staf;
use crate::support::day::today_window;

const MAX_CONNECTIONS_PER_USER: usize = 5;
const PING_INTERVAL: Duration = Duration::from_secs(25);

static KONEKSI_DAPUR: LazyLock<Mutex<HashMap<i64, usize>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

struct KoneksiDapur {
    pengguna_id: i64,
}

impl Drop for KoneksiDapur {
    fn drop(&mut self) {
        let mut connections = KONEKSI_DAPUR.lock().unwrap_or_else(|poisoned| poisoned.into_inner());

        if let Some(count) = connections.get_mut(&self.pengguna_id) {
            *count = count.saturating_sub(1);
        }

        if connections.get(&self.pengguna_id) == Some(&0) {
            connections.remove(&self.pengguna_id);
        }
    }
}

fn daftarkan_koneksi(pengguna_id: i64) -> Option<KoneksiDapur> {
    let mut connections = KONEKSI_DAPUR.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let count = connections.entry(pengguna_id).or_insert(0);

    if *count >= MAX_CONNECTIONS_PER_USER {
        return None;
    }

    *count += 1;

    Some(KoneksiDapur { pengguna_id })
}

#[derive(db::FromRow)]
struct StateRow {
    id: i64,
    status: String,
}

#[derive(db::FromRow)]
struct OrderRow {
    id: i64,
    kode: String,
    status: String,
    total: i64,
    meja_nama: Option<String>,
    tipe: String,
    nama_pelanggan: Option<String>,
    dibuat_pada: i64,
    dicetak_pada: Option<i64>,
}

#[derive(db::FromRow)]
struct KitchenItemRow {
    id: i64,
    name: String,
    price: i64,
    quantity: i64,
    catatan: Option<String>,
}

#[derive(db::FromRow, Serialize)]
#[serde(rename_all = "camelCase")]
struct KitchenModifier {
    nama_grup: String,
    nama_opsi: String,
    harga_tambahan: i64,
}

#[derive(Serialize)]
struct KitchenItem {
    name: String,
    price: i64,
    quantity: i64,
    catatan: Option<String>,
    modifiers: Vec<KitchenModifier>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KitchenOrder {
    id: i64,
    code: String,
    table: String,
    tipe: String,
    nama_pelanggan: Option<String>,
    created_at: i64,
    status: String,
    total: i64,
    printed: bool,
    items: Vec<KitchenItem>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct UpdateStatus {
    status: String,
}

async fn active_states() -> laravel::Result<HashMap<i64, String>> {
    let (start, end) = today_window()?;
    let rows = db::query!(
        "SELECT id, status
         FROM pesanan
         WHERE status IN ('open_bill', 'dibayar', 'diproses', 'siap')
           AND dibuat_pada >= {start}
           AND dibuat_pada < {end}
         ORDER BY dibuat_pada ASC, id ASC"
    )
    .select_as::<StateRow>()
    .await?;

    Ok(rows.into_iter().map(|row| (row.id, row.status)).collect())
}

async fn kitchen_orders() -> laravel::Result<Vec<KitchenOrder>> {
    let (start, end) = today_window()?;
    let rows = db::query!(
        "SELECT p.id, p.kode, p.status, p.total, m.nama AS meja_nama,
                p.tipe, p.nama_pelanggan, p.dibuat_pada, p.dicetak_pada
         FROM pesanan p
         LEFT JOIN meja m ON m.id = p.meja_id
         WHERE p.status IN ('open_bill', 'dibayar', 'diproses', 'siap')
           AND p.dibuat_pada >= {start}
           AND p.dibuat_pada < {end}
         ORDER BY p.dibuat_pada ASC, p.id ASC"
    )
    .select_as::<OrderRow>()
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
        .select_as::<KitchenItemRow>()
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
            .select_as::<KitchenModifier>()
            .await?;

            items.push(KitchenItem {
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

        orders.push(KitchenOrder {
            id: row.id,
            code: row.kode,
            table,
            tipe: row.tipe,
            nama_pelanggan: row.nama_pelanggan,
            created_at: row.dibuat_pada,
            status: row.status,
            total: row.total,
            printed: row.dicetak_pada.is_some(),
            items,
        });
    }

    Ok(orders)
}

#[laravel::auth::page(home)]
pub async fn index() -> Page {
    head::merge(
        Head::new()
            .title("Layar Dapur")
            .description("Pantau pesanan baru, yang sedang diproses, dan yang siap diantar ke meja."),
    );

    inertia::render("Dapur", props! {})
}

pub async fn orders() -> laravel::Result<Json<Vec<KitchenOrder>>> {
    Ok(Json(kitchen_orders().await?))
}

pub async fn update_status(
    Params(pesanan_id): Params<i64>,
    Valid(input): Valid<UpdateStatus>,
) -> laravel::Result<Json<serde_json::Value>> {
    let row = db::query!("SELECT status FROM pesanan WHERE id = {pesanan_id}")
        .select_one()
        .await?
        .ok_or_else(|| laravel::abort(404))?;
    let current: String = row.try_get("status")?;

    let next = match current.as_str() {
        "open_bill" | "dibayar" => "diproses",
        "diproses" => "siap",
        "siap" => {
            return Err(laravel::abort_with(
                422,
                "Pesanan sudah siap dan statusnya tidak bisa diubah lagi.",
            ));
        }
        _ => {
            return Err(laravel::abort_with(
                422,
                "Pesanan ini belum dibayar, jadi belum bisa diproses dari layar dapur.",
            ));
        }
    };

    if input.status != next {
        return Err(laravel::abort_with(
            422,
            format!("Status pesanan hanya bisa berubah dari {current} ke {next}."),
        ));
    }

    let current_status = current.as_str();
    let affected = db::query!(
        "UPDATE pesanan
         SET status = {next}
         WHERE id = {pesanan_id} AND status = {current_status}"
    )
    .update()
    .await?;

    if affected == 0 {
        return Err(laravel::abort_with(
            409,
            "Status pesanan sudah berubah. Muat ulang layar dapur lalu coba lagi.",
        ));
    }

    Ok(Json(json!({ "id": pesanan_id, "status": next })))
}

pub async fn claim_print(Params(pesanan_id): Params<i64>) -> laravel::Result<Json<serde_json::Value>> {
    let exists = db::query!("SELECT 1 FROM pesanan WHERE id = {pesanan_id}")
        .select_one()
        .await?;

    if exists.is_none() {
        return Err(laravel::abort(404));
    }

    let now = laravel::now().timestamp().as_second();
    let affected = db::query!(
        "UPDATE pesanan
         SET dicetak_pada = {now}
         WHERE id = {pesanan_id} AND dicetak_pada IS NULL"
    )
    .update()
    .await?;

    Ok(Json(json!({ "print": affected > 0 })))
}

pub async fn stream(Authenticated(staf): Authenticated<Staf>) -> laravel::Result<EventStream> {
    let connection = daftarkan_koneksi(staf.id).ok_or_else(|| {
        laravel::abort_with(
            429,
            "Maksimal 5 koneksi layar dapur per pengguna. Tutup salah satu lalu coba lagi.",
        )
    })?;

    Ok(EventStream::channel(async move |sender| {
        let _connection = connection;
        let mut previous = active_states().await?;
        let mut last_ping = Instant::now();

        sender
            .send(Event::new("terhubung", Json(json!({ "status": "ok" }))))
            .await?;
        sender.send(Event::new("ping", Json(json!({ "status": "ok" })))).await?;

        loop {
            task::sleep(2.seconds()).await;

            let current = active_states().await?;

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
    }))
}
