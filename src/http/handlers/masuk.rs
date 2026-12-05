use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::head::{self, Head};
use laravel::inertia::{self, Inertia, Page, props};
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::validation::{ValidRequest, invalid};

use crate::http::handlers::dapur;
use crate::models::Staf;

#[laravel::auth::page(login)]
pub async fn show() -> Page {
    head::merge(
        Head::new()
            .title("Masuk Staf")
            .description("Masuk ke area staf untuk membuka layar dapur dan mengelola menu serta meja."),
    );

    inertia::render("Masuk", props! {})
}

#[laravel::input]
#[validate(anyone)]
pub struct LoginRequest {
    #[transform(lowercase)]
    #[validate(
        required.message("Masukkan email akun staf Anda."),
        email.message("Format email belum benar. Contoh: nama@restoranku.test.")
    )]
    email: String,
    #[validate(required.message("Masukkan kata sandi akun staf Anda."))]
    password: Password,
}

pub async fn store(auth: Auth<Staf>, login: ValidRequest<LoginRequest>) -> laravel::Result<Redirect> {
    let limit = Limit::per(5, 15.minutes());
    let key = format!("masuk:{}", login.request().ip());

    if rate_limit::check(&key, limit).await?.is_err() {
        invalid!(email => "Terlalu banyak percobaan masuk. Tunggu 15 menit lalu coba lagi.");
    }

    let Some(staf) = auth.validate(&login.email, &login.password).await? else {
        rate_limit::hit(&key, limit).await?;

        invalid!(email => "Email atau kata sandi tidak cocok. Periksa kembali lalu coba lagi.");
    };

    if !staf.aktif {
        invalid!(email => "Akun ini dinonaktifkan. Hubungi admin untuk mengaktifkan kembali.");
    }

    rate_limit::clear(&key).await?;
    auth.login(&staf).await?;

    Ok(Redirect::intended(dapur::index, ()))
}

pub async fn destroy(auth: Auth<Staf>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;
    inertia.clear_history();

    Ok(Redirect::to("/masuk"))
}
