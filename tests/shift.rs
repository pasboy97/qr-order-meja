use app::models::Staf;
use laravel::db::{self, values};
use laravel::testing::prelude::*;

async fn login_as(app: &Application, peran: &str) -> laravel::Result<(Staf, laravel::testing::TestResponse)> {
    let staf = Staf::factory().create().await?;

    if peran != "admin" {
        let id = staf.id;
        db::query!("UPDATE pengguna SET peran = {peran} WHERE id = {id}")
            .update()
            .await?;
    }

    let response = app
        .post("/api/masuk")
        .from("/masuk")
        .form([("email", staf.email.as_str()), ("password", "password")])
        .await;

    Ok((staf, response))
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

async fn seed_pending_order(meja_id: i64, total: i64) -> laravel::Result<i64> {
    let now = laravel::now().timestamp().as_second();
    let kode = format!("QRM-{}-{}", laravel::now().strftime("%y%m%d"), laravel::str::random(6));

    db::query!(
        "INSERT INTO pesanan (kode, meja_id, status, total, subtotal, dibuat_pada, tipe)
         VALUES ({kode}, {meja_id}, 'menunggu_pembayaran', {total}, {total}, {now}, 'dine_in')
         RETURNING id"
    )
    .insert_returning_id()
    .await?
    .ok_or_else(|| laravel::Error::msg("ID pesanan tidak diterima dari database."))
}

#[laravel::test]
async fn cashier_shift_flow_attributes_cash_and_requires_open_shift(app: Application) -> laravel::Result<()> {
    let (kasir, login) = login_as(&app, "kasir").await?;
    let admin = Staf::factory().create().await?;
    let (meja_id, _) = seed_meja("Meja Shift").await?;
    let menu_id = seed_menu("Menu Shift", 25_000).await?;

    app.get("/api/kasir/shift")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("active", json!(null));

    app.post("/api/kasir/pesanan-langsung")
        .with_cookies_from(&login)
        .json(json!({
            "tipe": "dine_in",
            "mejaId": meja_id,
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
            "metode": "tunai",
        }))
        .await
        .assert_status(422)
        .assert_json_path("message", "Mulai shift dulu untuk menerima tunai.");

    let bill = app
        .post("/api/kasir/bill")
        .with_cookies_from(&login)
        .json(json!({
            "mejaId": meja_id,
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
        }))
        .await;

    bill.assert_created();

    app.post(format!("/api/kasir/bill/{meja_id}/tutup"))
        .with_cookies_from(&login)
        .json(json!({ "metode": "tunai" }))
        .await
        .assert_status(422)
        .assert_json_path("message", "Mulai shift dulu untuk menerima tunai.");

    let pending_id = seed_pending_order(meja_id, 15_000).await?;

    app.post(format!("/api/kasir/pesanan/{pending_id}/tunai"))
        .with_cookies_from(&login)
        .await
        .assert_status(422)
        .assert_json_path("message", "Mulai shift dulu untuk menerima tunai.");

    let started = app
        .post("/api/kasir/shift")
        .with_cookies_from(&login)
        .json(json!({ "uangAwal": 100_000 }))
        .await;

    started
        .assert_ok()
        .assert_json_path("active.uangAwal", 100_000)
        .assert_json_path("active.totalTunai", 0);

    let shift_id = started.json()["active"]["id"].as_i64().expect("id shift");

    app.post("/api/kasir/shift")
        .with_cookies_from(&login)
        .json(json!({ "uangAwal": 50_000 }))
        .await
        .assert_status(409);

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

    app.post(format!("/api/kasir/bill/{meja_id}/tutup"))
        .with_cookies_from(&login)
        .json(json!({ "metode": "tunai" }))
        .await
        .assert_ok();

    app.post(format!("/api/kasir/pesanan/{pending_id}/tunai"))
        .with_cookies_from(&login)
        .await
        .assert_ok();

    app.get("/api/kasir/shift")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_path("active.id", shift_id)
        .assert_json_path("active.totalTunai", 65_000)
        .assert_json_path("active.uangSeharusnya", 165_000);

    let kasir_id = kasir.id;
    let cash_payments = db::query!(
        "SELECT kasir_id, nominal
         FROM pembayaran
         WHERE kasir_id = {kasir_id} AND status_sumopod = 'tunai'
         ORDER BY id"
    )
    .select()
    .await?;

    assert_eq!(cash_payments.len(), 3);
    assert!(
        cash_payments
            .iter()
            .all(|row| row.try_get::<i64>("kasir_id").expect("kasir pembayaran") == kasir_id)
    );
    assert_eq!(
        cash_payments
            .iter()
            .map(|row| row.try_get::<i64>("nominal").expect("nominal pembayaran"))
            .sum::<i64>(),
        65_000
    );

    let closed = app
        .post("/api/kasir/shift/tutup")
        .with_cookies_from(&login)
        .json(json!({
            "uangDiserahkan": 170_000,
            "penerimaId": admin.id,
            "catatan": "Serah terima sore",
        }))
        .await;

    closed
        .assert_ok()
        .assert_json_path("closed.totalTunaiSistem", 65_000)
        .assert_json_path("closed.uangSeharusnya", 165_000)
        .assert_json_path("closed.selisih", 5_000)
        .assert_json_path("status.active", json!(null))
        .assert_json_path("status.previousUangDiserahkan", 170_000);

    let shift = db::query!(
        "SELECT status, total_tunai_sistem, uang_diserahkan, selisih, penerima_id, catatan
         FROM shift WHERE id = {shift_id}"
    )
    .select_one()
    .await?
    .expect("shift tersimpan");

    assert_eq!(shift.try_get::<String>("status")?, "selesai");
    assert_eq!(shift.try_get::<i64>("total_tunai_sistem")?, 65_000);
    assert_eq!(shift.try_get::<i64>("uang_diserahkan")?, 170_000);
    assert_eq!(shift.try_get::<i64>("selisih")?, 5_000);
    assert_eq!(shift.try_get::<Option<i64>>("penerima_id")?, Some(admin.id));
    assert_eq!(
        shift.try_get::<Option<String>>("catatan")?,
        Some("Serah terima sore".to_owned())
    );

    app.post("/api/kasir/pesanan-langsung")
        .with_cookies_from(&login)
        .json(json!({
            "tipe": "dine_in",
            "mejaId": meja_id,
            "items": [{ "menuId": menu_id, "jumlah": 1 }],
            "metode": "tunai",
        }))
        .await
        .assert_status(422)
        .assert_json_path("message", "Mulai shift dulu untuk menerima tunai.");

    let next = app
        .post("/api/kasir/shift")
        .with_cookies_from(&login)
        .json(json!({ "uangAwal": 170_000 }))
        .await;

    next.assert_ok().assert_json_path("active.uangAwal", 170_000);
    let next_shift_id = next.json()["active"]["id"].as_i64().expect("id shift berikutnya");

    let logout = app.post("/api/keluar").with_cookies_from(&login).await;

    logout.assert_redirect_to("/masuk");

    let relogin = app
        .post("/api/masuk")
        .from("/masuk")
        .form([("email", kasir.email.as_str()), ("password", "password")])
        .await;

    app.get("/api/kasir/shift")
        .with_cookies_from(&relogin)
        .await
        .assert_ok()
        .assert_json_path("active.id", next_shift_id);

    let (_, admin_login) = login_as(&app, "admin").await?;

    app.get("/admin/shift")
        .with_cookies_from(&admin_login)
        .await
        .assert_inertia()
        .component("Admin/Shift")
        .has_count("shifts", 2);

    Ok(())
}
