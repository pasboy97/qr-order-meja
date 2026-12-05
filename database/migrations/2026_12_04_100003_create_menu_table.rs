use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("menu", |table| {
            table.increments("id");
            table.text("nama");
            table.text("deskripsi").nullable();
            table.text("kategori");
            table.integer("harga");
            table.text("gambar_url").nullable();
            table.integer("tersedia").default(1);
            table.integer("disembunyikan").default(0);
            table.integer("dibuat_pada");
        })
        .await
}
