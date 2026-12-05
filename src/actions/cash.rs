use laravel::db;
use laravel::db::AnyTransaction;

pub async fn record_cash_payment(
    tx: &mut AnyTransaction<'_>,
    pesanan_id: i64,
    bill_id: Option<i64>,
    kode: &str,
    total: i64,
    now: i64,
    kasir_id: i64,
) -> laravel::Result<()> {
    let cash_id = format!("TUNAI-{kode}");
    let cash_id_ref = cash_id.as_str();
    let status = "tunai";
    let empty_qr = "";

    let updated = db::query!(
        tx,
        "UPDATE pembayaran
         SET bill_id = COALESCE({bill_id}, bill_id),
             kasir_id = {kasir_id},
             sumopod_order_id = {cash_id_ref},
             payment_id = NULL,
             payment_link_url = NULL,
             qr_url = {empty_qr},
             amount_gross = {total},
             fee = 0,
             net_amount = {total},
             nominal = {total},
             status_sumopod = {status},
             expires_at = NULL,
             kedaluwarsa_pada = {now},
             transaksi_id = NULL
         WHERE pesanan_id = {pesanan_id}"
    )
    .update()
    .await?;

    if updated == 0 {
        db::query!(
            tx,
            "INSERT INTO pembayaran
                (pesanan_id, bill_id, kasir_id, sumopod_order_id, transaksi_id, qr_url, nominal,
                 status_sumopod, kedaluwarsa_pada, payment_id, payment_link_url, amount_gross,
                 fee, net_amount, expires_at)
             VALUES
                ({pesanan_id}, {bill_id}, {kasir_id}, {cash_id_ref}, NULL, {empty_qr}, {total},
                 {status}, {now}, NULL, NULL, {total}, 0, {total}, NULL)"
        )
        .insert()
        .await?;
    }

    Ok(())
}
