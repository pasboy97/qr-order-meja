use app::models::Staf;
use laravel::db;
use laravel::hash;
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

#[laravel::test]
async fn admin_can_manage_users_and_reset_passwords(app: Application) -> laravel::Result<()> {
    let (_, login) = login_as(&app, "admin").await?;

    let created = app
        .post("/api/admin/pengguna")
        .with_cookies_from(&login)
        .json(json!({
            "nama": "Kasir Baru",
            "email": "kasir.baru@example.com",
            "peran": "kasir",
            "aktif": true,
            "password": "rahasia123",
        }))
        .await;

    created
        .assert_created()
        .assert_json_path("nama", "Kasir Baru")
        .assert_json_path("peran", "kasir")
        .assert_json_path("aktif", true);

    let id = created.json()["id"].as_i64().expect("id pengguna");
    let staf = Staf::find(id).await?.expect("pengguna tersimpan");

    assert!(hash::check("rahasia123", &staf.password).await);

    let updated = app
        .patch(format!("/api/admin/pengguna/{id}"))
        .with_cookies_from(&login)
        .json(json!({
            "nama": "Kasir Diubah",
            "email": "kasir.diubah@example.com",
            "peran": "pramusaji",
            "aktif": false,
        }))
        .await;

    updated
        .assert_ok()
        .assert_json_path("nama", "Kasir Diubah")
        .assert_json_path("peran", "pramusaji")
        .assert_json_path("aktif", false);

    app.get("/admin/pengguna")
        .with_cookies_from(&login)
        .await
        .assert_inertia()
        .component("Admin/Pengguna")
        .has("users")
        .has("currentUserId");

    app.post(format!("/api/admin/pengguna/{id}/password"))
        .with_cookies_from(&login)
        .json(json!({
            "password": "baru12345",
            "password_confirmation": "baru12345",
        }))
        .await
        .assert_ok();

    let staf = Staf::find(id).await?.expect("pengguna tersimpan");
    assert!(hash::check("baru12345", &staf.password).await);

    app.delete(format!("/api/admin/pengguna/{id}"))
        .with_cookies_from(&login)
        .await
        .assert_no_content();

    assert!(Staf::find(id).await?.is_none());

    Ok(())
}

#[laravel::test]
async fn user_guards_reject_self_disable_last_admin_and_duplicate_email(app: Application) -> laravel::Result<()> {
    let (admin, login) = login_as(&app, "admin").await?;
    let admin_id = admin.id;

    app.patch(format!("/api/admin/pengguna/{admin_id}"))
        .with_cookies_from(&login)
        .json(json!({ "aktif": false }))
        .await
        .assert_status(422)
        .assert_json_path("message", "Tidak bisa menonaktifkan akun sendiri.");

    app.patch(format!("/api/admin/pengguna/{admin_id}"))
        .with_cookies_from(&login)
        .json(json!({ "peran": "kasir" }))
        .await
        .assert_status(422)
        .assert_json_path("message", "Minimal harus ada satu admin aktif.");

    app.delete(format!("/api/admin/pengguna/{admin_id}"))
        .with_cookies_from(&login)
        .await
        .assert_status(422)
        .assert_json_path("message", "Tidak bisa menghapus akun sendiri.");

    let created = app
        .post("/api/admin/pengguna")
        .with_cookies_from(&login)
        .json(json!({
            "nama": "Admin Kedua",
            "email": "admin.kedua@example.com",
            "peran": "admin",
            "aktif": true,
            "password": "rahasia123",
        }))
        .await;

    created.assert_created();

    let second_id = created.json()["id"].as_i64().expect("id admin kedua");

    app.delete(format!("/api/admin/pengguna/{second_id}"))
        .with_cookies_from(&login)
        .await
        .assert_no_content();

    app.post("/api/admin/pengguna")
        .with_cookies_from(&login)
        .json(json!({
            "nama": "Duplikat",
            "email": admin.email,
            "peran": "kasir",
            "aktif": true,
            "password": "rahasia123",
        }))
        .await
        .assert_status(422)
        .assert_invalid(&["email"]);

    Ok(())
}

#[laravel::test]
async fn inactive_users_cannot_log_in(app: Application) -> laravel::Result<()> {
    let (_, login) = login_as(&app, "admin").await?;

    let created = app
        .post("/api/admin/pengguna")
        .with_cookies_from(&login)
        .json(json!({
            "nama": "Kasir Nonaktif",
            "email": "kasir.nonaktif@example.com",
            "peran": "kasir",
            "aktif": false,
            "password": "rahasia123",
        }))
        .await;

    created.assert_created();

    app.post("/api/masuk")
        .from("/masuk")
        .form([("email", "kasir.nonaktif@example.com"), ("password", "rahasia123")])
        .await
        .assert_redirect_to("/masuk")
        .assert_guest()
        .assert_invalid_messages(&[("email", "dinonaktifkan")]);

    Ok(())
}

#[laravel::test]
async fn non_admin_staff_cannot_open_user_management(app: Application) -> laravel::Result<()> {
    app.get("/admin/pengguna").await.assert_redirect_to("/masuk");

    let (_, login) = login_as(&app, "kasir").await?;

    app.get("/admin/pengguna")
        .with_cookies_from(&login)
        .await
        .assert_redirect_to("/kasir");

    app.get("/api/admin/pengguna")
        .with_cookies_from(&login)
        .await
        .assert_status(403);

    Ok(())
}
