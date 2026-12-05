use std::future::Future;
use std::sync::Arc;

use laravel::auth::{Authenticatable, UserProvider};
use laravel::container::Container;
use laravel::db;
use laravel::hash::PasswordHash;
use laravel::model::{Faker, IntoCreate, create, factory, model};

#[model(table = "pengguna")]
pub struct Staf {
    pub id: i64,
    pub nama: String,
    pub email: String,
    pub peran: String,
    #[column("password_hash")]
    #[serde(skip)]
    pub password: PasswordHash,
    #[default]
    pub aktif: bool,
    pub dibuat_pada: i64,
}

impl Authenticatable for Staf {
    type Id = i64;

    fn auth_id(&self) -> i64 {
        self.id
    }

    fn auth_password(&self) -> Option<&PasswordHash> {
        Some(&self.password)
    }

    fn remember_token(&self) -> Option<&str> {
        None
    }
}

pub struct StafUsers;

impl UserProvider for StafUsers {
    type User = Staf;

    async fn find(&self, id: &i64) -> laravel::Result<Option<Staf>> {
        let staf = Staf::find(*id).await?;

        Ok(staf.filter(|staf| staf.aktif))
    }

    async fn find_for_login(&self, email: &str) -> laravel::Result<Option<Staf>> {
        Staf::first_where(Staf::email.eq(email)).await
    }

    async fn update_password(&self, staf: &Staf, password: &PasswordHash) -> laravel::Result<()> {
        let id = staf.id;

        db::query!("UPDATE pengguna SET password_hash = {password} WHERE id = {id}")
            .update()
            .await?;

        Ok(())
    }

    async fn update_remember_token(&self, _staf: &Staf, _token: &str) -> laravel::Result<()> {
        // Login staf tidak memakai cookie "remember me", jadi tidak ada token yang perlu disimpan.
        Ok(())
    }

    fn __resolve(_: Container) -> impl Future<Output = laravel::Result<Arc<Self>>> + Send {
        std::future::ready(Ok(Arc::new(Self)))
    }
}

#[factory(Staf)]
pub struct StafFactory;

impl StafFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Staf> {
        create!(Staf {
            nama: fake.unique().name(),
            email: fake.unique().email(),
            peran: "admin",
            password: "password",
            aktif: true,
            dibuat_pada: laravel::now().timestamp().as_second(),
        })
    }
}
