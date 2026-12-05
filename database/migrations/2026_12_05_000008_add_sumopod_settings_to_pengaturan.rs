use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("pengaturan", |table| {
            table.text("sumopod_mode").default("sandbox");
            table.text("sumopod_base_url").nullable();
            table.text("sumopod_api_key").nullable();
            table.text("sumopod_webhook_secret").nullable();
            table.text("sumopod_webhook_token").nullable();
        })
        .await
}
