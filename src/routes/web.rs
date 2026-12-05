use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

use crate::http::handlers::{admin, dapur, masuk, menu, pesanan, welcome};

pub fn routes(route: &mut Router) {
    route.get("/", welcome::show);
    route.get("/m/{token_meja}", menu::show);
    route.get("/pesanan/{kode}", pesanan::show);

    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/masuk", masuk::show);
        route.post("/api/masuk", masuk::store);
    });

    route.middleware(Authenticate).group(|route| {
        route.post("/api/keluar", masuk::destroy);
        route.get("/dapur", dapur::index);
        route.get("/api/dapur/stream", dapur::stream);
        route.get("/api/dapur/pesanan", dapur::orders);
        route.patch("/api/dapur/pesanan/{pesanan}/status", dapur::update_status);
        route.post("/api/dapur/pesanan/{pesanan}/cetak", dapur::claim_print);

        route.prefix("/admin").group(|route| {
            route.get("/menu", admin::menu::page);
            route.get("/meja", admin::meja::page);
            route.get("/meja/{meja}/qr", admin::meja::qr);
        });
    });

    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}
