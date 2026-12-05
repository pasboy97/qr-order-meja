use laravel::http::middleware::Throttle;
use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::{pesanan, sumopod};

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    route
        .post("/pesanan", pesanan::store)
        .middleware(Throttle::per_minute(10).bucket("pesanan"));
    route.get("/pesanan/{kode}/stream", pesanan::stream);
    route.post("/sumopod/notifikasi", sumopod::notifikasi);

    route.fallback(async || laravel::abort(404));
}
