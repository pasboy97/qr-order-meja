use laravel::db;
use laravel::http::{Created, NoContent};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::Sometimes;
use serde::Serialize;

use crate::actions::menu_catalog;
use crate::models::{GrupModifier, Menu, OpsiModifier};

#[derive(db::FromRow, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModifierOptionPayload {
    pub id: i64,
    pub grup_id: i64,
    pub nama: String,
    pub harga_tambahan: i64,
    pub urutan: i64,
}

#[derive(db::FromRow)]
struct GroupRow {
    id: i64,
    menu_id: i64,
    nama: String,
    wajib: i64,
    maks_pilih: i64,
    urutan: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModifierGroupPayload {
    pub id: i64,
    pub menu_id: i64,
    pub nama: String,
    pub wajib: bool,
    pub maks_pilih: i64,
    pub urutan: i64,
    pub opsi: Vec<ModifierOptionPayload>,
}

#[laravel::input(fills = GrupModifier)]
#[serde(rename_all = "camelCase")]
#[validate(anyone)]
pub struct StoreModifierGroup {
    #[validate(required, max_length(100))]
    pub nama: String,
    #[serde(default)]
    pub wajib: bool,
    #[serde(default = "default_maks_pilih")]
    #[validate(min_value(1), max_value(20))]
    pub maks_pilih: i64,
    #[serde(default)]
    pub urutan: i64,
}

#[laravel::input(fills = GrupModifier)]
#[serde(rename_all = "camelCase")]
#[validate(anyone)]
pub struct UpdateModifierGroup {
    #[validate(required, max_length(100))]
    pub nama: Sometimes<String>,
    pub wajib: Sometimes<bool>,
    #[validate(min_value(1), max_value(20))]
    pub maks_pilih: Sometimes<i64>,
    pub urutan: Sometimes<i64>,
}

#[laravel::input(fills = OpsiModifier)]
#[serde(rename_all = "camelCase")]
#[validate(anyone)]
pub struct StoreModifierOption {
    #[validate(required, max_length(100))]
    pub nama: String,
    #[serde(default)]
    #[validate(min_value(0))]
    pub harga_tambahan: i64,
    #[serde(default)]
    pub urutan: i64,
}

#[laravel::input(fills = OpsiModifier)]
#[serde(rename_all = "camelCase")]
#[validate(anyone)]
pub struct UpdateModifierOption {
    #[validate(required, max_length(100))]
    pub nama: Sometimes<String>,
    #[validate(min_value(0))]
    pub harga_tambahan: Sometimes<i64>,
    pub urutan: Sometimes<i64>,
}

fn default_maks_pilih() -> i64 {
    1
}

async fn group_payload(row: GroupRow) -> laravel::Result<ModifierGroupPayload> {
    let grup_id = row.id;
    let opsi = db::query!(
        "SELECT id, grup_id, nama, harga_tambahan, urutan
         FROM opsi_modifier
         WHERE grup_id = {grup_id}
         ORDER BY urutan ASC, id ASC"
    )
    .select_as::<ModifierOptionPayload>()
    .await?;

    Ok(ModifierGroupPayload {
        id: row.id,
        menu_id: row.menu_id,
        nama: row.nama,
        wajib: row.wajib != 0,
        maks_pilih: row.maks_pilih,
        urutan: row.urutan,
        opsi,
    })
}

async fn group_payload_by_id(grup_id: i64) -> laravel::Result<ModifierGroupPayload> {
    let row = db::query!(
        "SELECT id, menu_id, nama, wajib, maks_pilih, urutan
         FROM grup_modifier
         WHERE id = {grup_id}"
    )
    .select_one_as::<GroupRow>()
    .await?
    .ok_or_else(|| laravel::abort(404))?;

    group_payload(row).await
}

pub async fn all_group_payloads() -> laravel::Result<Vec<ModifierGroupPayload>> {
    let rows = db::query!(
        "SELECT id, menu_id, nama, wajib, maks_pilih, urutan
         FROM grup_modifier
         ORDER BY menu_id ASC, urutan ASC, id ASC"
    )
    .select_as::<GroupRow>()
    .await?;

    let mut groups = Vec::with_capacity(rows.len());

    for row in rows {
        groups.push(group_payload(row).await?);
    }

    Ok(groups)
}

pub async fn groups(menu: Menu) -> laravel::Result<Json<Vec<ModifierGroupPayload>>> {
    let menu_id = menu.id;
    let rows = db::query!(
        "SELECT id, menu_id, nama, wajib, maks_pilih, urutan
         FROM grup_modifier
         WHERE menu_id = {menu_id}
         ORDER BY urutan ASC, id ASC"
    )
    .select_as::<GroupRow>()
    .await?;

    let mut groups = Vec::with_capacity(rows.len());

    for row in rows {
        groups.push(group_payload(row).await?);
    }

    Ok(Json(groups))
}

pub async fn store(
    menu: Menu,
    Valid(input): Valid<StoreModifierGroup>,
) -> laravel::Result<Created<ModifierGroupPayload>> {
    let group = create!(GrupModifier {
        menu_id: menu.id,
        ..input
    })
    .await?;

    menu_catalog::forget_cache().await;

    Ok(Created(group_payload_by_id(group.id).await?))
}

pub async fn update(
    grup: GrupModifier,
    Valid(input): Valid<UpdateModifierGroup>,
) -> laravel::Result<Json<ModifierGroupPayload>> {
    let mut grup = grup;
    update!(grup { ..input }).await?;
    menu_catalog::forget_cache().await;

    Ok(Json(group_payload_by_id(grup.id).await?))
}

pub async fn destroy(grup: GrupModifier) -> laravel::Result<NoContent> {
    let grup_id = grup.id;

    db::query!("DELETE FROM opsi_modifier WHERE grup_id = {grup_id}")
        .delete()
        .await?;
    grup.delete().await?;
    menu_catalog::forget_cache().await;

    Ok(NoContent)
}

pub async fn store_option(
    grup: GrupModifier,
    Valid(input): Valid<StoreModifierOption>,
) -> laravel::Result<Created<ModifierOptionPayload>> {
    let option = create!(OpsiModifier {
        grup_id: grup.id,
        ..input
    })
    .await?;
    menu_catalog::forget_cache().await;

    Ok(Created(ModifierOptionPayload {
        id: option.id,
        grup_id: option.grup_id,
        nama: option.nama,
        harga_tambahan: option.harga_tambahan,
        urutan: option.urutan,
    }))
}

pub async fn update_option(
    opsi: OpsiModifier,
    Valid(input): Valid<UpdateModifierOption>,
) -> laravel::Result<Json<ModifierOptionPayload>> {
    let mut opsi = opsi;
    update!(opsi { ..input }).await?;
    menu_catalog::forget_cache().await;

    Ok(Json(ModifierOptionPayload {
        id: opsi.id,
        grup_id: opsi.grup_id,
        nama: opsi.nama,
        harga_tambahan: opsi.harga_tambahan,
        urutan: opsi.urutan,
    }))
}

pub async fn destroy_option(opsi: OpsiModifier) -> laravel::Result<NoContent> {
    opsi.delete().await?;
    menu_catalog::forget_cache().await;

    Ok(NoContent)
}
