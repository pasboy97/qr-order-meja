use laravel::db::{self, col};
use laravel::head::{self, Head};
use laravel::http::{Created, NoContent};
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::validation::Sometimes;

use crate::models::Menu;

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

fn default_true() -> bool {
    true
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
            .description("Tambah, ubah, dan atur ketersediaan menu restoran."),
    );

    let menu = menu_list().await?;

    Ok(inertia::render("Admin/Menu", props! { menu }))
}

pub async fn index() -> laravel::Result<Json<Vec<Menu>>> {
    Ok(Json(menu_list().await?))
}

pub async fn store(Valid(input): Valid<StoreMenu>) -> laravel::Result<Created<Menu>> {
    let menu = create!(Menu {
        dibuat_pada: laravel::now().timestamp().as_second(),
        ..input
    })
    .await?;

    Ok(Created(menu))
}

pub async fn update(menu: Menu, Valid(input): Valid<UpdateMenu>) -> laravel::Result<Json<Menu>> {
    let mut menu = menu;

    update!(menu { ..input }).await?;

    Ok(Json(menu))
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
        menu.delete().await?;
    }

    Ok(NoContent)
}
