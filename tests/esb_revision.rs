use app::models::Staf;
use laravel::db::{self, values};
use laravel::http::client::Attachment;
use laravel::storage;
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
                kategori: "Minuman",
                harga: harga,
                tersedia: true,
                disembunyikan: false,
                dibuat_pada: now,
            },
            "id",
        )
        .await
}

async fn seed_group(menu_id: i64, nama: &str, wajib: bool, maks_pilih: i64) -> laravel::Result<i64> {
    db::table("grup_modifier")
        .insert_get_id(
            values! {
                menu_id: menu_id,
                nama: nama,
                wajib: wajib,
                maks_pilih: maks_pilih,
                urutan: 0,
            },
            "id",
        )
        .await
}

async fn seed_option(grup_id: i64, nama: &str, harga_tambahan: i64) -> laravel::Result<i64> {
    db::table("opsi_modifier")
        .insert_get_id(
            values! {
                grup_id: grup_id,
                nama: nama,
                harga_tambahan: harga_tambahan,
                urutan: 0,
            },
            "id",
        )
        .await
}

async fn pesanan_id(kode: &str) -> laravel::Result<i64> {
    let row = db::query!("SELECT id FROM pesanan WHERE kode = {kode}")
        .select_one()
        .await?
        .expect("pesanan tersimpan");

    row.try_get("id")
}

#[laravel::test(app = create_without_sumopod)]
async fn customer_order_with_modifier_reaches_kitchen_and_cash(app: Application) -> laravel::Result<()> {
    let (_, token) = seed_meja("Meja Modifier").await?;
    let menu_id = seed_menu("Kopi Modifier", 18_000).await?;
    let gula_id = seed_group(menu_id, "Level Gula", true, 1).await?;
    let less_sweet = seed_option(gula_id, "Less Sweet", 0).await?;
    let tambahan_id = seed_group(menu_id, "Tambahan", false, 2).await?;
    let extra_shot = seed_option(tambahan_id, "Extra Shot", 12_000).await?;

    let created = app
        .post("/api/pesanan")
        .json(json!({
            "tokenMeja": token,
            "items": [{
                "menuId": menu_id,
                "jumlah": 2,
                "opsiModifierIds": [less_sweet, extra_shot],
                "catatan": "Es sedikit",
            }],
            "pelangganHp": "08123456789",
            "pelangganEmail": "pelanggan@example.com",
        }))
        .await;

    created
        .assert_created()
        .assert_json_path("total", 60_000)
        .assert_json_path("kode", created.json()["kode"].clone());

    let kode = created.json()["kode"].as_str().expect("kode pesanan").to_owned();
    let order_id = pesanan_id(&kode).await?;

    let item = db::query!("SELECT harga, jumlah, catatan FROM item_pesanan WHERE pesanan_id = {order_id}")
        .select_one()
        .await?
        .expect("item pesanan tersimpan");

    assert_eq!(item.try_get::<i64>("harga")?, 30_000);
    assert_eq!(item.try_get::<i64>("jumlah")?, 2);
    assert_eq!(item.try_get::<String>("catatan")?, "Es sedikit");

    let modifiers = db::query!(
        "SELECT nama_grup, nama_opsi, harga_tambahan
         FROM item_pesanan_modifier
         WHERE item_pesanan_id = (SELECT id FROM item_pesanan WHERE pesanan_id = {order_id})"
    )
    .select()
    .await?;

    assert_eq!(modifiers.len(), 2);

    let customer =
        db::query!("SELECT pelanggan_hp, pelanggan_email, subtotal, total FROM pesanan WHERE id = {order_id}")
            .select_one()
            .await?
            .expect("pesanan tersimpan");

    assert_eq!(customer.try_get::<String>("pelanggan_hp")?, "08123456789");
    assert_eq!(customer.try_get::<String>("pelanggan_email")?, "pelanggan@example.com");
    assert_eq!(customer.try_get::<i64>("subtotal")?, 60_000);
    assert_eq!(customer.try_get::<i64>("total")?, 60_000);

    let login = login_as_admin(&app).await?;

    app.post(format!("/api/kasir/pesanan/{order_id}/tunai"))
        .with_cookies_from(&login)
        .await
        .assert_ok();

    let dapur = app.get("/api/dapur/pesanan").with_cookies_from(&login).await;
    dapur.assert_ok();

    let orders = dapur.json();
    let order = orders
        .as_array()
        .expect("daftar dapur")
        .iter()
        .find(|order| order["code"] == kode)
        .expect("pesanan di dapur");

    assert_eq!(order["status"], "dibayar");
    assert_eq!(order["items"][0]["catatan"], "Es sedikit");
    assert_eq!(order["items"][0]["modifiers"][0]["namaOpsi"], "Less Sweet");
    assert_eq!(order["items"][0]["modifiers"][1]["namaOpsi"], "Extra Shot");

    Ok(())
}

