use app::models::Staf;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guests_are_redirected_to_the_login_page(app: Application) {
    app.get("/dapur").await.assert_redirect_to("/masuk");
    app.get("/admin/menu").await.assert_redirect_to("/masuk");
    app.get("/admin/meja").await.assert_redirect_to("/masuk");
}

#[laravel::test]
async fn staf_can_log_in_with_email_and_password(app: Application) -> laravel::Result<()> {
    let staf = Staf::factory().create().await?;

    let response = app
        .post("/api/masuk")
        .from("/masuk")
        .form([("email", staf.email.as_str()), ("password", "password")])
        .await;

    response.assert_redirect_to("/dapur").assert_authenticated_as(&staf);

    app.get("/dapur").with_cookies_from(&response).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn a_wrong_password_keeps_the_guest_out(app: Application) -> laravel::Result<()> {
    let staf = Staf::factory().create().await?;

    app.post("/api/masuk")
        .from("/masuk")
        .form([("email", staf.email.as_str()), ("password", "salah-sekali")])
        .await
        .assert_redirect_to("/masuk")
        .assert_guest()
        .assert_invalid_messages(&[("email", "tidak cocok")]);

    Ok(())
}

#[laravel::test]
async fn login_is_limited_to_five_failed_attempts_per_ip(app: Application) -> laravel::Result<()> {
    let staf = Staf::factory().create().await?;

    for _ in 0..5 {
        app.post("/api/masuk")
            .with_ip([203, 0, 113, 7])
            .from("/masuk")
            .form([("email", staf.email.as_str()), ("password", "salah-sekali")])
            .await
            .assert_redirect_to("/masuk");
    }

    app.post("/api/masuk")
        .with_ip([203, 0, 113, 7])
        .from("/masuk")
        .form([("email", staf.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/masuk")
        .assert_guest()
        .assert_invalid_messages(&[("email", "Terlalu banyak percobaan")]);

    app.travel(16.minutes());

    app.post("/api/masuk")
        .with_ip([203, 0, 113, 7])
        .from("/masuk")
        .form([("email", staf.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/dapur")
        .assert_authenticated();

    Ok(())
}

#[laravel::test]
async fn staf_can_log_out(app: Application) -> laravel::Result<()> {
    let staf = Staf::factory().create().await?;

    let login = app
        .post("/api/masuk")
        .from("/masuk")
        .form([("email", staf.email.as_str()), ("password", "password")])
        .await;

    login.assert_authenticated_as(&staf);

    let logout = app.post("/api/keluar").with_cookies_from(&login).await;

    logout.assert_redirect_to("/masuk").assert_guest();

    app.get("/dapur")
        .with_cookies_from(&logout)
        .await
        .assert_redirect_to("/masuk");

    Ok(())
}
