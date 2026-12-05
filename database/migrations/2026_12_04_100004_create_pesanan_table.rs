use laravel::db::{AnyTransaction, col};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("pesanan", |table| {
            table.increments("id");
            table.text("kode").unique();
            table.integer("meja_id").references("meja");
            table.text("status").default("menunggu_pembayaran");
            table.integer("total");
            table.integer("dibuat_pada");
            table.integer("dibayar_pada").nullable();
            table.integer("dicetak_pada").nullable();
            table.check(
                "pesanan_status_check",
                col("status").is_in([
                    "menunggu_pembayaran",
                    "dibayar",
                    "diproses",
                    "siap",
                    "kedaluwarsa",
                ]),
            );
        })
        .await
}
