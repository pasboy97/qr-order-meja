use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("pesanan", |table| {
            table.integer("meja_id").nullable().change();
        })
        .await?;

    tx.schema()
        .alter("pesanan", |table| {
            table.text("tipe").default("dine_in");
            table.text("nama_pelanggan").nullable();
        })
        .await?;

    Ok(())
}
