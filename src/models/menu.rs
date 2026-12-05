use laravel::model::model;

#[model(table = "menu")]
#[serde(rename_all = "camelCase")]
pub struct Menu {
    pub id: i64,
    pub nama: String,
    pub deskripsi: Option<String>,
    pub kategori: String,
    pub harga: i64,
    pub gambar_url: Option<String>,
    pub foto: Option<String>,
    #[default]
    pub tersedia: bool,
    #[default]
    #[serde(skip)]
    pub disembunyikan: bool,
    #[serde(skip)]
    pub dibuat_pada: i64,
}