#[laravel::test(app = create_without_sumopod)]
async fn customer_can_order_a_simple_menu_from_the_public_page(app: Application) -> laravel::Result<()> {
    let (_, token) = seed_meja("Meja Menu Sederhana").await?;
    let menu_id = seed_menu("Air Mineral", 5_000).await?;

    app.get(format!("/m/{token}")).await.assert_ok();

    let created = app
        .post("/api/pesanan")
        .json(json!({
            "tokenMeja": token,
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
            "namaPelanggan": "Azar",
        }))
        .await;

    created.assert_created().assert_json_path("total", 5_000);

    let kode = created.json()["kode"].as_str().expect("kode pesanan").to_owned();
    let order_id = pesanan_id(&kode).await?;
    let item = db::query!("SELECT harga, jumlah FROM item_pesanan WHERE pesanan_id = {order_id}")
        .select_one()
        .await?
        .expect("item pesanan tersimpan");
    let order = db::query!("SELECT nama_pelanggan FROM pesanan WHERE id = {order_id}")
        .select_one()
        .await?
        .expect("pesanan tersimpan");

    assert_eq!(item.try_get::<i64>("harga")?, 5_000);
    assert_eq!(item.try_get::<i64>("jumlah")?, 1);
    assert_eq!(
        order.try_get::<Option<String>>("nama_pelanggan")?,
        Some("Azar".to_owned())
    );

    Ok(())
}

#[laravel::test(app = create_without_sumopod)]
async fn customer_can_choose_cash_at_cashier(app: Application) -> laravel::Result<()> {
    let (_, token) = seed_meja("Meja Tunai").await?;
    let menu_id = seed_menu("Air Mineral Tunai", 5_000).await?;

    let created = app
        .post("/api/pesanan")
        .json(json!({
            "tokenMeja": token,
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
            "namaPelanggan": "Azar",
            "metode": "tunai",
        }))
        .await;

    created.assert_created().assert_json_path("total", 5_000);

    let kode = created.json()["kode"].as_str().expect("kode pesanan").to_owned();
    let order_id = pesanan_id(&kode).await?;
    let order = db::query!("SELECT status, nama_pelanggan FROM pesanan WHERE id = {order_id}")
        .select_one()
        .await?
        .expect("pesanan tersimpan");

    assert_eq!(order.try_get::<String>("status")?, "menunggu_pembayaran");
    assert_eq!(
        order.try_get::<Option<String>>("nama_pelanggan")?,
        Some("Azar".to_owned())
    );

    let payment = db::query!("SELECT status_sumopod, kasir_id FROM pembayaran WHERE pesanan_id = {order_id}")
        .select_one()
        .await?
        .expect("pembayaran tersimpan");

    assert_eq!(payment.try_get::<String>("status_sumopod")?, "tunai");
    assert_eq!(payment.try_get::<Option<i64>>("kasir_id")?, None);

    Ok(())
}

