use laravel::db::{AnyTransaction, col};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("bill", |table| {
            table.increments("id");
            table.text("kode").unique();
            table.integer("meja_id").references("meja");
            table.text("status").default("open");
            table.integer("dibuat_pada");
            table.integer("ditutup_pada").nullable();
            table.check("bill_status_check", col("status").is_in(["open", "closed"]));
            table.index(["meja_id", "status"]);
        })
        .await?;

    tx.schema()
        .alter("pesanan", |table| {
            table.integer("bill_id").nullable().references("bill");
            table.drop_check("pesanan_status_check");
            table.check(
                "pesanan_status_check",
                col("status").is_in([
                    "menunggu_pembayaran",
                    "open_bill",
                    "dibayar",
                    "diproses",
                    "siap",
                    "diantar",
                    "kedaluwarsa",
                ]),
            );
        })
        .await?;

    tx.schema()
        .alter("pembayaran", |table| {
            table.integer("bill_id").nullable().references("bill");
        })
        .await
}
