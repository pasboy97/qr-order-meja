use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("item_pesanan", |table| {
            table.increments("id");
            table.integer("pesanan_id").references("pesanan");
            table.integer("menu_id").references("menu");
            table.text("nama_menu");
            table.integer("harga");
            table.integer("jumlah");
        })
        .await
}
