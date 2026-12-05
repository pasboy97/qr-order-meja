use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("pembayaran", |table| {
            table.text("payment_code").nullable();
        })
        .await
}
