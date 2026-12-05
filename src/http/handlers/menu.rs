use laravel::cache;
use laravel::db;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::ToSpan;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct MenuItem {
    id: i64,
    nama: String,
    deskripsi: Option<String>,
    kategori: String,
    harga: i64,
    gambar_url: Option<String>,
    tersedia: bool,
}

#[derive(db::FromRow)]
struct MenuRow {
    id: i64,
    nama: String,
    deskripsi: Option<String>,
    kategori: String,
    harga: i64,
    gambar_url: Option<String>,
    tersedia: i64,
}

#[derive(db::FromRow)]
struct MejaRow {
    nama: String,
}

async fn public_menu() -> laravel::Result<Vec<MenuItem>> {
    cache::remember("menu:publik", 30.seconds(), async || {
        let rows = db::query!(
            "SELECT id, nama, deskripsi, kategori, harga, gambar_url, tersedia
             FROM menu
             WHERE disembunyikan = 0
             ORDER BY id"
        )
        .select_as::<MenuRow>()
        .await?;

        Ok(rows
            .into_iter()
            .map(|row| MenuItem {
                id: row.id,
                nama: row.nama,
                deskripsi: row.deskripsi,
                kategori: row.kategori,
                harga: row.harga,
                gambar_url: row.gambar_url,
                tersedia: row.tersedia != 0,
            })
            .collect())
    })
    .await
}

pub async fn show(Params(token_meja): Params<String>) -> laravel::Result<Page> {
    let token = token_meja.as_str();
    let meja = db::query!("SELECT nama FROM meja WHERE token = {token} AND aktif = 1")
        .select_one_as::<MejaRow>()
        .await?;

    if let Some(meja) = meja {
        head::merge(
            Head::new()
                .title(format!("Menu dan Pesan - {}", meja.nama))
                .description(format!("Menu digital dan keranjang untuk {}.", meja.nama)),
        );

        let menus = public_menu().await?;

        return Ok(inertia::render(
            "Menu/Show",
            props! {
                tableName => meja.nama,
                tableToken => token_meja,
                menus => menus,
            },
        ));
    }

    head::merge(
        Head::new()
            .title("Meja tidak ditemukan")
            .description("Token meja tidak dikenal atau meja sedang nonaktif."),
    );

    let table_name: Option<String> = None;
    let table_token: Option<String> = None;
    let menus: Vec<MenuItem> = Vec::new();
    let error = Some("Meja tidak ditemukan. Minta bantuan staf.");

    Ok(inertia::render(
        "Menu/Show",
        props! {
            tableName => table_name,
            tableToken => table_token,
            menus => menus,
            error => error,
        },
    ))
}
