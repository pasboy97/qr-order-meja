use laravel::cache;
use laravel::db;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::time::ToSpan;

use crate::actions::menu_catalog::{MenuView, menu_catalog};
use crate::models::Pengaturan;

#[derive(db::FromRow)]
struct MejaRow {
    nama: String,
}

async fn public_menu() -> laravel::Result<Vec<MenuView>> {
    cache::remember("menu:publik", 30.seconds(), menu_catalog).await
}

pub async fn show(Params(token_meja): Params<String>) -> laravel::Result<Page> {
    let token = token_meja.as_str();
    let toko = Pengaturan::current().await?;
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
                toko => toko,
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
    let menus: Vec<MenuView> = Vec::new();
    let error = Some("Meja tidak ditemukan. Minta bantuan staf.");

    Ok(inertia::render(
        "Menu/Show",
        props! {
            tableName => table_name,
            tableToken => table_token,
            menus => menus,
            toko => toko,
            error => error,
        },
    ))
}
