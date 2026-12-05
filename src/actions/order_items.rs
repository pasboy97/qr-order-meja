use std::collections::HashSet;

use laravel::db;
use laravel::db::AnyTransaction;
use laravel::validation::Validate;
use serde::Deserialize;

#[derive(Debug, Clone, Deserialize, Validate)]
#[serde(rename_all = "camelCase")]
pub struct OrderLine {
    pub menu_id: i64,
    pub jumlah: i64,
}

#[derive(Debug, Clone)]
pub struct ResolvedOrderItem {
    pub menu_id: i64,
    pub nama: String,
    pub harga: i64,
    pub jumlah: i64,
}

#[derive(db::FromRow)]
struct MenuRow {
    nama: String,
    harga: i64,
    tersedia: i64,
    disembunyikan: i64,
}

pub fn validate_lines(items: &[OrderLine]) -> laravel::Result<()> {
    if items.is_empty() {
        return Err(laravel::abort_with(422, "Keranjang masih kosong. Pilih menu dulu."));
    }

    if items.len() > 30 {
        return Err(laravel::abort_with(422, "Satu pesanan maksimal 30 baris item."));
    }

    let mut seen = HashSet::with_capacity(items.len());

    for item in items {
        if item.menu_id <= 0 {
            return Err(laravel::abort_with(
                422,
                "Ada menu yang tidak valid di keranjang. Muat ulang halaman lalu coba lagi.",
            ));
        }

        if !(1..=20).contains(&item.jumlah) {
            return Err(laravel::abort_with(422, "Jumlah setiap item harus antara 1 sampai 20."));
        }

        if !seen.insert(item.menu_id) {
            return Err(laravel::abort_with(
                422,
                "Setiap menu hanya boleh muncul satu kali di keranjang.",
            ));
        }
    }

    Ok(())
}

pub async fn resolve_items(
    tx: &mut AnyTransaction<'_>,
    items: &[OrderLine],
) -> laravel::Result<(Vec<ResolvedOrderItem>, i64)> {
    let mut resolved = Vec::with_capacity(items.len());
    let mut total = 0_i64;

    for item in items {
        let menu_id = item.menu_id;
        let menu = db::query!(
            tx,
            "SELECT nama, harga, tersedia, disembunyikan FROM menu WHERE id = {menu_id}"
        )
        .select_one_as::<MenuRow>()
        .await?
        .ok_or_else(|| {
            laravel::abort_with(
                422,
                "Menu di keranjang tidak ditemukan. Muat ulang halaman lalu coba lagi.",
            )
        })?;

        if menu.disembunyikan != 0 {
            return Err(laravel::abort_with(
                422,
                format!(
                    "Menu {} tidak lagi tersedia. Hapus dari keranjang lalu coba lagi.",
                    menu.nama
                ),
            ));
        }

        if menu.tersedia == 0 {
            return Err(laravel::abort_with(
                422,
                format!("Menu {} sedang habis. Hapus dari keranjang lalu coba lagi.", menu.nama),
            ));
        }

        total += menu.harga * item.jumlah;
        resolved.push(ResolvedOrderItem {
            menu_id,
            nama: menu.nama,
            harga: menu.harga,
            jumlah: item.jumlah,
        });
    }

    Ok((resolved, total))
}

pub async fn insert_items(
    tx: &mut AnyTransaction<'_>,
    pesanan_id: i64,
    items: Vec<ResolvedOrderItem>,
) -> laravel::Result<()> {
    for item in items {
        let menu_id = item.menu_id;
        let nama_menu = item.nama.as_str();
        let harga = item.harga;
        let jumlah = item.jumlah;

        db::query!(
            tx,
            "INSERT INTO item_pesanan (pesanan_id, menu_id, nama_menu, harga, jumlah)
             VALUES ({pesanan_id}, {menu_id}, {nama_menu}, {harga}, {jumlah})"
        )
        .insert()
        .await?;
    }

    Ok(())
}

pub async fn generate_order_code(tx: &mut AnyTransaction<'_>, date: &str) -> laravel::Result<String> {
    loop {
        let suffix = laravel::str::random(4).to_uppercase();
        let candidate = format!("QRM-{date}-{suffix}");
        let candidate_ref = candidate.as_str();
        let exists = db::query!(tx, "SELECT 1 FROM pesanan WHERE kode = {candidate_ref}")
            .select_one()
            .await?;

        if exists.is_none() {
            return Ok(candidate);
        }
    }
}
