use app::actions::sumopod_settings;
use app::models::Staf;
use hmac::{Hmac, Mac};
use laravel::db;
use laravel::testing::prelude::*;
use sha2::Sha256;

fn create_with_sumopod_env() -> Application {
    app::testing::configure()
        .with_envs([
            ("SUMOPOD_API_KEY", "env-key-9999"),
            ("SUMOPOD_BASE_URL", "https://env-sumopod.example"),
            ("SUMOPOD_WEBHOOK_SECRET", "env-secret-8888"),
        ])
        .create()
}

async fn login_as_admin(app: &Application) -> laravel::Result<laravel::testing::TestResponse> {
    let staf = Staf::factory().create().await?;

    Ok(app
        .post("/api/masuk")
        .from("/masuk")
        .form([("email", staf.email.as_str()), ("password", "password")])
        .await)
}

async fn create_pending_order(kode: &str, total: i64) -> laravel::Result<i64> {
    let now = laravel::now().timestamp().as_second();
    let expires = now + 900;

    let id = db::query!(
        "INSERT INTO pesanan
            (kode, meja_id, status, tipe, total, subtotal, dibuat_pada)
         VALUES
            ({kode}, NULL, 'menunggu_pembayaran', 'dine_in', {total}, {total}, {now})
         RETURNING id"
    )
    .insert_returning_id()
    .await?
    .expect("id pesanan");

    db::query!(
        "INSERT INTO pembayaran
            (pesanan_id, sumopod_order_id, transaksi_id, qr_url, nominal, status_sumopod, kedaluwarsa_pada)
         VALUES
            ({id}, {kode}, NULL, 'https://example.test/pay', {total}, 'pending', {expires})"
    )
    .insert()
    .await?;

    Ok(id)
}

async fn order_status(id: i64) -> laravel::Result<String> {
    let row = db::query!("SELECT status FROM pesanan WHERE id = {id}")
        .select_one()
        .await?
        .expect("pesanan tersimpan");

    row.try_get("status")
}

#[laravel::test]
async fn admin_can_save_sumopod_settings_without_exposing_secrets(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;

    let response = app
        .patch("/api/admin/pengaturan")
        .with_cookies_from(&login)
        .json(json!({
            "namaToko": "Toko Uji",
            "jamBuka": "08.00 - 20.00",
            "pajakPersen": 0,
            "servicePersen": 0,
            "modePajak": "ditambah",
            "sumopodMode": "live",
            "sumopodBaseUrl": "https://api-pay.sumopod.com",
            "sumopodApiKey": "key-test-db4a",
            "sumopodWebhookSecret": "whsec-test-wxyz",
            "sumopodWebhookToken": "whtok-test-1234",
        }))
        .await;

    response
        .assert_ok()
        .assert_json_path("sumopodMode", "live")
        .assert_json_path("sumopodBaseUrl", "https://api-pay.sumopod.com")
        .assert_json_path("sumopodApiKeyMasked", "****-db4a")
        .assert_json_path("sumopodWebhookSecretMasked", "****-wxyz")
        .assert_json_path("sumopodWebhookTokenMasked", "****-1234");

    let body = response.json().to_string();
    assert!(!body.contains("key-test-db4a"));
    assert!(!body.contains("whsec-test-wxyz"));
    assert!(!body.contains("whtok-test-1234"));

    let stored = db::query!(
        "SELECT sumopod_mode, sumopod_base_url, sumopod_api_key,
                sumopod_webhook_secret, sumopod_webhook_token
         FROM pengaturan ORDER BY id LIMIT 1"
    )
    .select_one()
    .await?
    .expect("pengaturan tersimpan");

    assert_eq!(stored.try_get::<String>("sumopod_mode")?, "live");
    assert_eq!(
        stored.try_get::<String>("sumopod_base_url")?,
        "https://api-pay.sumopod.com"
    );
    assert_eq!(stored.try_get::<String>("sumopod_api_key")?, "key-test-db4a");
    assert_eq!(stored.try_get::<String>("sumopod_webhook_secret")?, "whsec-test-wxyz");
    assert_eq!(stored.try_get::<String>("sumopod_webhook_token")?, "whtok-test-1234");

    app.get("/api/admin/pengaturan")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("sumopodApiKeyMasked", "****-db4a")
        .assert_json_path("sumopodWebhookSecretMasked", "****-wxyz")
        .assert_json_path("sumopodWebhookTokenMasked", "****-1234");

    Ok(())
}

