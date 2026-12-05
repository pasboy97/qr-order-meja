use laravel::db;
use serde::{Deserialize, Serialize};

use crate::support::photos;

#[derive(db::FromRow)]
struct MenuRow {
    id: i64,
    nama: String,
    deskripsi: Option<String>,
    kategori: String,
    harga: i64,
    gambar_url: Option<String>,
    foto: Option<String>,
    tersedia: i64,
    terjual: i64,
}

#[derive(db::FromRow)]
struct GroupRow {
    id: i64,
    nama: String,
    wajib: i64,
    maks_pilih: i64,
}

#[derive(db::FromRow, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModifierOptionView {
    pub id: i64,
    pub nama: String,
    pub harga_tambahan: i64,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModifierGroupView {
    pub id: i64,
    pub nama: String,
    pub wajib: bool,
    pub maks_pilih: i64,
    pub opsi: Vec<ModifierOptionView>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuView {
    pub id: i64,
    pub nama: String,
    pub deskripsi: Option<String>,
    pub kategori: String,
    pub harga: i64,
    pub foto_url: Option<String>,
    pub gambar_url: Option<String>,
    pub tersedia: bool,
    pub terjual: i64,
    pub modifier_groups: Vec<ModifierGroupView>,
}

async fn photo_url(foto: &str, gambar_url: &Option<String>) -> Option<String> {
    photos::public_url(Some(foto), gambar_url.as_deref()).await
}

async fn modifier_groups(menu_id: i64) -> laravel::Result<Vec<ModifierGroupView>> {
    let rows = db::query!(
        "SELECT id, nama, wajib, maks_pilih
         FROM grup_modifier
         WHERE menu_id = {menu_id}
         ORDER BY urutan ASC, id ASC"
    )
    .select_as::<GroupRow>()
    .await?;

    let mut groups = Vec::with_capacity(rows.len());

    for row in rows {
        let grup_id = row.id;
        let opsi = db::query!(
            "SELECT id, nama, harga_tambahan
             FROM opsi_modifier
             WHERE grup_id = {grup_id}
             ORDER BY urutan ASC, id ASC"
        )
        .select_as::<ModifierOptionView>()
        .await?;

        groups.push(ModifierGroupView {
            id: row.id,
            nama: row.nama,
            wajib: row.wajib != 0,
            maks_pilih: row.maks_pilih,
            opsi,
        });
    }

    Ok(groups)
}

pub async fn forget_cache() {
    let _ = laravel::cache::forget("menu:publik").await;
}

pub async fn menu_catalog() -> laravel::Result<Vec<MenuView>> {
    let rows = db::query!(
        "SELECT m.id, m.nama, m.deskripsi, m.kategori, m.harga, m.gambar_url, m.foto, m.tersedia,
                COALESCE((
                    SELECT SUM(ip.jumlah)
                    FROM item_pesanan ip
                    JOIN pesanan p ON p.id = ip.pesanan_id
                    WHERE ip.menu_id = m.id
                      AND p.status IN ('dibayar', 'diproses', 'siap', 'diantar')
                ), 0) AS terjual
         FROM menu m
         WHERE m.disembunyikan = 0
         ORDER BY m.id ASC"
    )
    .select_as::<MenuRow>()
    .await?;

    let mut menus = Vec::with_capacity(rows.len());

    for row in rows {
        let foto_url = match row.foto.as_deref().filter(|foto| !foto.is_empty()) {
            Some(foto) => photo_url(foto, &row.gambar_url).await,
            None => row.gambar_url.clone().filter(|url| !url.is_empty()),
        };

        menus.push(MenuView {
            id: row.id,
            nama: row.nama,
            deskripsi: row.deskripsi,
            kategori: row.kategori,
            harga: row.harga,
            foto_url,
            gambar_url: row.gambar_url,
            tersedia: row.tersedia != 0,
            terjual: row.terjual,
            modifier_groups: modifier_groups(row.id).await?,
        });
    }

    Ok(menus)
}
