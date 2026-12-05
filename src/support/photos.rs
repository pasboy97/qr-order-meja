pub async fn public_url(foto: Option<&str>, fallback: Option<&str>) -> Option<String> {
    if let Some(foto) = foto.filter(|foto| !foto.is_empty()) {
        if foto.starts_with("http://") || foto.starts_with("https://") {
            return Some(foto.to_owned());
        }

        let app_url = laravel::config().app.url.trim_end_matches('/').to_owned();

        return Some(format!("{app_url}/storage/{foto}"));
    }

    fallback.filter(|url| !url.is_empty()).map(ToOwned::to_owned)
}
