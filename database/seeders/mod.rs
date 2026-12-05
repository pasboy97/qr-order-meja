use laravel::db;
use laravel::db::seeder;
use laravel::hash;

use crate::config::{Admin, Kasir, Pramusaji};

struct MejaSeed {
    nama: &'static str,
    token: &'static str,
}

struct MenuSeed {
    nama: &'static str,
    deskripsi: &'static str,
    kategori: &'static str,
    harga: i64,
    tersedia: bool,
}

const MEJA: [MejaSeed; 12] = [
    MejaSeed {
        nama: "Meja 1",
        token: "a7k2m9q1",
    },
    MejaSeed {
        nama: "Meja 2",
        token: "b3n8p4r2",
    },
    MejaSeed {
        nama: "Meja 3",
        token: "c9q1s5t3",
    },
    MejaSeed {
        nama: "Meja 4",
        token: "d2r7u8v4",
    },
    MejaSeed {
        nama: "Meja 5",
        token: "e5t3w9x5",
    },
    MejaSeed {
        nama: "Meja 6",
        token: "f8u6y2z6",
    },
    MejaSeed {
        nama: "Meja 7",
        token: "k3m9x2ab",
    },
    MejaSeed {
        nama: "Meja 8",
        token: "g4v1z7b8",
    },
    MejaSeed {
        nama: "Meja 9",
        token: "h6w5c3d9",
    },
    MejaSeed {
        nama: "Meja 10",
        token: "j2x8d9e0",
    },
    MejaSeed {
        nama: "Meja 11",
        token: "k7y4e1f2",
    },
    MejaSeed {
        nama: "Meja 12",
        token: "m1z6f2g3",
    },
];

const MENU: [MenuSeed; 8] = [
    MenuSeed {
        nama: "Nasi Goreng Kampung",
        deskripsi: "Nasi goreng dengan telur, ayam suwir, dan sambal kampung.",
        kategori: "Makanan",
        harga: 28_000,
        tersedia: true,
    },
    MenuSeed {
        nama: "Mie Goreng Seafood",
        deskripsi: "Mie goreng dengan udang, cumi, dan sayuran.",
        kategori: "Makanan",
        harga: 30_000,
        tersedia: false,
    },
    MenuSeed {
        nama: "Ayam Bakar Madu",
        deskripsi: "Ayam bakar bumbu madu dengan lalapan dan sambal.",
        kategori: "Makanan",
        harga: 35_000,
        tersedia: true,
    },
    MenuSeed {
        nama: "Tahu Crispy",
        deskripsi: "Tahu goreng renyah dengan saus kacang.",
        kategori: "Camilan",
        harga: 15_000,
        tersedia: true,
    },
    MenuSeed {
        nama: "Pisang Goreng Keju",
        deskripsi: "Pisang goreng dengan topping keju dan susu kental manis.",
        kategori: "Camilan",
        harga: 16_000,
        tersedia: true,
    },
    MenuSeed {
        nama: "Es Teh Manis",
        deskripsi: "Teh manis dingin dengan es batu.",
        kategori: "Minuman",
        harga: 8_000,
        tersedia: true,
    },
    MenuSeed {
        nama: "Es Jeruk Peras",
        deskripsi: "Jeruk peras segar dengan es batu.",
        kategori: "Minuman",
        harga: 12_000,
        tersedia: true,
    },
    MenuSeed {
        nama: "Kopi Susu Gula Aren",
        deskripsi: "Kopi susu dengan gula aren.",
        kategori: "Minuman",
        harga: 18_000,
        tersedia: true,
    },
];

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    let now = laravel::now().timestamp().as_second();

    seed_admin(now).await?;
    seed_kasir(now).await?;
    seed_pramusaji(now).await?;
    seed_meja(now).await?;
    seed_menu(now).await?;
    seed_modifier().await?;

    Ok(())
}

async fn seed_staf(now: i64, nama: &str, email: &str, password: &str, peran: &str) -> laravel::Result<()> {
    let password_hash = hash::make(password).await?;

    db::query!(
        "INSERT INTO pengguna (nama, email, password_hash, peran, aktif, dibuat_pada)
         VALUES ({nama}, {email}, {password_hash}, {peran}, 1, {now})
         ON CONFLICT(email) DO UPDATE SET
             nama = excluded.nama,
             password_hash = excluded.password_hash,
             peran = excluded.peran,
             aktif = excluded.aktif,
             dibuat_pada = excluded.dibuat_pada"
    )
    .insert()
    .await?;

    Ok(())
}

async fn seed_admin(now: i64) -> laravel::Result<()> {
    let config = laravel::config();
    let admin = config.section::<Admin>();
    let email = admin
        .email
        .as_deref()
        .ok_or_else(|| laravel::Error::msg("ADMIN_EMAIL belum diisi di .env."))?;
    let password = admin
        .password
        .as_deref()
        .ok_or_else(|| laravel::Error::msg("ADMIN_PASSWORD belum diisi di .env."))?;

    seed_staf(now, "Admin", email, password, "admin").await
}

