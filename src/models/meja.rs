use laravel::model::model;
use qrcode::QrCode;
use qrcode::render::svg;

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
        let code = QrCode::new(self.menu_url().as_bytes())
            .map_err(|error| laravel::Error::msg(format!("QR {} gagal dibuat: {error}", self.nama)))?;

        Ok(code
            .render::<svg::Color>()
            .min_dimensions(240, 240)
            .dark_color(svg::Color("#0F172A"))
            .light_color(svg::Color("#FFFFFF"))
            .build())
    }
}
