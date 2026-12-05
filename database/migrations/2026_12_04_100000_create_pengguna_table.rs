use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("pengguna", |table| {
            table.increments("id");
            table.text("email").unique();
            table.text("password_hash");
            table.integer("dibuat_pada");
        })
        .await
}