#[laravel::test]
async fn open_bill_uses_modifiers_and_store_fees(app: Application) -> laravel::Result<()> {
    let login = login_as_admin(&app).await?;
    let (meja_id, _) = seed_meja("Meja Bill Modifier").await?;
    let menu_id = seed_menu("Kopi Bill Modifier", 18_000).await?;
    let gula_id = seed_group(menu_id, "Level Gula", true, 1).await?;
    let normal = seed_option(gula_id, "Normal", 0).await?;
    let tambahan_id = seed_group(menu_id, "Tambahan", false, 2).await?;
    let oatmilk = seed_option(tambahan_id, "Oatmilk", 7_000).await?;

    app.patch("/api/admin/pengaturan")
        .with_cookies_from(&login)
        .json(json!({
            "namaToko": "Toko Uji",
            "jamBuka": "09.00 - 21.00",
            "pajakPersen": 10,
            "servicePersen": 5,
            "modePajak": "ditambah",
        }))
        .await
        .assert_ok()
        .assert_json_path("pajakPersen", 10)
        .assert_json_path("servicePersen", 5);

    let created = app
        .post("/api/kasir/bill")
        .with_cookies_from(&login)
        .json(json!({
            "mejaId": meja_id,
            "items": [{
                "menuId": menu_id,
                "jumlah": 1,
                "opsiModifierIds": [normal, oatmilk],
                "catatan": "Tanpa es",
            }],
        }))
        .await;

    created
        .assert_created()
        .assert_json_path("total", 28_750)
        .assert_json_path("orders.0.items.0.modifiers.1.namaOpsi", "Oatmilk")
        .assert_json_path("orders.0.items.0.catatan", "Tanpa es");

    let body = created.json();
    let bill_code = body["code"].as_str().expect("kode bill").to_owned();
    let order = db::query!(
        "SELECT subtotal, pajak, service, total FROM pesanan
         WHERE bill_id = (SELECT id FROM bill WHERE kode = {bill_code})"
    )
    .select_one()
    .await?
    .expect("pesanan bill");

    assert_eq!(order.try_get::<i64>("subtotal")?, 25_000);
    assert_eq!(order.try_get::<i64>("pajak")?, 2_500);
    assert_eq!(order.try_get::<i64>("service")?, 1_250);
    assert_eq!(order.try_get::<i64>("total")?, 28_750);

    let snapshot = db::query!(
        "SELECT nama_grup, nama_opsi, harga_tambahan
         FROM item_pesanan_modifier
         WHERE item_pesanan_id = (
             SELECT ip.id FROM item_pesanan ip
             JOIN pesanan p ON p.id = ip.pesanan_id
             WHERE p.bill_id = (SELECT id FROM bill WHERE kode = {bill_code})
         )
         ORDER BY id"
    )
    .select()
    .await?;

    assert_eq!(snapshot.len(), 2);

    Ok(())
}

#[laravel::test]
async fn admin_can_manage_modifiers_and_upload_menu_photo(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("public")?;
    let login = login_as_admin(&app).await?;

    let created = app
        .post("/api/admin/menu")
        .with_cookies_from(&login)
        .json(json!({
            "nama": "Menu Foto Modifier",
            "kategori": "Minuman",
            "harga": 20_000,
            "deskripsi": "Menu untuk uji foto dan modifier.",
            "tersedia": true,
        }))
        .await;

    created.assert_created();

    let menu_id = created.json()["id"].as_i64().expect("menu id");
    let group = app
        .post(format!("/api/admin/menu/{menu_id}/modifier"))
        .with_cookies_from(&login)
        .json(json!({ "nama": "Level Gula", "wajib": true, "maksPilih": 1 }))
        .await;

    group
        .assert_created()
        .assert_json_path("menuId", menu_id)
        .assert_json_path("wajib", true);

    let group_id = group.json()["id"].as_i64().expect("grup id");
    let option = app
        .post(format!("/api/admin/modifier/{group_id}/opsi"))
        .with_cookies_from(&login)
        .json(json!({ "nama": "Less Sweet", "hargaTambahan": 0 }))
        .await;

    option
        .assert_created()
        .assert_json_path("grupId", group_id)
        .assert_json_path("nama", "Less Sweet");

    let option_id = option.json()["id"].as_i64().expect("opsi id");

    app.patch(format!("/api/admin/opsi/{option_id}"))
        .with_cookies_from(&login)
        .json(json!({ "nama": "Normal", "hargaTambahan": 2_000 }))
        .await
        .assert_ok()
        .assert_json_path("nama", "Normal")
        .assert_json_path("hargaTambahan", 2_000);

    app.patch(format!("/api/admin/modifier/{group_id}"))
        .with_cookies_from(&login)
        .json(json!({ "nama": "Level Manis", "wajib": false, "maksPilih": 2 }))
        .await
        .assert_ok()
        .assert_json_path("nama", "Level Manis")
        .assert_json_path("maksPilih", 2);

    let upload = app
        .post(format!("/api/admin/menu/{menu_id}/foto"))
        .with_cookies_from(&login)
        .attach("foto", Attachment::fake_image("menu.png", 640, 480))
        .await;

    upload.assert_ok();

    let upload_body = upload.json();
    let foto = upload_body["foto"].as_str().expect("path foto").to_owned();
    assert!(foto.starts_with("menu/"));
    assert!(upload_body["fotoUrl"].is_string());
    disk.assert_exists(&foto).await;

    app.delete(format!("/api/admin/opsi/{option_id}"))
        .with_cookies_from(&login)
        .await
        .assert_no_content();

    app.delete(format!("/api/admin/modifier/{group_id}"))
        .with_cookies_from(&login)
        .await
        .assert_no_content();

    Ok(())
}

