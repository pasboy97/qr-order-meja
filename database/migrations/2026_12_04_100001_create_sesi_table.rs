use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("sesi", |table| {
            table.text("id").primary();
            table.integer("pengguna_id").references("pengguna");
            table.integer("kedaluwarsa_pada");
        })
        .await
}
