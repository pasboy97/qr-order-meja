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

    Ok(())
}

async fn seed_staf(now: i64, email: &str, password: &str, peran: &str) -> laravel::Result<()> {
    let password_hash = hash::make(password).await?;

    db::query!(
        "INSERT INTO pengguna (email, password_hash, peran, dibuat_pada)
         VALUES ({email}, {password_hash}, {peran}, {now})
         ON CONFLICT(email) DO UPDATE SET
             password_hash = excluded.password_hash,
             peran = excluded.peran,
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

    seed_staf(now, email, password, "admin").await
}

async fn seed_kasir(now: i64) -> laravel::Result<()> {
    let config = laravel::config();
    let kasir = config.section::<Kasir>();
    let email = kasir.email.as_deref().unwrap_or("kasir@qrorder.local");
    let password = kasir.password.as_deref().unwrap_or("kasir12345");

    seed_staf(now, email, password, "kasir").await
}

async fn seed_pramusaji(now: i64) -> laravel::Result<()> {
    let config = laravel::config();
    let pramusaji = config.section::<Pramusaji>();
    let email = pramusaji.email.as_deref().unwrap_or("pramusaji@qrorder.local");
    let password = pramusaji.password.as_deref().unwrap_or("pramusaji12345");

    seed_staf(now, email, password, "pramusaji").await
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
