use laravel::db::{AnyTransaction, col};

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("pengguna", |table| {
            table.text("peran").default("admin");
            table.check(
                "pengguna_peran_check",
                col("peran").is_in(["admin", "kasir", "pramusaji"]),
            );
        })
        .await
}
