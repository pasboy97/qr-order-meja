use laravel::db::{self, col};
use laravel::head::{self, Head};
use laravel::http::{Created, NoContent};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::Sometimes;
use serde::Serialize;
use serde_json::json;

use crate::models::Meja;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MejaPayload {
    id: i64,
    nama: String,
    token: String,
    aktif: bool,
    qr_svg: String,
}

#[laravel::input(fills = Meja)]
#[validate(anyone)]
pub struct StoreMeja {
    #[validate(required, max_length(100), unique(Meja::nama))]
    pub nama: String,
}

#[laravel::input(fills = Meja)]
#[validate(anyone)]
pub struct UpdateMeja {
    #[validate(required, max_length(100), unique(Meja::nama, ignore = route("meja")))]
    pub nama: Sometimes<String>,
    pub aktif: Sometimes<bool>,
}

fn payload(meja: &Meja) -> laravel::Result<MejaPayload> {
    Ok(MejaPayload {
        id: meja.id,
        nama: meja.nama.clone(),
        token: meja.token.clone(),
        aktif: meja.aktif,
        qr_svg: meja.qr_svg()?,
    })
}

fn payloads(meja: Vec<Meja>) -> laravel::Result<Vec<MejaPayload>> {
    meja.iter().map(payload).collect()
}

async fn meja_list() -> laravel::Result<Vec<Meja>> {
    Meja::query().order_by(Meja::id.asc()).get().await
}

async fn unique_token() -> laravel::Result<String> {
    loop {
        let token = laravel::str::random(8).to_ascii_lowercase();
        let dipakai = Meja::query()
            .filter(Meja::token.eq(token.as_str()))
            .exists()
            .await?;

        if !dipakai {
            return Ok(token);
        }
    }
}

pub async fn page() -> laravel::Result<Page> {
    head::merge(
        Head::new()
            .title("Kelola Meja")
            .description("Tambah meja, atur status aktif, dan cetak QR untuk dipasang di meja."),
    );

    let tables = payloads(meja_list().await?)?;

    Ok(inertia::render("Admin/Meja", props! { tables }))
}

pub async fn qr(meja: Meja) -> laravel::Result<Page> {
    let menu_url = meja.menu_url();
    let qr_svg = meja.qr_svg()?;

    head::merge(
        Head::new()
            .title(format!("QR {}", meja.nama))
            .description(format!("QR meja untuk membuka menu {}.", meja.nama)),
    );

    Ok(inertia::render(
        "Admin/MejaQr",
        props! {
            tableName => meja.nama,
            menuUrl => menu_url,
            qrSvg => qr_svg,
        },
    ))
}

pub async fn index() -> laravel::Result<Json<Vec<MejaPayload>>> {
    Ok(Json(payloads(meja_list().await?)?))
}

pub async fn store(Valid(input): Valid<StoreMeja>) -> laravel::Result<Created<MejaPayload>> {
    let meja = create!(Meja {
        token: unique_token().await?,
        dibuat_pada: laravel::now().timestamp().as_second(),
        ..input
    })
    .await?;

    Ok(Created(payload(&meja)?))
}

pub async fn update(meja: Meja, Valid(input): Valid<UpdateMeja>) -> laravel::Result<Json<MejaPayload>> {
    let mut meja = meja;

    update!(meja { ..input }).await?;

    Ok(Json(payload(&meja)?))
}

pub async fn destroy(meja: Meja) -> laravel::Result<Response> {
    let pernah_dipakai = db::table("pesanan")
        .filter(col("meja_id").eq(meja.id))
        .exists()
        .await?;

    if pernah_dipakai {
        return Ok(Json(json!({
            "message": "Meja sudah dipakai pesanan. Nonaktifkan meja ini."
        }))
        .with_status(StatusCode::CONFLICT));
    }

    meja.delete().await?;

    Ok(NoContent.into_response())
}