async fn seed_kasir(now: i64) -> laravel::Result<()> {
    let config = laravel::config();
    let kasir = config.section::<Kasir>();
    let email = kasir.email.as_deref().unwrap_or("kasir@qrorder.local");
    let password = kasir.password.as_deref().unwrap_or("kasir12345");

    seed_staf(now, "Kasir", email, password, "kasir").await
}

async fn seed_pramusaji(now: i64) -> laravel::Result<()> {
    let config = laravel::config();
    let pramusaji = config.section::<Pramusaji>();
    let email = pramusaji.email.as_deref().unwrap_or("pramusaji@qrorder.local");
    let password = pramusaji.password.as_deref().unwrap_or("pramusaji12345");

    seed_staf(now, "Pramusaji", email, password, "pramusaji").await
}

async fn seed_meja(now: i64) -> laravel::Result<()> {
    for meja in MEJA {
        let nama = meja.nama;
        let token = meja.token;

        db::query!(
            "INSERT OR IGNORE INTO meja (nama, token, aktif, dibuat_pada)
             VALUES ({nama}, {token}, 1, {now})"
        )
        .insert()
        .await?;
    }

    Ok(())
}

async fn seed_menu(now: i64) -> laravel::Result<()> {
    for menu in MENU {
        let nama = menu.nama;
        let deskripsi = menu.deskripsi;
        let kategori = menu.kategori;
        let harga = menu.harga;
        let tersedia = if menu.tersedia { 1 } else { 0 };

        db::query!(
            "INSERT INTO menu (nama, deskripsi, kategori, harga, gambar_url, tersedia, disembunyikan, dibuat_pada)
             SELECT {nama}, {deskripsi}, {kategori}, {harga}, NULL, {tersedia}, 0, {now}
             WHERE NOT EXISTS (SELECT 1 FROM menu WHERE nama = {nama})"
        )
        .insert()
        .await?;
    }

    Ok(())
}

async fn seed_modifier_group(
    menu_id: i64,
    nama: &str,
    wajib: bool,
    maks_pilih: i64,
    urutan: i64,
    options: &[(&str, i64)],
) -> laravel::Result<()> {
    let wajib = if wajib { 1 } else { 0 };

    db::query!(
        "INSERT INTO grup_modifier (menu_id, nama, wajib, maks_pilih, urutan)
         SELECT {menu_id}, {nama}, {wajib}, {maks_pilih}, {urutan}
         WHERE NOT EXISTS (
             SELECT 1 FROM grup_modifier WHERE menu_id = {menu_id} AND nama = {nama}
         )"
    )
    .insert()
    .await?;

    let row = db::query!("SELECT id FROM grup_modifier WHERE menu_id = {menu_id} AND nama = {nama}")
        .select_one()
        .await?
        .ok_or_else(|| laravel::Error::msg("Grup modifier gagal dibuat."))?;
    let grup_id: i64 = row.try_get("id")?;

    for (index, &(nama_opsi, harga_tambahan)) in options.iter().enumerate() {
        let opsi_urutan = urutan + index as i64;

        db::query!(
            "INSERT INTO opsi_modifier (grup_id, nama, harga_tambahan, urutan)
             SELECT {grup_id}, {nama_opsi}, {harga_tambahan}, {opsi_urutan}
             WHERE NOT EXISTS (
                 SELECT 1 FROM opsi_modifier WHERE grup_id = {grup_id} AND nama = {nama_opsi}
             )"
        )
        .insert()
        .await?;
    }

    Ok(())
}

async fn seed_modifier() -> laravel::Result<()> {
    let kopi = db::query!("SELECT id FROM menu WHERE nama = 'Kopi Susu Gula Aren'")
        .select_one()
        .await?;
    let nasi = db::query!("SELECT id FROM menu WHERE nama = 'Nasi Goreng Kampung'")
        .select_one()
        .await?;

    if let Some(kopi) = kopi {
        let menu_id: i64 = kopi.try_get("id")?;

        seed_modifier_group(menu_id, "Level Gula", true, 1, 1, &[("Less Sweet", 0), ("Normal", 0)]).await?;
        seed_modifier_group(
            menu_id,
            "Tambahan",
            false,
            2,
            2,
            &[("Extra Shot", 12_000), ("Oatmilk", 7_000)],
        )
        .await?;
    }

    if let Some(nasi) = nasi {
        let menu_id: i64 = nasi.try_get("id")?;

        seed_modifier_group(
            menu_id,
            "Level Pedas",
            true,
            1,
            1,
            &[("Tidak Pedas", 0), ("Sedang", 0), ("Pedas", 0)],
        )
        .await?;
        seed_modifier_group(
            menu_id,
            "Tambahan",
            false,
            2,
            2,
            &[("Telur Mata Sapi", 8_000), ("Ayam Suwir", 10_000)],
        )
        .await?;
    }

    Ok(())
}
