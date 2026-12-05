use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("pembayaran", |table| {
            table.integer("kasir_id").nullable().references("pengguna").null_on_delete();
            table.index(["kasir_id", "status_sumopod"]);
        })
        .await
}
