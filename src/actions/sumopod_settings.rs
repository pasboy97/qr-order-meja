use crate::config::SumoPod;
use crate::models::Pengaturan;

pub const SANDBOX_BASE_URL: &str = "https://api-pay-sandbox.sumopod.com";
pub const LIVE_BASE_URL: &str = "https://api-pay.sumopod.com";

#[derive(Debug, Clone)]
pub struct SumoPodSettings {
    pub mode: String,
    pub base_url: String,
    pub api_key: Option<String>,
    pub webhook_secret: Option<String>,
    pub webhook_token: Option<String>,
}

fn nonempty(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(ToOwned::to_owned)
}

pub fn base_url_for_mode(mode: &str) -> &'static str {
    if mode == "live" {
        LIVE_BASE_URL
    } else {
        SANDBOX_BASE_URL
    }
}

pub async fn resolve() -> laravel::Result<SumoPodSettings> {
    let settings = Pengaturan::current().await?;
    let config = laravel::config();
    let env = config.section::<SumoPod>();
    let mode = if settings.sumopod_mode == "live" {
        "live".to_owned()
    } else {
        "sandbox".to_owned()
    };
    let base_url = nonempty(settings.sumopod_base_url.as_deref()).unwrap_or_else(|| {
        if mode == "live" {
            LIVE_BASE_URL.to_owned()
        } else {
            env.base_url.trim().to_owned()
        }
    });
    let api_key = nonempty(settings.sumopod_api_key.as_deref()).or_else(|| nonempty(env.api_key.as_deref()));
    let webhook_secret =
        nonempty(settings.sumopod_webhook_secret.as_deref()).or_else(|| nonempty(env.webhook_secret.as_deref()));
    let webhook_token = nonempty(settings.sumopod_webhook_token.as_deref());

    Ok(SumoPodSettings {
        mode,
        base_url,
        api_key,
        webhook_secret,
        webhook_token,
    })
}
