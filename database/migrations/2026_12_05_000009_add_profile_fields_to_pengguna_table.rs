use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("pengguna", |table| {
            table.text("nama").default("");
            table.boolean("aktif").default(true);
        })
        .await?;

    tx.query("UPDATE pengguna SET nama = email WHERE nama = ''")
        .statement()
        .await?;

    Ok(())
}
