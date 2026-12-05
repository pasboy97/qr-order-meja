use laravel::model::model;

use crate::support::qr;

#[model(table = "meja")]
#[serde(rename_all = "camelCase")]
pub struct Meja {
    pub id: i64,
    pub nama: String,
    pub token: String,
    #[default]
    pub aktif: bool,
    #[serde(skip)]
    pub dibuat_pada: i64,
}

impl Meja {
    pub fn menu_url(&self) -> String {
        let app_url = laravel::config().app.url.trim_end_matches('/').to_owned();

        format!("{app_url}/m/{}", self.token)
    }

    pub fn qr_svg(&self) -> laravel::Result<String> {
        qr::svg(&self.menu_url())
    }
}
