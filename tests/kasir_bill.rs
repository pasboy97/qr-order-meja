use app::models::Staf;
use laravel::db::{self, values};
use laravel::testing::prelude::*;

#[derive(db::FromRow)]
struct PaymentRow {
    status_sumopod: String,
    nominal: i64,
    bill_id: Option<i64>,
}

fn create_without_sumopod() -> Application {
    app::testing::configure().with_envs([("SUMOPOD_API_KEY", "")]).create()
}

fn create_with_webhook() -> Application {
    app::testing::configure()
        .with_envs([
            ("SUMOPOD_API_KEY", ""),
            ("SUMOPOD_WEBHOOK_SECRET", "test-webhook-secret"),
        ])
        .create()
}

async fn login_as_admin(app: &Application) -> laravel::Result<laravel::testing::TestResponse> {
    let staf = Staf::factory().create().await?;
    let response = app
        .post("/api/masuk")
        .from("/masuk")
        .form([("email", staf.email.as_str()), ("password", "password")])
        .await;

    app.post("/api/kasir/shift")
        .with_cookies_from(&response)
        .json(json!({ "uangAwal": 100_000 }))
        .await
        .assert_ok();

    Ok(response)
}

async fn seed_meja(nama: &str) -> laravel::Result<i64> {
    let now = laravel::now().timestamp().as_second();
    let token = format!("m{}", laravel::str::random(7));

    db::table("meja")
        .insert_get_id(
            values! { nama: nama, token: token, aktif: true, dibuat_pada: now },
            "id",
        )
        .await
}

async fn seed_menu(nama: &str, harga: i64) -> laravel::Result<i64> {
    let now = laravel::now().timestamp().as_second();

    db::table("menu")
        .insert_get_id(
            values! {
                nama: nama,
                kategori: "Makanan",
                harga: harga,
                tersedia: true,
                disembunyikan: false,
                dibuat_pada: now,
            },
            "id",
        )
        .await
}

async fn bill_id_for(kode: &str) -> laravel::Result<i64> {
    let row = db::query!("SELECT id FROM bill WHERE kode = {kode}")
        .select_one()
        .await?
        .expect("bill tersimpan");

    row.try_get("id")
}

async fn order_status(order_id: i64) -> laravel::Result<String> {
    let row = db::query!("SELECT status FROM pesanan WHERE id = {order_id}")
        .select_one()
        .await?
        .expect("pesanan tersimpan");

    row.try_get("status")
}