#[laravel::test(app = create_without_sumopod)]
async fn same_menu_can_be_ordered_with_different_modifiers(app: Application) -> laravel::Result<()> {
    let (_, token) = seed_meja("Meja Varian Modifier").await?;
    let menu_id = seed_menu("Kopi Varian", 18_000).await?;
    let gula_id = seed_group(menu_id, "Level Gula", true, 1).await?;
    let less_sweet = seed_option(gula_id, "Less Sweet", 0).await?;
    let normal = seed_option(gula_id, "Normal", 0).await?;

    let created = app
        .post("/api/pesanan")
        .json(json!({
            "tokenMeja": token,
            "items": [
                {
                    "menuId": menu_id,
                    "jumlah": 1,
                    "opsiModifierIds": [less_sweet],
                    "catatan": "Tanpa es",
                },
                {
                    "menuId": menu_id,
                    "jumlah": 2,
                    "opsiModifierIds": [normal],
                    "catatan": null,
                },
            ],
        }))
        .await;

    created.assert_created().assert_json_path("total", 54_000);

    let kode = created.json()["kode"].as_str().expect("kode pesanan").to_owned();
    let order_id = pesanan_id(&kode).await?;
    let count: i64 = db::query!("SELECT COUNT(*) AS total FROM item_pesanan WHERE pesanan_id = {order_id}")
        .select_one()
        .await?
        .expect("hitungan item")
        .try_get("total")?;

    assert_eq!(count, 2);

    Ok(())
}

fn create_with_https_app_url() -> Application {
    app::testing::configure()
        .with_envs([("APP_URL", "https://qr.example.test")])
        .create()
}

#[laravel::test(app = create_with_https_app_url)]
async fn menu_photo_url_uses_the_configured_app_url(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("public")?;
    let login = login_as_admin(&app).await?;

    let created = app
        .post("/api/admin/menu")
        .with_cookies_from(&login)
        .json(json!({
            "nama": "Menu Foto HTTPS",
            "kategori": "Minuman",
            "harga": 20_000,
            "tersedia": true,
        }))
        .await;

    created.assert_created();

    let menu_id = created.json()["id"].as_i64().expect("menu id");
    let upload = app
        .post(format!("/api/admin/menu/{menu_id}/foto"))
        .with_cookies_from(&login)
        .attach("foto", Attachment::fake_image("menu-https.png", 640, 480))
        .await;

    upload.assert_ok();

    let body = upload.json();
    let foto = body["foto"].as_str().expect("path foto");
    let foto_url = body["fotoUrl"].as_str().expect("foto url");

    assert!(foto.starts_with("menu/"));
    assert!(foto_url.starts_with("https://qr.example.test/storage/"));
    disk.assert_exists(foto).await;

    Ok(())
}
