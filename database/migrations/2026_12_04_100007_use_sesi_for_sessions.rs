use laravel::db::AnyTransaction;

pub async fn migrate(tx: &mut AnyTransaction<'_>) -> laravel::Result<()> {
    // Skema `sesi` awal belum menyimpan payload sesi, jadi pakai bentuk tabel driver database.
    tx.schema().drop_if_exists("sesi").await?;
    tx.schema().rename("sessions", "sesi").await
}
