use laravel::db::{AnyTransaction, Driver, col};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("shift", |table| {
            table.increments("id");
            table.integer("kasir_id").references("pengguna");
            table.integer("mulai_pada");
            table.integer("selesai_pada").nullable();
            table.integer("uang_awal").default(0);
            table.integer("total_tunai_sistem").default(0);
            table.integer("uang_diserahkan").default(0);
            table.integer("selisih").default(0);
            table.integer("penerima_id").nullable().references("pengguna").null_on_delete();
            table.text("catatan").nullable();
            table.text("status").default("aktif");
            table.check("shift_status_check", col("status").is_in(["aktif", "selesai"]));
            table.index(["kasir_id", "status"]);
            table.index(["mulai_pada"]);
        })
        .await?;

    if matches!(tx.driver(), Driver::Sqlite | Driver::Postgres) {
        tx.query(
            "CREATE UNIQUE INDEX shift_kasir_aktif_unique
             ON shift (kasir_id)
             WHERE status = 'aktif'",
        )
        .statement()
        .await?;
    }

    Ok(())
}
