use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("pembayaran", |table| {
            table.increments("id");
            table.integer("pesanan_id").unique().references("pesanan");
            table.text("sumopod_order_id").unique();
            table.text("transaksi_id").nullable();
            table.text("qr_url");
            table.integer("nominal");
            table.text("status_sumopod").default("pending");
            table.integer("kedaluwarsa_pada");
        })
        .await
}
