use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("meja", |table| {
            table.increments("id");
            table.text("nama").unique();
            table.text("token").unique();
            table.integer("aktif").default(1);
            table.integer("dibuat_pada");
        })
        .await
}
