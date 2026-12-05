use laravel::db;

use crate::services::sumopod::CreatedPayment;

pub async fn store_qris_payment(pesanan_id: i64, payment: &CreatedPayment) -> laravel::Result<()> {
    let payment_id = payment.payment_id.as_str();
    let status = payment.status.as_str();
    let payment_link_url = payment.payment_link_url.as_deref().unwrap_or("");
    let amount_gross = payment.amount_gross;
    let fee = payment.fee;
    let net_amount = payment.net_amount;
    let expires_at = payment.expires_at.as_deref();

    db::query!(
        "UPDATE pembayaran
         SET payment_id = {payment_id},
             sumopod_order_id = {payment_id},
             payment_link_url = {payment_link_url},
             qr_url = {payment_link_url},
             amount_gross = {amount_gross},
             fee = {fee},
             net_amount = COALESCE({net_amount}, nominal),
             nominal = COALESCE({net_amount}, nominal),
             expires_at = {expires_at},
             status_sumopod = {status}
         WHERE pesanan_id = {pesanan_id}"
    )
    .update()
    .await?;

    Ok(())
}

pub async fn mark_failed(pesanan_id: i64) -> laravel::Result<()> {
    let status = "gagal";

    db::query!("UPDATE pembayaran SET status_sumopod = {status} WHERE pesanan_id = {pesanan_id}")
        .update()
        .await?;

    Ok(())
}
