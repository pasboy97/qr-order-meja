use laravel::db;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use serde::Serialize;

use crate::actions::sumopod_settings;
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
    pub sumopod_mode: Option<String>,
    #[validate(url, max_length(2048))]
    pub sumopod_base_url: Option<String>,
    #[validate(max_length(2048))]
    pub sumopod_api_key: Option<String>,
    #[validate(max_length(2048))]
    pub sumopod_webhook_secret: Option<String>,
    #[validate(max_length(2048))]
    pub sumopod_webhook_token: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PengaturanPayload {
    id: i64,
    nama_toko: String,
    jam_buka: String,
    pajak_persen: i64,
    service_persen: i64,
    mode_pajak: String,
    sumopod_mode: String,
    sumopod_base_url: String,
    sumopod_webhook_url: String,
    sumopod_api_key_masked: Option<String>,
    sumopod_webhook_secret_masked: Option<String>,
    sumopod_webhook_token_masked: Option<String>,
}

fn nonempty(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
}

fn mask_secret(value: Option<&str>) -> Option<String> {
    let value = value.filter(|value| !value.is_empty())?;

    if value.chars().count() <= 4 {
        return Some("****".to_owned());
    }

    let suffix: String = value
        .chars()
        .rev()
        .take(4)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();

    Some(format!("****-{suffix}"))
}

async fn payload() -> laravel::Result<PengaturanPayload> {
    let pengaturan = Pengaturan::current().await?;
    let sumopod = sumopod_settings::resolve().await?;
    let app_url = laravel::config().app.url.trim_end_matches('/').to_owned();

    Ok(PengaturanPayload {
        id: pengaturan.id,
        nama_toko: pengaturan.nama_toko,
        jam_buka: pengaturan.jam_buka,
        pajak_persen: pengaturan.pajak_persen,
        service_persen: pengaturan.service_persen,
        mode_pajak: pengaturan.mode_pajak,
        sumopod_mode: sumopod.mode,
        sumopod_base_url: sumopod.base_url,
        sumopod_webhook_url: format!("{app_url}/api/sumopod/notifikasi"),
        sumopod_api_key_masked: mask_secret(sumopod.api_key.as_deref()),
        sumopod_webhook_secret_masked: mask_secret(sumopod.webhook_secret.as_deref()),
        sumopod_webhook_token_masked: mask_secret(sumopod.webhook_token.as_deref()),
    })
}

pub async fn page() -> laravel::Result<Page> {
    head::merge(
        Head::new()
            .title("Pengaturan Toko")
            .description("Atur identitas toko, komponen biaya, dan Payment Gateway SumoPod."),
    );

    let pengaturan = payload().await?;

    Ok(inertia::render("Admin/Pengaturan", props! { pengaturan }))
}

pub async fn index() -> laravel::Result<Json<PengaturanPayload>> {
    Ok(Json(payload().await?))
}

pub async fn update(Valid(input): Valid<UpdatePengaturan>) -> laravel::Result<Json<PengaturanPayload>> {
    let nama_toko = input.nama_toko.as_str();
    let jam_buka = input.jam_buka.as_str();
    let pajak_persen = input.pajak_persen;
    let service_persen = input.service_persen;
    let mode_pajak = input.mode_pajak.as_str();
    let current = Pengaturan::current().await?;
    let sumopod_mode = input
        .sumopod_mode
        .filter(|mode| !mode.trim().is_empty())
        .unwrap_or_else(|| current.sumopod_mode.clone());

    if !matches!(sumopod_mode.as_str(), "sandbox" | "live") {
        return Err(laravel::abort_with(422, "Mode SumoPod harus sandbox atau live."));
    }

    let sumopod_base_url = nonempty(input.sumopod_base_url.as_deref())
        .or_else(|| nonempty(current.sumopod_base_url.as_deref()))
        .unwrap_or_else(|| sumopod_settings::base_url_for_mode(&sumopod_mode).to_owned());
    let sumopod_api_key = nonempty(input.sumopod_api_key.as_deref());
    let sumopod_webhook_secret = nonempty(input.sumopod_webhook_secret.as_deref());
    let sumopod_webhook_token = nonempty(input.sumopod_webhook_token.as_deref());

    let updated = db::query!(
        "UPDATE pengaturan
         SET nama_toko = {nama_toko},
             jam_buka = {jam_buka},
             pajak_persen = {pajak_persen},
             service_persen = {service_persen},
             mode_pajak = {mode_pajak},
             sumopod_mode = {sumopod_mode},
             sumopod_base_url = {sumopod_base_url},
             sumopod_api_key = COALESCE({sumopod_api_key}, sumopod_api_key),
             sumopod_webhook_secret = COALESCE({sumopod_webhook_secret}, sumopod_webhook_secret),
             sumopod_webhook_token = COALESCE({sumopod_webhook_token}, sumopod_webhook_token)
         WHERE id = (SELECT id FROM pengaturan ORDER BY id ASC LIMIT 1)"
    )
    .update()
    .await?;

    if updated == 0 {
        db::query!(
            "INSERT INTO pengaturan
                (nama_toko, jam_buka, pajak_persen, service_persen, mode_pajak,
                 sumopod_mode, sumopod_base_url, sumopod_api_key,
                 sumopod_webhook_secret, sumopod_webhook_token)
             VALUES
                ({nama_toko}, {jam_buka}, {pajak_persen}, {service_persen}, {mode_pajak},
                 {sumopod_mode}, {sumopod_base_url}, {sumopod_api_key},
                 {sumopod_webhook_secret}, {sumopod_webhook_token})"
        )
        .insert()
        .await?;
    }

    Ok(Json(payload().await?))
}
