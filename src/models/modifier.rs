use laravel::model::model;

#[model(table = "grup_modifier")]
#[serde(rename_all = "camelCase")]
pub struct GrupModifier {
    pub id: i64,
    pub menu_id: i64,
    pub nama: String,
    #[default]
    pub wajib: bool,
    #[default]
    pub maks_pilih: i64,
    #[default]
    pub urutan: i64,
}

#[model(table = "opsi_modifier")]
#[serde(rename_all = "camelCase")]
pub struct OpsiModifier {
    pub id: i64,
    pub grup_id: i64,
    pub nama: String,
    #[default]
    pub harga_tambahan: i64,
    #[default]
    pub urutan: i64,
}
