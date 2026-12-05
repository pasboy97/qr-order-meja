use laravel::http::{HeaderValue, Next, Request, Response, header, middleware};

#[middleware]
pub async fn force_json_for_api(mut request: Request, next: Next) -> laravel::Result<Response> {
    let path = request.path();

    if path.starts_with("/api/") && path != "/api/masuk" && path != "/api/keluar" {
        request
            .headers_mut()
            .insert(header::ACCEPT, HeaderValue::from_static("application/json"));
    }

    Ok(next.run(request).await)
}