#[laravel::test]
async fn kasir_opens_adds_and_closes_bill_with_cash(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;
    let meja_id = seed_meja("Meja Bill Tunai").await?;
    let nasi_id = seed_menu("Nasi Bill Tunai", 28000).await?;
    let teh_id = seed_menu("Teh Bill Tunai", 8000).await?;

    let created = app
        .post("/api/kasir/bill")
        .with_cookies_from(&login)
        .json(json!({
            "mejaId": meja_id,
            "items": [{ "menuId": nasi_id, "jumlah": 2 }],
        }))
        .await;

    created
        .assert_created()
        .assert_json_path("tableId", meja_id)
        .assert_json_path("total", 56000)
        .assert_json_count_at("orders", 1);

    let bill_code = created.json()["code"].as_str().expect("kode bill").to_owned();
    let first_order_id = created.json()["orders"][0]["id"].as_i64().expect("pesanan pertama");

    assert!(bill_code.starts_with(&format!("BILL-{meja_id}-")));

    app.post("/api/kasir/bill")
        .with_cookies_from(&login)
        .json(json!({
            "mejaId": meja_id,
            "items": [{ "menuId": nasi_id, "jumlah": 1 }],
        }))
        .header("accept", "text/html")
        .await
        .assert_status(409)
        .assert_json_path("message", "Meja ini sudah punya bill terbuka.");

    let added = app
        .post(format!("/api/kasir/bill/{meja_id}/tambah"))
        .with_cookies_from(&login)
        .json(json!({
            "items": [{ "menuId": teh_id, "jumlah": 2 }],
        }))
        .await;

    added
        .assert_ok()
        .assert_json_path("total", 72000)
        .assert_json_count_at("orders", 2);

    let second_order_id = added.json()["orders"][1]["id"].as_i64().expect("pesanan kedua");

    let dapur = app.get("/api/dapur/pesanan").with_cookies_from(&login).await;
    dapur.assert_ok();

    let kitchen_orders = dapur.json();
    let kitchen_orders = kitchen_orders.as_array().expect("daftar dapur");

    assert!(
        kitchen_orders
            .iter()
            .any(|order| order["id"] == first_order_id && order["status"] == "open_bill")
    );

    app.patch(format!("/api/dapur/pesanan/{first_order_id}/status"))
        .with_cookies_from(&login)
        .json(json!({ "status": "diproses" }))
        .await
        .assert_ok();

    let bill_id = bill_id_for(&bill_code).await?;

    app.post(format!("/api/kasir/bill/{meja_id}/tutup"))
        .with_cookies_from(&login)
        .json(json!({ "metode": "tunai" }))
        .await
        .assert_ok()
        .assert_json(json!({
            "status": "closed",
            "metode": "tunai",
            "billCode": bill_code,
            "total": 72000,
        }));

    app.get("/api/kasir/bill")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_count(0);

    assert_eq!(order_status(first_order_id).await?, "diproses");
    assert_eq!(order_status(second_order_id).await?, "dibayar");

    let bill_status: String = db::query!("SELECT status FROM bill WHERE id = {bill_id}")
        .select_one()
        .await?
        .expect("bill tersimpan")
        .try_get("status")?;

    assert_eq!(bill_status, "closed");

    let payments = db::query!(
        "SELECT status_sumopod, nominal, bill_id
         FROM pembayaran
         WHERE pesanan_id IN (SELECT id FROM pesanan WHERE meja_id = {meja_id})
         ORDER BY id"
    )
    .select_as::<PaymentRow>()
    .await?;

    assert_eq!(payments.len(), 2);
    assert!(payments.iter().all(|payment| payment.status_sumopod == "tunai"));
    assert!(payments.iter().all(|payment| payment.bill_id == Some(bill_id)));
    assert_eq!(payments.iter().map(|payment| payment.nominal).sum::<i64>(), 72000);

    Ok(())
}

#[laravel::test(app = create_without_sumopod)]
async fn qris_failure_keeps_bill_open_and_cash_can_still_close(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;
    let meja_id = seed_meja("Meja Bill QRIS Gagal").await?;
    let menu_id = seed_menu("Menu Bill QRIS Gagal", 35000).await?;

    let created = app
        .post("/api/kasir/bill")
        .with_cookies_from(&login)
        .json(json!({
            "mejaId": meja_id,
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
        }))
        .await;

    created.assert_created();

    let bill_code = created.json()["code"].as_str().expect("kode bill").to_owned();
    let bill_id = bill_id_for(&bill_code).await?;

    app.post(format!("/api/kasir/bill/{meja_id}/tutup"))
        .with_cookies_from(&login)
        .json(json!({ "metode": "qris" }))
        .header("accept", "text/html")
        .await
        .assert_status(502)
        .assert_json_path(
            "message",
            "QRIS belum bisa dibuat karena kunci SumoPod belum diisi. Bill tetap terbuka, coba lagi atau bayar tunai.",
        );

    let bill_status: String = db::query!("SELECT status FROM bill WHERE id = {bill_id}")
        .select_one()
        .await?
        .expect("bill tersimpan")
        .try_get("status")?;

    assert_eq!(bill_status, "open");

    let payment_count: i64 = db::query!("SELECT COUNT(*) AS total FROM pembayaran WHERE bill_id = {bill_id}")
        .select_one()
        .await?
        .expect("hitungan pembayaran")
        .try_get("total")?;

    assert_eq!(payment_count, 0);

    app.get("/api/kasir/bill")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_count(1);

    app.post(format!("/api/kasir/bill/{meja_id}/tutup"))
        .with_cookies_from(&login)
        .json(json!({ "metode": "tunai" }))
        .await
        .assert_ok();

    app.get("/api/kasir/bill")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_count(0);

    Ok(())
}

