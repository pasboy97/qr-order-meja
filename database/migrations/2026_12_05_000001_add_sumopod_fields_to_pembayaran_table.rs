use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("pembayaran", |table| {
            table.text("payment_id").nullable().unique();
            table.text("payment_link_url").nullable();
            table.integer("amount_gross").nullable();
            table.integer("fee").nullable();
            table.integer("net_amount").nullable();
            table.text("expires_at").nullable();
        })
        .await
}
