use laravel::http::middleware::Throttle;
use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::{admin, pesanan, sumopod};

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    route.get("/admin/menu", admin::menu::index);
    route.post("/admin/menu", admin::menu::store);
    route.patch("/admin/menu/{menu}", admin::menu::update);
    route.delete("/admin/menu/{menu}", admin::menu::destroy);

    route.get("/admin/meja", admin::meja::index);
    route.post("/admin/meja", admin::meja::store);
    route.patch("/admin/meja/{meja}", admin::meja::update);
    route.delete("/admin/meja/{meja}", admin::meja::destroy);

    route
        .post("/pesanan", pesanan::store)
        .middleware(Throttle::per_minute(10).bucket("pesanan"));
    route.get("/pesanan/{kode}/stream", pesanan::stream);
    route.post("/sumopod/notifikasi", sumopod::notifikasi);

    route.fallback(async || laravel::abort(404));
}
