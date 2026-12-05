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
    #[serde(skip)]
    pub sumopod_mode: String,
    #[serde(skip)]
    pub sumopod_base_url: Option<String>,
    #[serde(skip)]
    pub sumopod_api_key: Option<String>,
    #[serde(skip)]
    pub sumopod_webhook_secret: Option<String>,
    #[serde(skip)]
    pub sumopod_webhook_token: Option<String>,
}

impl Pengaturan {
    pub async fn current() -> laravel::Result<Self> {
        Ok(db::query!(
            "SELECT id, nama_toko, jam_buka, pajak_persen, service_persen, mode_pajak,
                    sumopod_mode, sumopod_base_url, sumopod_api_key,
                    sumopod_webhook_secret, sumopod_webhook_token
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
            sumopod_mode: "sandbox".to_owned(),
            sumopod_base_url: None,
            sumopod_api_key: None,
            sumopod_webhook_secret: None,
            sumopod_webhook_token: None,
        }
    }

    pub fn pajak_termasuk(&self) -> bool {
        self.mode_pajak == "termasuk"
    }
}
