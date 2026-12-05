use app::models::{Meja, Menu, Staf};
use laravel::db::{self, values};
use laravel::testing::prelude::*;

async fn login_as_staf(app: &Application) -> laravel::Result<laravel::testing::TestResponse> {
    let staf = Staf::factory().create().await?;

    Ok(app
        .post("/api/masuk")
        .from("/masuk")
        .form([("email", staf.email.as_str()), ("password", "password")])
        .await)
}

#[laravel::test]
async fn menu_crud_and_ordered_menus_are_hidden(app: Application) -> laravel::Result<()> {
    let login = login_as_staf(&app).await?;

    app.post("/api/admin/menu")
        .with_cookies_from(&login)
        .json(json!({
            "nama": "Menu Salah",
            "kategori": "Makanan",
            "harga": 0,
        }))
        .await
        .assert_status(422);

    let created = app
        .post("/api/admin/menu")
        .with_cookies_from(&login)
        .json(json!({
            "nama": "Nasi Uduk",
            "deskripsi": "Nasi uduk dengan ayam goreng.",
            "kategori": "Makanan",
            "harga": 25000,
            "gambar_url": null,
            "tersedia": true,
        }))
        .await;

    created.assert_created().assert_json(json!({
        "nama": "Nasi Uduk",
        "kategori": "Makanan",
        "harga": 25000,
        "tersedia": true,
        "gambarUrl": null,
    }));

    let menu_id = created.json()["id"].as_i64().expect("menu id");

    app.patch(format!("/api/admin/menu/{menu_id}"))
        .with_cookies_from(&login)
        .json(json!({ "harga": 27000, "tersedia": false }))
        .await
        .assert_ok()
        .assert_json(json!({ "harga": 27000, "tersedia": false }));

    app.get("/api/admin/menu")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_count(1);

    app.get("/admin/menu").with_cookies_from(&login).await.assert_ok();

    let now = laravel::now().timestamp().as_second();
    let meja_id = db::table("meja")
        .insert_get_id(
            values! { nama: "Meja Uji", token: "uji12345", aktif: true, dibuat_pada: now },
            "id",
        )
        .await?;
    let pesanan_id = db::table("pesanan")
        .insert_get_id(
            values! {
                kode: "QRM-260101-TEST",
                meja_id: meja_id,
                status: "menunggu_pembayaran",
                total: 27000,
                dibuat_pada: now,
            },
            "id",
        )
        .await?;

    db::table("item_pesanan")
        .insert(values! {
            pesanan_id: pesanan_id,
            menu_id: menu_id,
            nama_menu: "Nasi Uduk",
            harga: 27000,
            jumlah: 1,
        })
        .await?;

    app.delete(format!("/api/admin/menu/{menu_id}"))
        .with_cookies_from(&login)
        .await
        .assert_no_content();

    let stored = Menu::find(menu_id).await?.expect("menu tetap tersimpan");

    assert!(stored.disembunyikan);
    assert!(!stored.tersedia);

    app.get("/api/admin/menu")
        .with_cookies_from(&login)
        .await
        .assert_ok()
        .assert_json_count(0);

    Ok(())
}

#[laravel::test]
async fn meja_crud_generates_qr_and_only_unused_tables_can_be_deleted(app: Application) -> laravel::Result<()> {
    let login = login_as_staf(&app).await?;

    let created = app
        .post("/api/admin/meja")
        .with_cookies_from(&login)
        .json(json!({ "nama": "Meja Uji" }))
        .await;

    created.assert_created().assert_json(json!({
        "nama": "Meja Uji",
        "aktif": true,
    }));

    let body = created.json();
    let meja_id = body["id"].as_i64().expect("meja id");
    let token = body["token"].as_str().expect("token").to_owned();
    let qr_svg = body["qrSvg"].as_str().expect("qr svg");

    assert_eq!(token.len(), 8);
    assert!(
        token
            .chars()
            .all(|character| character.is_ascii_lowercase() || character.is_ascii_digit())
    );
    assert!(qr_svg.contains("<svg"));

    let stored = Meja::find(meja_id).await?.expect("meja tersimpan");
    assert!(stored.menu_url().ends_with(&format!("/m/{token}")));

    app.get("/admin/meja").with_cookies_from(&login).await.assert_ok();
    app.get(format!("/admin/meja/{meja_id}/qr"))
        .with_cookies_from(&login)
        .await
        .assert_ok();

    app.post("/api/admin/meja")
        .with_cookies_from(&login)
        .json(json!({ "nama": "Meja Uji" }))
        .await
        .assert_status(422);

    app.post("/api/admin/meja")
        .with_cookies_from(&login)
        .json(json!({ "nama": "Meja Lain" }))
        .await
        .assert_created();

    app.patch(format!("/api/admin/meja/{meja_id}"))
        .with_cookies_from(&login)
        .json(json!({ "nama": "Meja Lain" }))
        .await
        .assert_status(422);

    app.patch(format!("/api/admin/meja/{meja_id}"))
        .with_cookies_from(&login)
        .json(json!({ "nama": "Meja Baru" }))
        .await
        .assert_ok()
        .assert_json(json!({ "nama": "Meja Baru" }));

    app.patch(format!("/api/admin/meja/{meja_id}"))
        .with_cookies_from(&login)
        .json(json!({ "aktif": false }))
        .await
        .assert_ok()
        .assert_json(json!({ "aktif": false, "token": token }));

    let now = laravel::now().timestamp().as_second();
    db::table("pesanan")
        .insert(values! {
            kode: "QRM-260101-MEJA",
            meja_id: meja_id,
            status: "menunggu_pembayaran",
            total: 10000,
            dibuat_pada: now,
        })
        .await?;

    app.delete(format!("/api/admin/meja/{meja_id}"))
        .with_cookies_from(&login)
        .await
        .assert_status(409)
        .assert_json(json!({
            "message": "Meja sudah dipakai pesanan. Nonaktifkan meja ini."
        }));

    assert!(Meja::find(meja_id).await?.is_some());

    let unused = app
        .post("/api/admin/meja")
        .with_cookies_from(&login)
        .json(json!({ "nama": "Meja Tanpa Pesanan" }))
        .await;
    let unused_id = unused.json()["id"].as_i64().expect("meja id");

    app.delete(format!("/api/admin/meja/{unused_id}"))
        .with_cookies_from(&login)
        .await
        .assert_no_content();

    Ok(())
}
