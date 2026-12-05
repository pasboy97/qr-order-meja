use laravel::db::{AnyTransaction, col};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("pesanan", |table| {
            table.drop_check("pesanan_status_check");
            table.check(
                "pesanan_status_check",
                col("status").is_in([
                    "menunggu_pembayaran",
                    "dibayar",
                    "diproses",
                    "siap",
                    "diantar",
                    "kedaluwarsa",
                ]),
            );
        })
        .await
}
