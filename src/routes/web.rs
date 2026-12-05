use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::PreventRequestForgery;
use laravel::prelude::*;

use crate::http::handlers::{
    admin, antar, dapur, kasir, kasir_bill, kasir_direct, kasir_shift, masuk, menu, pesanan, welcome,
};
use crate::http::middleware::{RequiredRole, require_role};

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

        route.middleware(require_role(RequiredRole::Admin)).group(|route| {
            route.get("/dapur", dapur::index);
            route.get("/api/dapur/stream", dapur::stream);
            route.get("/api/dapur/pesanan", dapur::orders);
            route.patch("/api/dapur/pesanan/{pesanan}/status", dapur::update_status);
            route.post("/api/dapur/pesanan/{pesanan}/cetak", dapur::claim_print);

            route.prefix("/admin").group(|route| {
                route.get("/menu", admin::menu::page);
                route.get("/meja", admin::meja::page);
                route.get("/meja/{meja}/qr", admin::meja::qr);
                route.get("/pengaturan", admin::pengaturan::page);
                route.get("/pengguna", admin::pengguna::page);
                route.get("/shift", admin::shift::page);
            });

            route.prefix("/api/admin").group(|route| {
                route.get("/menu", admin::menu::index);
                route.post("/menu", admin::menu::store);
                route.patch("/menu/{menu}", admin::menu::update);
                route.delete("/menu/{menu}", admin::menu::destroy);
                route.post("/menu/{menu}/foto", admin::menu::upload_photo);

                route.get("/menu/{menu}/modifier", admin::menu_modifiers::groups);
                route.post("/menu/{menu}/modifier", admin::menu_modifiers::store);
                route.patch("/modifier/{grup_modifier}", admin::menu_modifiers::update);
                route.delete("/modifier/{grup_modifier}", admin::menu_modifiers::destroy);
                route.post("/modifier/{grup_modifier}/opsi", admin::menu_modifiers::store_option);
                route.patch("/opsi/{opsi_modifier}", admin::menu_modifiers::update_option);
                route.delete("/opsi/{opsi_modifier}", admin::menu_modifiers::destroy_option);

                route.get("/meja", admin::meja::index);
                route.post("/meja", admin::meja::store);
                route.patch("/meja/{meja}", admin::meja::update);
                route.delete("/meja/{meja}", admin::meja::destroy);

                route.get("/pengaturan", admin::pengaturan::index);
                route.patch("/pengaturan", admin::pengaturan::update);

                route.get("/pengguna", admin::pengguna::index);
                route.post("/pengguna", admin::pengguna::store);
                route.patch("/pengguna/{staf}", admin::pengguna::update);
                route.delete("/pengguna/{staf}", admin::pengguna::destroy);
                route.post("/pengguna/{staf}/password", admin::pengguna::reset_password);
            });
        });

        route.middleware(require_role(RequiredRole::Kasir)).group(|route| {
            route.get("/kasir", kasir::page);
            route.get("/api/kasir/pesanan", kasir::orders);
            route.post("/api/kasir/pesanan/{pesanan}/tunai", kasir::cash);
            route.post("/api/kasir/pesanan-langsung", kasir_direct::store);
            route.get("/api/kasir/shift", kasir_shift::status);
            route.post("/api/kasir/shift", kasir_shift::store);
            route.post("/api/kasir/shift/tutup", kasir_shift::close);
            route.get("/api/kasir/meja", kasir_bill::tables);
            route.get("/api/kasir/menu", kasir_bill::menu);
            route.get("/api/kasir/bill", kasir_bill::index);
            route.post("/api/kasir/bill", kasir_bill::store);
            route.post("/api/kasir/bill/{meja}/tambah", kasir_bill::add);
            route.post("/api/kasir/bill/{meja}/tutup", kasir_bill::close);
        });

        route.middleware(require_role(RequiredRole::Pramusaji)).group(|route| {
            route.get("/antar", antar::page);
            route.get("/api/antar/pesanan", antar::orders);
            route.get("/api/antar/stream", antar::stream);
            route.post("/api/antar/pesanan/{pesanan}/diantar", antar::deliver);
        });
    });

    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}
