use laravel::storage;

pub async fn public_url(foto: Option<&str>, fallback: Option<&str>) -> Option<String> {
    if let Some(foto) = foto.filter(|foto| !foto.is_empty()) {
        if foto.starts_with("http://") || foto.starts_with("https://") {
            return Some(foto.to_owned());
        }

        if let Ok(disk) = storage::disk("public")
            && let Ok(url) = disk.url(foto).await
        {
            return Some(url);
        }

        return Some(format!("/storage/{foto}"));
    }

    fallback.filter(|url| !url.is_empty()).map(ToOwned::to_owned)
}