#[laravel::test(app = create_with_webhook)]
async fn paid_bill_webhook_settles_all_orders_once(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;
    let meja_id = seed_meja("Meja Bill QRIS Lunas").await?;
    let menu_id = seed_menu("Menu Bill QRIS Lunas", 28000).await?;
    let teh_id = seed_menu("Teh Bill QRIS Lunas", 8000).await?;

    let created = app
        .post("/api/kasir/bill")
        .with_cookies_from(&login)
        .json(json!({
            "mejaId": meja_id,
            "items": [{ "menuId": menu_id, "jumlah": 2 }],
        }))
        .await;

    created.assert_created();

    let bill_code = created.json()["code"].as_str().expect("kode bill").to_owned();
    let order_id = created.json()["orders"][0]["id"].as_i64().expect("pesanan");

    let added = app
        .post(format!("/api/kasir/bill/{meja_id}/tambah"))
        .with_cookies_from(&login)
        .json(json!({
            "items": [{ "menuId": teh_id, "jumlah": 1 }],
        }))
        .await;

    added.assert_ok();

    let second_order_id = added.json()["orders"][1]["id"].as_i64().expect("pesanan kedua");
    let total = added.json()["total"].as_i64().expect("total");
    let bill_id = bill_id_for(&bill_code).await?;

    let now = laravel::now().timestamp().as_second();
    let expires_at_ts = now + 900;
    let amount_gross = total + 412;
    let payment_id = "pay_bill_test";
    let payment_link = "https://example.test/pay/bill";

    db::query!(
        "INSERT INTO pembayaran
            (pesanan_id, bill_id, sumopod_order_id, transaksi_id, qr_url, nominal, status_sumopod,
             kedaluwarsa_pada, payment_id, payment_link_url, amount_gross, fee, net_amount, expires_at)
         VALUES
            ({order_id}, {bill_id}, {payment_id}, NULL, {payment_link}, {total}, 'pending',
             {expires_at_ts}, {payment_id}, {payment_link}, {amount_gross}, 412, {total},
             '2026-12-06T00:00:00+00:00')"
    )
    .insert()
    .await?;

    app.post(format!("/api/kasir/bill/{meja_id}/tutup"))
        .with_cookies_from(&login)
        .json(json!({ "metode": "qris" }))
        .await
        .assert_ok()
        .assert_json_path("paymentLinkUrl", payment_link)
        .assert_json_path("paymentStatus", "pending");

    app.post("/api/sumopod/notifikasi")
        .header("x-webhook-secret", "test-webhook-secret")
        .json(json!({
            "event": "payment.paid",
            "data": {
                "order_id": bill_code.clone(),
                "amount": amount_gross,
                "status": "paid",
                "transaction_id": "TRX-BILL-1",
            },
        }))
        .await
        .assert_ok()
        .assert_json(json!({
            "status": "ok",
            "bill": bill_code.clone(),
            "order_status": "dibayar",
        }));

    assert_eq!(order_status(order_id).await?, "dibayar");
    assert_eq!(order_status(second_order_id).await?, "dibayar");

    let kasir = app.get("/api/kasir/pesanan").with_cookies_from(&login).await;
    kasir.assert_ok();

    let kasir_orders = kasir.json();
    let kasir_orders = kasir_orders.as_array().expect("daftar kasir");

    for id in [order_id, second_order_id] {
        let order = kasir_orders
            .iter()
            .find(|order| order["id"] == id)
            .expect("pesanan di daftar kasir");

        assert_eq!(order["paymentStatus"], "paid");
    }

    let bill_status: String = db::query!("SELECT status FROM bill WHERE id = {bill_id}")
        .select_one()
        .await?
        .expect("bill tersimpan")
        .try_get("status")?;

    assert_eq!(bill_status, "closed");

    let payment = db::query!("SELECT status_sumopod, transaksi_id FROM pembayaran WHERE bill_id = {bill_id}")
        .select_one()
        .await?
        .expect("pembayaran tersimpan");

    assert_eq!(payment.try_get::<String>("status_sumopod")?, "paid");
    assert_eq!(payment.try_get::<String>("transaksi_id")?, "TRX-BILL-1");

    app.post("/api/sumopod/notifikasi")
        .header("x-webhook-secret", "test-webhook-secret")
        .json(json!({
            "event": "payment.paid",
            "data": {
                "order_id": bill_code.clone(),
                "amount": amount_gross,
                "status": "paid",
            },
        }))
        .await
        .assert_ok()
        .assert_json(json!({ "status": "ignored", "reason": "sudah_diproses" }));

    Ok(())
}