#[laravel::test(app = create_with_sumopod_env)]
async fn sumopod_service_uses_db_first_then_env_fallback(app: Application) -> laravel::Result<()> {
    let from_env = sumopod_settings::resolve().await?;

    assert_eq!(from_env.base_url, "https://env-sumopod.example");
    assert_eq!(from_env.api_key.as_deref(), Some("env-key-9999"));
    assert_eq!(from_env.webhook_secret.as_deref(), Some("env-secret-8888"));
    assert_eq!(from_env.webhook_token, None);

    let login = login_as_admin(&app).await?;
    app.patch("/api/admin/pengaturan")
        .with_cookies_from(&login)
        .json(json!({
            "namaToko": "Toko DB",
            "jamBuka": "08.00 - 20.00",
            "pajakPersen": 0,
            "servicePersen": 0,
            "modePajak": "ditambah",
            "sumopodMode": "live",
            "sumopodBaseUrl": "https://db-sumopod.example",
            "sumopodApiKey": "db-key-1111",
            "sumopodWebhookSecret": "db-secret-2222",
            "sumopodWebhookToken": "db-token-3333",
        }))
        .await
        .assert_ok();

    let from_db = sumopod_settings::resolve().await?;

    assert_eq!(from_db.base_url, "https://db-sumopod.example");
    assert_eq!(from_db.api_key.as_deref(), Some("db-key-1111"));
    assert_eq!(from_db.webhook_secret.as_deref(), Some("db-secret-2222"));
    assert_eq!(from_db.webhook_token.as_deref(), Some("db-token-3333"));

    Ok(())
}

#[laravel::test]
async fn webhook_token_accepts_only_the_configured_token(app: Application) -> laravel::Result<()> {
    let id = create_pending_order("QRM-SETTINGS-TOKEN", 25_000).await?;
    let token = "whtok-test-1234";

    db::query!(
        "UPDATE pengaturan
         SET sumopod_webhook_token = {token}, sumopod_webhook_secret = NULL"
    )
    .update()
    .await?;

    app.post("/api/sumopod/notifikasi")
        .header("x-webhook-token", "whtok-salah")
        .json(json!({
            "event": "payment.paid",
            "data": {
                "order_id": "QRM-SETTINGS-TOKEN",
                "amount": 25_000,
                "status": "paid",
            },
        }))
        .await
        .assert_unauthorized();

    assert_eq!(order_status(id).await?, "menunggu_pembayaran");

    app.post("/api/sumopod/notifikasi")
        .header("x-webhook-token", token)
        .json(json!({
            "event": "payment.paid",
            "data": {
                "order_id": "QRM-SETTINGS-TOKEN",
                "amount": 25_000,
                "status": "paid",
                "transaction_id": "TRX-TOKEN-1",
            },
        }))
        .await
        .assert_ok();

    assert_eq!(order_status(id).await?, "dibayar");

    Ok(())
}

#[laravel::test]
async fn webhook_hmac_signature_is_verified_when_configured(app: Application) -> laravel::Result<()> {
    let id = create_pending_order("QRM-SETTINGS-HMAC", 30_000).await?;
    let secret = "whsec-test-hmac";

    db::query!(
        "UPDATE pengaturan
         SET sumopod_webhook_token = NULL, sumopod_webhook_secret = {secret}"
    )
    .update()
    .await?;

    let body = json!({
        "event": "payment.paid",
        "data": {
            "order_id": "QRM-SETTINGS-HMAC",
            "amount": 30_000,
            "status": "paid",
            "transaction_id": "TRX-HMAC-1",
        },
    })
    .to_string();

    app.post("/api/sumopod/notifikasi")
        .header("content-type", "application/json")
        .header("x-webhook-signature", "sha256=salah")
        .body(body.clone())
        .await
        .assert_unauthorized();

    assert_eq!(order_status(id).await?, "menunggu_pembayaran");

    let mut mac = Hmac::<Sha256>::new_from_slice(secret.as_bytes()).expect("hmac");
    mac.update(body.as_bytes());
    let signature = format!(
        "sha256={}",
        mac.finalize()
            .into_bytes()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>()
    );

    app.post("/api/sumopod/notifikasi")
        .header("content-type", "application/json")
        .header("x-webhook-signature", signature)
        .body(body)
        .await
        .assert_ok();

    assert_eq!(order_status(id).await?, "dibayar");

    Ok(())
}
