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
    #[serde(default)]
    pub opsi_modifier_ids: Vec<i64>,
    #[serde(default)]
    pub catatan: Option<String>,
}

#[derive(Debug, Clone)]
pub struct ResolvedModifier {
    pub grup_id: i64,
    pub opsi_id: i64,
    pub nama_grup: String,
    pub nama_opsi: String,
    pub harga_tambahan: i64,
}

#[derive(Debug, Clone)]
pub struct ResolvedOrderItem {
    pub menu_id: i64,
    pub nama: String,
    pub harga: i64,
    pub jumlah: i64,
    pub modifiers: Vec<ResolvedModifier>,
    pub catatan: Option<String>,
}

#[derive(db::FromRow)]
struct MenuRow {
    nama: String,
    harga: i64,
    tersedia: i64,
    disembunyikan: i64,
}

#[derive(db::FromRow)]
struct ModifierGroupRow {
    id: i64,
    nama: String,
    wajib: i64,
    maks_pilih: i64,
}

#[derive(db::FromRow)]
struct ModifierOptionRow {
    id: i64,
    nama: String,
    harga_tambahan: i64,
}

pub fn validate_lines(items: &[OrderLine]) -> laravel::Result<()> {
    if items.is_empty() {
        return Err(laravel::abort_with(422, "Keranjang masih kosong. Pilih menu dulu."));
    }

    if items.len() > 30 {
        return Err(laravel::abort_with(422, "Satu pesanan maksimal 30 baris item."));
    }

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

        if item
            .catatan
            .as_deref()
            .is_some_and(|catatan| catatan.chars().count() > 500)
        {
            return Err(laravel::abort_with(422, "Catatan item maksimal 500 karakter."));
        }
    }

    Ok(())
}

fn normalisasi_catatan(catatan: Option<&str>) -> Option<String> {
    catatan
        .map(str::trim)
        .filter(|catatan| !catatan.is_empty())
        .map(ToOwned::to_owned)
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

        let selected: HashSet<i64> = item.opsi_modifier_ids.iter().copied().collect();

        if selected.len() != item.opsi_modifier_ids.len() {
            return Err(laravel::abort_with(
                422,
                "Opsi modifier tidak boleh dipilih dua kali pada item yang sama.",
            ));
        }

        let groups = db::query!(
            tx,
            "SELECT id, nama, wajib, maks_pilih
             FROM grup_modifier
             WHERE menu_id = {menu_id}
             ORDER BY urutan ASC, id ASC"
        )
        .select_as::<ModifierGroupRow>()
        .await?;

        let mut modifiers = Vec::new();
        let mut matched = 0_usize;

        for group in groups {
            let grup_id = group.id;
            let options = db::query!(
                tx,
                "SELECT id, nama, harga_tambahan
                 FROM opsi_modifier
                 WHERE grup_id = {grup_id}
                 ORDER BY urutan ASC, id ASC"
            )
            .select_as::<ModifierOptionRow>()
            .await?;
            let mut chosen = 0_i64;

            for option in options {
                if !selected.contains(&option.id) {
                    continue;
                }

                chosen += 1;
                matched += 1;
                modifiers.push(ResolvedModifier {
                    grup_id: group.id,
                    opsi_id: option.id,
                    nama_grup: group.nama.clone(),
                    nama_opsi: option.nama,
                    harga_tambahan: option.harga_tambahan,
                });
            }

            if group.wajib != 0 && chosen == 0 {
                return Err(laravel::abort_with(
                    422,
                    format!("Pilih {} untuk {}.", group.nama, menu.nama),
                ));
            }

            if group.maks_pilih > 0 && chosen > group.maks_pilih {
                return Err(laravel::abort_with(
                    422,
                    format!(
                        "{} untuk {} maksimal {} pilihan.",
                        group.nama, menu.nama, group.maks_pilih
                    ),
                ));
            }
        }

        if matched != selected.len() {
            return Err(laravel::abort_with(
                422,
                format!(
                    "Ada pilihan modifier yang tidak berlaku untuk {}. Muat ulang halaman lalu coba lagi.",
                    menu.nama
                ),
            ));
        }

        let harga_tambahan = modifiers.iter().map(|modifier| modifier.harga_tambahan).sum::<i64>();
        let harga = menu.harga + harga_tambahan;
        let catatan = normalisasi_catatan(item.catatan.as_deref());

        total += harga * item.jumlah;
        resolved.push(ResolvedOrderItem {
            menu_id,
            nama: menu.nama,
            harga,
            jumlah: item.jumlah,
            modifiers,
            catatan,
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
        let catatan = item.catatan.as_deref();

        let item_id = db::query!(
            tx,
            "INSERT INTO item_pesanan (pesanan_id, menu_id, nama_menu, harga, jumlah, catatan)
             VALUES ({pesanan_id}, {menu_id}, {nama_menu}, {harga}, {jumlah}, {catatan})
             RETURNING id"
        )
        .insert_returning_id()
        .await?
        .ok_or_else(|| laravel::Error::msg("ID item pesanan tidak diterima dari database."))?;

        for modifier in item.modifiers {
            let grup_id = modifier.grup_id;
            let opsi_id = modifier.opsi_id;
            let nama_grup = modifier.nama_grup.as_str();
            let nama_opsi = modifier.nama_opsi.as_str();
            let harga_tambahan = modifier.harga_tambahan;

            db::query!(
                tx,
                "INSERT INTO item_pesanan_modifier
                    (item_pesanan_id, grup_id, opsi_id, nama_grup, nama_opsi, harga_tambahan)
                 VALUES
                    ({item_id}, {grup_id}, {opsi_id}, {nama_grup}, {nama_opsi}, {harga_tambahan})"
            )
            .insert()
            .await?;
        }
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
