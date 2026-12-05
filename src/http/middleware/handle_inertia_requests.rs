use laravel::inertia::{self, Props, props};
use laravel::prelude::*;

use crate::models::{Pengaturan, Staf};

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        let staf: Option<Staf> = request.user().await?;
        let peran = staf.as_ref().map(|staf| staf.peran.clone());
        let staf_email = staf.map(|staf| staf.email);
        let pengaturan = Pengaturan::current().await?;

        Ok(props! {
            name => laravel::config().app.name.clone(),
            restaurantName => pengaturan.nama_toko,
            jamBuka => pengaturan.jam_buka,
            peran => peran,
            stafEmail => staf_email,
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
