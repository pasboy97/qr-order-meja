use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct SumoPod {
    #[env("SUMOPOD_API_KEY")]
    pub api_key: Option<String>,
    #[env("SUMOPOD_BASE_URL", default = "https://api-pay-sandbox.sumopod.com")]
    pub base_url: String,
    #[env("SUMOPOD_WEBHOOK_SECRET")]
    pub webhook_secret: Option<String>,
    #[env("QRIS_EXPIRY_MINUTES", default = 15)]
    pub qris_expiry_minutes: i64,
}
