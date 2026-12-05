use laravel::db::{self, col};
use laravel::head::{self, Head};
use laravel::http::{Created, NoContent, UploadedFile};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::storage;
use laravel::validation::Sometimes;
use serde::Serialize;

use crate::actions::menu_catalog;
use crate::http::handlers::admin::menu_modifiers::{ModifierGroupPayload, all_group_payloads};
use crate::models::Menu;
use crate::support::photos;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MenuPayload {
    id: i64,
    nama: String,
    deskripsi: Option<String>,
    kategori: String,
    harga: i64,
    foto: Option<String>,
    foto_url: Option<String>,
    gambar_url: Option<String>,
    tersedia: bool,
}

#[laravel::input(fills = Menu)]
#[validate(anyone)]
pub struct StoreMenu {
    #[validate(required, max_length(255))]
    pub nama: String,
    #[validate(max_length(1000))]
    pub deskripsi: Option<String>,
    #[validate(required, max_length(100))]
    pub kategori: String,
    #[validate(required, min_value(1))]
    pub harga: i64,
    #[validate(url, max_length(2048))]
    pub gambar_url: Option<String>,
    #[serde(default = "default_true")]
    pub tersedia: bool,
}

#[laravel::input(fills = Menu)]
#[validate(anyone)]
pub struct UpdateMenu {
    #[validate(required, max_length(255))]
    pub nama: Sometimes<String>,
    #[validate(max_length(1000))]
    pub deskripsi: Sometimes<Option<String>>,
    #[validate(required, max_length(100))]
    pub kategori: Sometimes<String>,
    #[validate(required, min_value(1))]
    pub harga: Sometimes<i64>,
    #[validate(url, max_length(2048))]
    pub gambar_url: Sometimes<Option<String>>,
    pub tersedia: Sometimes<bool>,
}

#[laravel::input]
#[validate(anyone)]
pub struct UploadMenuPhoto {
    #[validate(required, image, max_kilobytes(4096))]
    pub foto: UploadedFile,
}

fn default_true() -> bool {
    true
}

async fn payload(menu: &Menu) -> laravel::Result<MenuPayload> {
    Ok(MenuPayload {
        id: menu.id,
        nama: menu.nama.clone(),
        deskripsi: menu.deskripsi.clone(),
        kategori: menu.kategori.clone(),
        harga: menu.harga,
        foto: menu.foto.clone(),
        foto_url: photos::public_url(menu.foto.as_deref(), menu.gambar_url.as_deref()).await,
        gambar_url: menu.gambar_url.clone(),
        tersedia: menu.tersedia,
    })
}

async fn payloads(menu: Vec<Menu>) -> laravel::Result<Vec<MenuPayload>> {
    let mut payloads = Vec::with_capacity(menu.len());

    for menu in &menu {
        payloads.push(payload(menu).await?);
    }

    Ok(payloads)
}

async fn menu_list() -> laravel::Result<Vec<Menu>> {
    Menu::query()
        .filter(Menu::disembunyikan.eq(false))
        .order_by(Menu::id.asc())
        .get()
        .await
}

pub async fn page() -> laravel::Result<Page> {
    head::merge(
        Head::new()
            .title("Kelola Menu")
            .description("Tambah, ubah, atur ketersediaan, foto, dan modifier menu restoran."),
    );

    let menu = menu_list().await?;
    let menu = payloads(menu).await?;
    let modifier_groups: Vec<ModifierGroupPayload> = all_group_payloads().await?;

    Ok(inertia::render(
        "Admin/Menu",
        props! {
            menu => menu,
            modifierGroups => modifier_groups,
        },
    ))
}

pub async fn index() -> laravel::Result<Json<Vec<MenuPayload>>> {
    let menu = menu_list().await?;

    Ok(Json(payloads(menu).await?))
}

pub async fn store(Valid(input): Valid<StoreMenu>) -> laravel::Result<Created<MenuPayload>> {
    let menu = create!(Menu {
        dibuat_pada: laravel::now().timestamp().as_second(),
        foto: None,
        ..input
    })
    .await?;

    menu_catalog::forget_cache().await;

    Ok(Created(payload(&menu).await?))
}

pub async fn update(menu: Menu, Valid(input): Valid<UpdateMenu>) -> laravel::Result<Json<MenuPayload>> {
    let mut menu = menu;

    update!(menu { ..input }).await?;
    menu_catalog::forget_cache().await;

    Ok(Json(payload(&menu).await?))
}

pub async fn upload_photo(menu: Menu, Valid(input): Valid<UploadMenuPhoto>) -> laravel::Result<Json<MenuPayload>> {
    let mut menu = menu;
    let old_photo = menu.foto.clone();
    let path = input.foto.store("menu").disk("public").await?;

    update!(menu { foto: Some(path) }).await?;

    if let Some(foto) = old_photo.filter(|foto| !foto.is_empty())
        && let Ok(disk) = storage::disk("public")
        && let Err(error) = disk.delete(&foto).await
    {
        tracing::warn!(menu_id = menu.id, error = %error, "Foto menu lama gagal dihapus");
    }

    menu_catalog::forget_cache().await;

    Ok(Json(payload(&menu).await?))
}

pub async fn destroy(mut menu: Menu) -> laravel::Result<NoContent> {
    let pernah_dipesan = db::table("item_pesanan")
        .filter(col("menu_id").eq(menu.id))
        .exists()
        .await?;

    if pernah_dipesan {
        update!(menu {
            disembunyikan: true,
            tersedia: false
        })
        .await?;
    } else {
        let menu_id = menu.id;
        let foto = menu.foto.clone();
        let groups = db::query!("SELECT id FROM grup_modifier WHERE menu_id = {menu_id}")
            .select_as::<i64>()
            .await?;

        for grup_id in groups {
            db::query!("DELETE FROM opsi_modifier WHERE grup_id = {grup_id}")
                .delete()
                .await?;
            db::query!("DELETE FROM grup_modifier WHERE id = {grup_id}")
                .delete()
                .await?;
        }

        menu.delete().await?;

        if let Some(foto) = foto.filter(|foto| !foto.is_empty())
            && let Ok(disk) = storage::disk("public")
            && let Err(error) = disk.delete(&foto).await
        {
            tracing::warn!(menu_id = menu_id, error = %error, "Foto menu gagal dihapus");
        }
    }

    menu_catalog::forget_cache().await;

    Ok(NoContent)
}
