use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Admin {
    #[env("ADMIN_EMAIL")]
    pub email: Option<String>,
    #[env("ADMIN_PASSWORD")]
    pub password: Option<String>,
}
