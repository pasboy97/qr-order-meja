use laravel::db::{self, AnyTransaction};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("item_pesanan", |table| {
            table.text("catatan").nullable();
        })
        .await?;

    tx.schema()
        .create("item_pesanan_modifier", |table| {
            table.increments("id");
            table.integer("item_pesanan_id").references("item_pesanan");
            table.integer("grup_id");
            table.integer("opsi_id");
            table.text("nama_grup");
            table.text("nama_opsi");
            table.integer("harga_tambahan").default(0);
            table.index(["item_pesanan_id"]);
        })
        .await?;

    tx.schema()
        .alter("pesanan", |table| {
            table.integer("subtotal").default(0);
            table.integer("pajak").default(0);
            table.integer("service").default(0);
            table.integer("pajak_persen").default(0);
            table.integer("service_persen").default(0);
            table.text("mode_pajak").default("ditambah");
            table.text("pelanggan_hp").nullable();
            table.text("pelanggan_email").nullable();
        })
        .await?;

    db::query!(
        tx,
        "UPDATE pesanan SET subtotal = total WHERE subtotal = 0"
    )
    .update()
    .await?;

    Ok(())
}
