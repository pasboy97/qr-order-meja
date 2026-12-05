use laravel::db;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, db::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Pengaturan {
    pub id: i64,
    pub nama_toko: String,
    pub jam_buka: String,
    pub pajak_persen: i64,
    pub service_persen: i64,
    pub mode_pajak: String,
}

impl Pengaturan {
    pub async fn current() -> laravel::Result<Self> {
        Ok(db::query!(
            "SELECT id, nama_toko, jam_buka, pajak_persen, service_persen, mode_pajak
             FROM pengaturan
             ORDER BY id ASC
             LIMIT 1"
        )
        .select_one_as::<Self>()
        .await?
        .unwrap_or_else(Self::defaults))
    }

    pub fn defaults() -> Self {
        Self {
            id: 0,
            nama_toko: "Restoran Ku".to_owned(),
            jam_buka: "10.00 - 22.00".to_owned(),
            pajak_persen: 0,
            service_persen: 0,
            mode_pajak: "ditambah".to_owned(),
        }
    }

    pub fn pajak_termasuk(&self) -> bool {
        self.mode_pajak == "termasuk"
    }
}
