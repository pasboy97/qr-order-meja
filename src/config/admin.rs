use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Admin {
    #[env("ADMIN_EMAIL")]
    pub email: Option<String>,
    #[env("ADMIN_PASSWORD")]
    pub password: Option<String>,
}

#[derive(Debug, Clone, Section)]
pub struct Kasir {
    #[env("KASIR_EMAIL")]
    pub email: Option<String>,
    #[env("KASIR_PASSWORD")]
    pub password: Option<String>,
}

#[derive(Debug, Clone, Section)]
pub struct Pramusaji {
    #[env("PRAMUSAJI_EMAIL")]
    pub email: Option<String>,
    #[env("PRAMUSAJI_PASSWORD")]
    pub password: Option<String>,
}
