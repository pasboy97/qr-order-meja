use laravel::db::{self, AnyTransaction};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("menu", |table| {
            table.text("foto").nullable();
        })
        .await?;

    tx.schema()
        .create("grup_modifier", |table| {
            table.increments("id");
            table.integer("menu_id").references("menu");
            table.text("nama");
            table.integer("wajib").default(0);
            table.integer("maks_pilih").default(1);
            table.integer("urutan").default(0);
            table.index(["menu_id"]);
        })
        .await?;

    tx.schema()
        .create("opsi_modifier", |table| {
            table.increments("id");
            table.integer("grup_id").references("grup_modifier");
            table.text("nama");
            table.integer("harga_tambahan").default(0);
            table.integer("urutan").default(0);
            table.index(["grup_id"]);
        })
        .await?;

    tx.schema()
        .create("pengaturan", |table| {
            table.increments("id");
            table.text("nama_toko");
            table.text("jam_buka");
            table.integer("pajak_persen").default(0);
            table.integer("service_persen").default(0);
            table.text("mode_pajak").default("ditambah");
        })
        .await?;

    db::query!(
        tx,
        "INSERT INTO pengaturan (nama_toko, jam_buka, pajak_persen, service_persen, mode_pajak)
         SELECT 'Restoran Ku', '10.00 - 22.00', 0, 0, 'ditambah'
         WHERE NOT EXISTS (SELECT 1 FROM pengaturan)"
    )
    .insert()
    .await?;

    Ok(())
}
