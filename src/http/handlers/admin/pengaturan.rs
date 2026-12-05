use laravel::db;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::models::Pengaturan;

#[laravel::input]
#[serde(rename_all = "camelCase")]
#[validate(anyone)]
pub struct UpdatePengaturan {
    #[validate(required, max_length(100))]
    pub nama_toko: String,
    #[validate(required, max_length(100))]
    pub jam_buka: String,
    #[validate(min_value(0), max_value(100))]
    pub pajak_persen: i64,
    #[validate(min_value(0), max_value(100))]
    pub service_persen: i64,
    #[validate(required, one_of("ditambah", "termasuk"))]
    pub mode_pajak: String,
}

pub async fn page() -> laravel::Result<Page> {
    head::merge(
        Head::new()
            .title("Pengaturan Toko")
            .description("Atur nama toko, jam buka, pajak, dan biaya layanan."),
    );

    let pengaturan = Pengaturan::current().await?;

    Ok(inertia::render("Admin/Pengaturan", props! { pengaturan }))
}

pub async fn index() -> laravel::Result<Json<Pengaturan>> {
    Ok(Json(Pengaturan::current().await?))
}

pub async fn update(Valid(input): Valid<UpdatePengaturan>) -> laravel::Result<Json<Pengaturan>> {
    let nama_toko = input.nama_toko.as_str();
    let jam_buka = input.jam_buka.as_str();
    let pajak_persen = input.pajak_persen;
    let service_persen = input.service_persen;
    let mode_pajak = input.mode_pajak.as_str();

    let updated = db::query!(
        "UPDATE pengaturan
         SET nama_toko = {nama_toko},
             jam_buka = {jam_buka},
             pajak_persen = {pajak_persen},
             service_persen = {service_persen},
             mode_pajak = {mode_pajak}
         WHERE id = (SELECT id FROM pengaturan ORDER BY id ASC LIMIT 1)"
    )
    .update()
    .await?;

    if updated == 0 {
        db::query!(
            "INSERT INTO pengaturan (nama_toko, jam_buka, pajak_persen, service_persen, mode_pajak)
             VALUES ({nama_toko}, {jam_buka}, {pajak_persen}, {service_persen}, {mode_pajak})"
        )
        .insert()
        .await?;
    }

    Ok(Json(Pengaturan::current().await?))
}
