use app::models::Staf;
use laravel::db::{self, values};
use laravel::testing::prelude::*;

fn create_without_sumopod() -> Application {
    app::testing::configure().with_envs([("SUMOPOD_API_KEY", "")]).create()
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

async fn seed_meja(nama: &str) -> laravel::Result<(i64, String)> {
    let now = laravel::now().timestamp().as_second();
    let token = format!("m{}", laravel::str::random(7));
    let id = db::table("meja")
        .insert_get_id(
            values! { nama: nama, token: token.as_str(), aktif: true, dibuat_pada: now },
            "id",
        )
        .await?;

    Ok((id, token))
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

async fn seed_modifier(menu_id: i64) -> laravel::Result<i64> {
    let grup_id = db::table("grup_modifier")
        .insert_get_id(
            values! {
                menu_id: menu_id,
                nama: "Level Pedas",
                wajib: true,
                maks_pilih: 1,
                urutan: 0,
            },
            "id",
        )
        .await?;

    db::table("opsi_modifier")
        .insert_get_id(
            values! {
                grup_id: grup_id,
                nama: "Pedas",
                harga_tambahan: 0,
                urutan: 0,
            },
            "id",
        )
        .await
}

async fn order_status(kode: &str) -> laravel::Result<String> {
    let row = db::query!("SELECT status FROM pesanan WHERE kode = {kode}")
        .select_one()
        .await?
        .expect("pesanan tersimpan");

    row.try_get("status")
}

#[laravel::test]
async fn direct_dine_in_cash_reaches_kitchen(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;
    let (meja_id, _) = seed_meja("Meja POS Dine In").await?;
    let menu_id = seed_menu("Nasi POS Dine In", 25_000).await?;

    app.post("/api/kasir/pesanan-langsung")
        .with_cookies_from(&login)
        .json(json!({
            "tipe": "dine_in",
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
            "metode": "tunai",
        }))
        .await
        .assert_status(422)
        .assert_json_path("message", "Pilih meja untuk pesanan di tempat.");

    let created = app
        .post("/api/kasir/pesanan-langsung")
        .with_cookies_from(&login)
        .json(json!({
            "tipe": "dine_in",
            "mejaId": meja_id,
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
            "metode": "tunai",
        }))
        .await;

    created
        .assert_ok()
        .assert_json_path("status", "dibayar")
        .assert_json_path("tipe", "dine_in")
        .assert_json_path("table", "Meja POS Dine In")
        .assert_json_path("total", 25_000)
        .assert_json_path("paymentStatus", "tunai");

    let kode = created.json()["kode"].as_str().expect("kode pesanan").to_owned();
    let order = db::query!(
        "SELECT meja_id, tipe, nama_pelanggan, status, dibayar_pada
         FROM pesanan WHERE kode = {kode}"
    )
    .select_one()
    .await?
    .expect("pesanan tersimpan");

    assert_eq!(order.try_get::<i64>("meja_id")?, meja_id);
    assert_eq!(order.try_get::<String>("tipe")?, "dine_in");
    assert_eq!(order.try_get::<String>("status")?, "dibayar");
    assert!(order.try_get::<Option<i64>>("dibayar_pada")?.is_some());
    assert_eq!(order.try_get::<Option<String>>("nama_pelanggan")?, None);

    let payment = db::query!(
        "SELECT status_sumopod FROM pembayaran
         WHERE pesanan_id = (SELECT id FROM pesanan WHERE kode = {kode})"
    )
    .select_one()
    .await?
    .expect("pembayaran tersimpan");

    assert_eq!(payment.try_get::<String>("status_sumopod")?, "tunai");

    let dapur = app.get("/api/dapur/pesanan").with_cookies_from(&login).await;
    dapur.assert_ok();

    let orders = dapur.json();
    let order = orders
        .as_array()
        .expect("daftar dapur")
        .iter()
        .find(|order| order["code"] == kode)
        .expect("pesanan di dapur");

    assert_eq!(order["tipe"], "dine_in");
    assert_eq!(order["table"], "Meja POS Dine In");

    Ok(())
}

#[laravel::test]
async fn direct_takeaway_cash_reaches_kitchen_and_delivery(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;
    let menu_id = seed_menu("Paket Take Away", 30_000).await?;

    let created = app
        .post("/api/kasir/pesanan-langsung")
        .with_cookies_from(&login)
        .json(json!({
            "tipe": "takeaway",
            "namaPelanggan": "Rina",
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
            "metode": "tunai",
        }))
        .await;

    created
        .assert_ok()
        .assert_json_path("status", "dibayar")
        .assert_json_path("tipe", "takeaway")
        .assert_json_path("table", "Take Away")
        .assert_json_path("namaPelanggan", "Rina")
        .assert_json_path("total", 30_000);

    let kode = created.json()["kode"].as_str().expect("kode pesanan").to_owned();
    let order = db::query!("SELECT meja_id, tipe, nama_pelanggan FROM pesanan WHERE kode = {kode}")
        .select_one()
        .await?
        .expect("pesanan tersimpan");

    assert_eq!(order.try_get::<Option<i64>>("meja_id")?, None);
    assert_eq!(order.try_get::<String>("tipe")?, "takeaway");
    assert_eq!(
        order.try_get::<Option<String>>("nama_pelanggan")?,
        Some("Rina".to_owned())
    );

    let dapur = app.get("/api/dapur/pesanan").with_cookies_from(&login).await;
    dapur.assert_ok();

    let orders = dapur.json();
    let order = orders
        .as_array()
        .expect("daftar dapur")
        .iter()
        .find(|order| order["code"] == kode)
        .expect("pesanan di dapur");

    assert_eq!(order["tipe"], "takeaway");
    assert_eq!(order["table"], "Take Away");
    assert_eq!(order["namaPelanggan"], "Rina");

    let id = order["id"].as_i64().expect("id pesanan");

    app.patch(format!("/api/dapur/pesanan/{id}/status"))
        .with_cookies_from(&login)
        .json(json!({ "status": "diproses" }))
        .await
        .assert_ok();

    app.patch(format!("/api/dapur/pesanan/{id}/status"))
        .with_cookies_from(&login)
        .json(json!({ "status": "siap" }))
        .await
        .assert_ok();

    let antar = app.get("/api/antar/pesanan").with_cookies_from(&login).await;
    antar.assert_ok();

    let orders = antar.json();
    let order = orders
        .as_array()
        .expect("daftar antar")
        .iter()
        .find(|order| order["code"] == kode)
        .expect("pesanan take away di antar");

    assert_eq!(order["tipe"], "takeaway");
    assert_eq!(order["table"], "Take Away");
    assert_eq!(order["namaPelanggan"], "Rina");

    Ok(())
}

#[laravel::test(app = create_without_sumopod)]
async fn direct_takeaway_qris_failure_does_not_create_order(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;
    let menu_id = seed_menu("Paket QRIS Gagal", 30_000).await?;

    app.post("/api/kasir/pesanan-langsung")
        .with_cookies_from(&login)
        .json(json!({
            "tipe": "takeaway",
            "namaPelanggan": "Budi",
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
            "metode": "qris",
        }))
        .header("accept", "text/html")
        .await
        .assert_status(502)
        .assert_json_path(
            "message",
            "QRIS belum bisa dibuat. Pesanan tidak diteruskan, coba lagi atau bayar tunai.",
        );

    let order_count: i64 = db::query!("SELECT COUNT(*) AS total FROM pesanan")
        .select_one()
        .await?
        .expect("hitungan pesanan")
        .try_get("total")?;
    let payment_count: i64 = db::query!("SELECT COUNT(*) AS total FROM pembayaran")
        .select_one()
        .await?
        .expect("hitungan pembayaran")
        .try_get("total")?;

    assert_eq!(order_count, 0);
    assert_eq!(payment_count, 0);

    Ok(())
}

#[laravel::test]
async fn open_bill_cash_close_still_works_with_direct_order_schema(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;
    let (meja_id, _) = seed_meja("Meja Open Bill Regresi").await?;
    let menu_id = seed_menu("Menu Open Bill Regresi", 20_000).await?;
    let option_id = seed_modifier(menu_id).await?;

    let created = app
        .post("/api/kasir/bill")
        .with_cookies_from(&login)
        .json(json!({
            "mejaId": meja_id,
            "items": [{
                "menuId": menu_id,
                "jumlah": 1,
                "opsiModifierIds": [option_id],
            }],
        }))
        .await;

    created.assert_created();

    let kode = created.json()["code"].as_str().expect("kode bill").to_owned();
    let order_code = created.json()["orders"][0]["code"]
        .as_str()
        .expect("kode pesanan bill")
        .to_owned();

    app.post(format!("/api/kasir/bill/{meja_id}/tutup"))
        .with_cookies_from(&login)
        .json(json!({ "metode": "tunai" }))
        .await
        .assert_ok()
        .assert_json_path("status", "closed")
        .assert_json_path("billCode", kode);

    assert_eq!(order_status(&order_code).await?, "dibayar");

    Ok(())
}

#[laravel::test]
async fn kitchen_page_renders_many_paid_orders(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;
    let (meja_id, _) = seed_meja("Meja Dapur Ramai").await?;
    let menu_id = seed_menu("Menu Dapur Ramai", 15_000).await?;

    for _ in 0..14 {
        app.post("/api/kasir/pesanan-langsung")
            .with_cookies_from(&login)
            .json(json!({
                "tipe": "dine_in",
                "mejaId": meja_id,
                "items": [{ "menuId": menu_id, "jumlah": 1 }],
                "metode": "tunai",
            }))
            .await
            .assert_ok();
    }

    let dapur = app.get("/api/dapur/pesanan").with_cookies_from(&login).await;
    dapur.assert_ok();

    let orders = dapur.json();
    let paid = orders
        .as_array()
        .expect("daftar dapur")
        .iter()
        .filter(|order| order["status"] == "dibayar")
        .count();

    assert!(paid >= 14);
    app.get("/dapur").with_cookies_from(&login).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn illegal_kitchen_transition_returns_json(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;
    let (meja_id, _) = seed_meja("Meja Transisi Ilegal").await?;
    let menu_id = seed_menu("Menu Transisi Ilegal", 20_000).await?;

    let created = app
        .post("/api/kasir/pesanan-langsung")
        .with_cookies_from(&login)
        .json(json!({
            "tipe": "dine_in",
            "mejaId": meja_id,
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
            "metode": "tunai",
        }))
        .await;

    created.assert_ok();

    let kode = created.json()["kode"].as_str().expect("kode pesanan").to_owned();
    let id = db::query!("SELECT id FROM pesanan WHERE kode = {kode}")
        .select_one()
        .await?
        .expect("pesanan tersimpan")
        .try_get::<i64>("id")?;

    app.patch(format!("/api/dapur/pesanan/{id}/status"))
        .with_cookies_from(&login)
        .json(json!({ "status": "siap" }))
        .header("accept", "text/html")
        .await
        .assert_status(422)
        .assert_json_path("message", "Status pesanan hanya bisa berubah dari dibayar ke diproses.");

    Ok(())
}
