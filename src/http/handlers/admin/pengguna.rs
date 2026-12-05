use laravel::auth::Authenticated;
use laravel::db;
use laravel::hash::Password;
use laravel::head::{self, Head};
use laravel::http::{Created, NoContent};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::Sometimes;
use serde::Serialize;

use crate::models::Staf;

#[derive(db::FromRow, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PenggunaPayload {
    id: i64,
    nama: String,
    email: String,
    peran: String,
    aktif: bool,
    dibuat_pada: i64,
}

#[laravel::input(fills = Staf)]
#[validate(authenticated)]
pub struct StorePengguna {
    #[validate(required, max_length(100))]
    nama: String,
    #[transform(lowercase)]
    #[validate(required, email, max_length(255), unique(Staf::email))]
    email: String,
    #[validate(required, one_of("admin", "kasir", "pramusaji"))]
    peran: String,
    #[serde(default = "default_true")]
    aktif: bool,
    #[validate(required, password)]
    password: Password,
}

#[laravel::input(fills = Staf)]
#[validate(authenticated)]
pub struct UpdatePengguna {
    #[validate(required, max_length(100))]
    nama: Sometimes<String>,
    #[transform(lowercase)]
    #[validate(
        required,
        email,
        max_length(255),
        unique(Staf::email, ignore = route("staf"))
    )]
    email: Sometimes<String>,
    #[validate(required, one_of("admin", "kasir", "pramusaji"))]
    peran: Sometimes<String>,
    aktif: Sometimes<bool>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct ResetPassword {
    #[validate(required, password, confirmed)]
    password: Password,
}

#[derive(db::FromRow)]
struct CountRow {
    total: i64,
}

fn default_true() -> bool {
    true
}

fn payload(staf: &Staf) -> PenggunaPayload {
    PenggunaPayload {
        id: staf.id,
        nama: staf.nama.clone(),
        email: staf.email.clone(),
        peran: staf.peran.clone(),
        aktif: staf.aktif,
        dibuat_pada: staf.dibuat_pada,
    }
}

async fn pengguna_list() -> laravel::Result<Vec<PenggunaPayload>> {
    db::query!(
        "SELECT id, nama, email, peran, aktif, dibuat_pada
         FROM pengguna
         ORDER BY nama ASC, id ASC"
    )
    .select_as::<PenggunaPayload>()
    .await
}

async fn other_active_admins(pengguna_id: i64) -> laravel::Result<i64> {
    let row = db::query!(
        "SELECT COUNT(*) AS total
         FROM pengguna
         WHERE peran = 'admin' AND aktif = 1 AND id <> {pengguna_id}"
    )
    .select_one_as::<CountRow>()
    .await?
    .ok_or_else(|| laravel::Error::msg("Jumlah admin tidak diterima dari database."))?;

    Ok(row.total)
}

async fn ensure_admin_remaining(pengguna: &Staf, next_peran: &str, next_aktif: bool) -> laravel::Result<()> {
    let stops_being_active_admin =
        pengguna.aktif && pengguna.peran == "admin" && !(next_peran == "admin" && next_aktif);

    if stops_being_active_admin && other_active_admins(pengguna.id).await? == 0 {
        return Err(laravel::abort_with(422, "Minimal harus ada satu admin aktif."));
    }

    Ok(())
}

pub async fn page(current: Authenticated<Staf>) -> laravel::Result<Page> {
    head::merge(
        Head::new()
            .title("Kelola Pengguna")
            .description("Tambah, ubah, nonaktifkan, dan atur ulang kata sandi akun staf."),
    );

    let users = pengguna_list().await?;

    Ok(inertia::render(
        "Admin/Pengguna",
        props! {
            users,
            currentUserId => current.id,
        },
    ))
}

pub async fn index() -> laravel::Result<Json<Vec<PenggunaPayload>>> {
    Ok(Json(pengguna_list().await?))
}

pub async fn store(Valid(input): Valid<StorePengguna>) -> laravel::Result<Created<PenggunaPayload>> {
    let staf = create!(Staf {
        nama: input.nama,
        email: input.email,
        peran: input.peran,
        aktif: input.aktif,
        password: &input.password,
        dibuat_pada: laravel::now().timestamp().as_second(),
    })
    .await?;

    Ok(Created(payload(&staf)))
}

pub async fn update(
    current: Authenticated<Staf>,
    mut staf: Staf,
    Valid(input): Valid<UpdatePengguna>,
) -> laravel::Result<Json<PenggunaPayload>> {
    let next_peran = input.peran.present().cloned().unwrap_or_else(|| staf.peran.clone());
    let next_aktif = input.aktif.present().copied().unwrap_or(staf.aktif);

    if staf.id == current.id && !next_aktif {
        return Err(laravel::abort_with(422, "Tidak bisa menonaktifkan akun sendiri."));
    }

    ensure_admin_remaining(&staf, &next_peran, next_aktif).await?;

    update!(staf { ..input }).await?;

    Ok(Json(payload(&staf)))
}

pub async fn reset_password(
    mut staf: Staf,
    Valid(input): Valid<ResetPassword>,
) -> laravel::Result<Json<serde_json::Value>> {
    update!(staf {
        password: &input.password
    })
    .await?;

    Ok(Json(serde_json::json!({
        "id": staf.id,
        "message": "Kata sandi pengguna diperbarui.",
    })))
}

pub async fn destroy(current: Authenticated<Staf>, staf: Staf) -> laravel::Result<NoContent> {
    if staf.id == current.id {
        return Err(laravel::abort_with(422, "Tidak bisa menghapus akun sendiri."));
    }

    ensure_admin_remaining(&staf, "kasir", false).await?;

    let pengguna_id = staf.id;
    let punya_shift =
        db::query!("SELECT 1 FROM shift WHERE kasir_id = {pengguna_id} OR penerima_id = {pengguna_id} LIMIT 1")
            .select_one()
            .await?
            .is_some();
    let punya_pembayaran = db::query!("SELECT 1 FROM pembayaran WHERE kasir_id = {pengguna_id} LIMIT 1")
        .select_one()
        .await?
        .is_some();

    if punya_shift || punya_pembayaran {
        return Err(laravel::abort_with(
            409,
            "Pengguna memiliki riwayat shift atau pembayaran. Nonaktifkan akun ini.",
        ));
    }

    staf.delete().await?;

    Ok(NoContent)
}
