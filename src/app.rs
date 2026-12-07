use laravel::foundation::ApplicationBuilder;
use laravel::head::{Head, Robots};
use laravel::{Application, inertia};

use crate::http::middleware::{HandleInertiaRequests, force_json_for_api};
use crate::models::StafUsers;
use crate::routes;

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_head(|head, _| {
            head.defaults(
                Head::new()
                    .title_template("%s | QR Order Meja")
                    .description(
                        "Pesan makanan lewat QR meja, bayar dengan QRIS, dan ikuti status pesanan sampai siap.",
                    )
                    .robots([Robots::NoIndex, Robots::NoFollow]),
            );
        })
        .with_auth(|auth, _| {
            auth.session::<StafUsers>();
        })
        .with_routing(|routing, _| {
            routing.web(routes::web::routes).api(routes::api::routes).health("/up");
        })
        .with_middleware(|middleware, _| {
            middleware.trust_hosts(["qr.azaralfitrah.web.id", "qr-roket.web.id"]);
            middleware.web(|web| {
                web.prepend(force_json_for_api);
                web.append(inertia::middleware(HandleInertiaRequests));
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
