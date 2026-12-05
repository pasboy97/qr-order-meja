use base64::Engine as _;
use hmac::{Hmac, Mac};
use laravel::db;
use laravel::prelude::*;
use serde_json::{Value, json};
use sha2::Sha256;

use crate::actions::sumopod_settings;

type HmacSha256 = Hmac<Sha256>;

#[derive(db::FromRow)]
struct PaymentLookup {
    pembayaran_id: i64,
    pesanan_id: i64,
    nominal: i64,
    amount_gross: Option<i64>,
    net_amount: Option<i64>,
    status_pesanan: String,
}

#[derive(db::FromRow)]
struct BillLookup {
    id: i64,
    kode: String,
    status: String,
}

#[derive(db::FromRow)]
struct BillPaymentLookup {
    id: i64,
    nominal: i64,
    amount_gross: Option<i64>,
    net_amount: Option<i64>,
}

fn constant_time_eq(left: &str, right: &str) -> bool {
    let left = left.as_bytes();
    let right = right.as_bytes();

    if left.len() != right.len() {
        return false;
    }

    let mut difference = 0_u8;

    for (left, right) in left.iter().zip(right) {
        difference |= left ^ right;
    }

    difference == 0
}

fn payload_object(payload: &Value) -> &Value {
    payload.get("data").filter(|value| value.is_object()).unwrap_or(payload)
}

fn value_field<'a>(payload: &'a Value, keys: &[&str]) -> Option<&'a Value> {
    let data = payload_object(payload);

    keys.iter().find_map(|key| data.get(*key).or_else(|| payload.get(*key)))
}

fn text_field(payload: &Value, keys: &[&str]) -> Option<String> {
    let value = value_field(payload, keys)?;

    if let Some(text) = value.as_str() {
        if !text.is_empty() {
            return Some(text.to_owned());
        }
    } else if value.is_number() {
        return Some(value.to_string());
    }

    None
}

fn int_field(payload: &Value, keys: &[&str]) -> Option<i64> {
    let value = value_field(payload, keys)?;

    value
        .as_i64()
        .or_else(|| value.as_str().and_then(|text| text.parse().ok()))
}

fn status_from_event(event: &str) -> Option<String> {
    let event = event.to_ascii_lowercase();

    if event.contains("paid") || event.contains("success") || event.contains("settled") {
        Some("paid".to_owned())
    } else if event.contains("expire") || event.contains("cancel") || event.contains("fail") || event.contains("gagal")
    {
        Some("expired".to_owned())
    } else {
        None
    }
}

fn mapped_order_status(status: &str) -> Option<&'static str> {
    match status.to_ascii_lowercase().as_str() {
        "paid" | "success" | "settled" | "lunas" => Some("dibayar"),
        "expired" | "expire" | "cancelled" | "canceled" | "failed" | "failure" | "gagal" => Some("kedaluwarsa"),
        _ => None,
    }
}

fn header_any<'a>(request: &'a Request, names: &[&str]) -> Option<&'a str> {
    names.iter().find_map(|name| request.header(*name))
}

fn verify_signature(signature: &str, body: &[u8], secret: &str) -> bool {
    let signature = signature.trim();
    let signature = signature.strip_prefix("sha256=").unwrap_or(signature).trim();
    let Ok(mut mac) = HmacSha256::new_from_slice(secret.as_bytes()) else {
        return false;
    };

    mac.update(body);
    let digest = mac.finalize().into_bytes();
    let expected_hex = digest.iter().map(|byte| format!("{byte:02x}")).collect::<String>();

    if constant_time_eq(&signature.to_ascii_lowercase(), &expected_hex) {
        return true;
    }

    let expected_base64 = base64::engine::general_purpose::STANDARD.encode(digest);

    constant_time_eq(signature, &expected_base64)
}

fn ignored(reason: &str) -> Json<Value> {
    Json(json!({ "status": "ignored", "reason": reason }))
}

async fn handle_bill_notification(
    bill: BillLookup,
    amount: i64,
    status: &str,
    order_status: &str,
    transaction_id: Option<&str>,
    now: i64,
) -> laravel::Result<Json<Value>> {
    if bill.status != "open" {
        tracing::info!(bill = %bill.kode, "Notifikasi SumoPod untuk bill yang sudah ditutup");
        return Ok(ignored("sudah_diproses"));
    }

    let bill_id = bill.id;
    let payment = db::query!(
        "SELECT id, nominal, amount_gross, net_amount
         FROM pembayaran
         WHERE bill_id = {bill_id}
         ORDER BY id DESC
         LIMIT 1"
    )
    .select_one_as::<BillPaymentLookup>()
    .await?;

    let Some(payment) = payment else {
        tracing::warn!(bill = %bill.kode, "Notifikasi SumoPod untuk bill tanpa pembayaran");
        return Ok(ignored("pembayaran"));
    };

    let nominal_matches =
        amount == payment.nominal || payment.amount_gross == Some(amount) || payment.net_amount == Some(amount);

    if !nominal_matches {
        tracing::warn!(
            bill = %bill.kode,
            expected = payment.nominal,
            expected_gross = ?payment.amount_gross,
            expected_net = ?payment.net_amount,
            received = amount,
            "Nominal notifikasi bill tidak cocok, notifikasi diabaikan"
        );
        return Ok(ignored("nominal"));
    }

    let payment_id = payment.id;

    if order_status != "dibayar" {
        let status_sumopod = status;
        db::query!(
            "UPDATE pembayaran
             SET status_sumopod = {status_sumopod},
                 transaksi_id = COALESCE({transaction_id}, transaksi_id)
             WHERE id = {payment_id}"
        )
        .update()
        .await?;

        tracing::info!(bill = %bill.kode, status = %status, "Pembayaran QRIS bill tidak lunas, bill tetap terbuka");
        return Ok(ignored("bill_tetap_terbuka"));
    }

    let closed = db::transaction(async |tx| {
        let closed = db::query!(
            tx,
            "UPDATE bill
             SET status = 'closed', ditutup_pada = {now}
             WHERE id = {bill_id} AND status = 'open'"
        )
        .update()
        .await?;

        if closed == 0 {
            return Ok(0);
        }

        db::query!(
            tx,
            "UPDATE pesanan
             SET status = CASE WHEN status = 'open_bill' THEN 'dibayar' ELSE status END,
                 dibayar_pada = COALESCE(dibayar_pada, {now})
             WHERE bill_id = {bill_id}"
        )
        .update()
        .await?;

        let status_sumopod = status;
        db::query!(
            tx,
            "UPDATE pembayaran
             SET status_sumopod = {status_sumopod},
                 transaksi_id = COALESCE({transaction_id}, transaksi_id)
             WHERE id = {payment_id}"
        )
        .update()
        .await?;

        Ok(closed)
    })
    .await?;

    if closed == 0 {
        return Ok(ignored("sudah_diproses"));
    }

    Ok(Json(json!({
        "status": "ok",
        "bill": bill.kode,
        "order_status": "dibayar",
    })))
}

pub async fn notifikasi(request: Request) -> laravel::Result<Json<Value>> {
    let sumopod = sumopod_settings::resolve().await?;
    let token_header = header_any(
        &request,
        &["x-webhook-token", "x-sumopod-webhook-token", "x-sumopod-token"],
    );
    let signature_header = header_any(&request, &["x-webhook-signature", "x-sumopod-signature", "x-signature"]);
    let secret_header = header_any(&request, &["x-webhook-secret", "x-sumopod-webhook-secret"]);
    let body = request
        .content()
        .ok_or_else(|| laravel::abort_with(400, "Body notifikasi kosong."))?;
    let mut methods = Vec::new();

    if let Some(token) = sumopod.webhook_token.as_deref() {
        let Some(provided) = token_header else {
            tracing::warn!("Notifikasi SumoPod ditolak karena header token tidak ada");
            return Err(laravel::abort_with(401, "Notifikasi ditolak."));
        };

        if !constant_time_eq(provided, token) {
            tracing::warn!("Notifikasi SumoPod ditolak karena token tidak cocok");
            return Err(laravel::abort_with(401, "Notifikasi ditolak."));
        }

        methods.push("token");
    }

    if let Some(secret) = sumopod.webhook_secret.as_deref() {
        if let Some(signature) = signature_header {
            if !verify_signature(signature, body, secret) {
                tracing::warn!("Notifikasi SumoPod ditolak karena signature tidak cocok");
                return Err(laravel::abort_with(401, "Notifikasi ditolak."));
            }

            methods.push("hmac");
        } else if sumopod.webhook_token.is_none() {
            let Some(provided) = secret_header else {
                tracing::warn!("Notifikasi SumoPod ditolak karena header secret tidak ada");
                return Err(laravel::abort_with(401, "Notifikasi ditolak."));
            };

            if !constant_time_eq(provided, secret) {
                tracing::warn!("Notifikasi SumoPod ditolak karena secret tidak cocok");
                return Err(laravel::abort_with(401, "Notifikasi ditolak."));
            }

            methods.push("secret");
        }
    }

    if methods.is_empty() {
        tracing::error!("Token atau signing secret webhook SumoPod belum diisi, notifikasi tidak bisa diverifikasi");
        return Err(laravel::abort_with(503, "Verifikasi notifikasi belum dikonfigurasi."));
    }

    tracing::info!(method = %methods.join("+"), "Notifikasi SumoPod terverifikasi");

    let payload: Value = serde_json::from_slice(body).map_err(|error| {
        tracing::warn!(error = %error, "Body notifikasi SumoPod bukan JSON yang valid");
        laravel::abort_with(400, "Body notifikasi bukan JSON yang valid.")
    })?;

    let Some(order_id) = text_field(&payload, &["order_id", "orderId", "merchant_order_id"]) else {
        tracing::warn!("Notifikasi SumoPod tidak memuat order_id");
        return Ok(ignored("order_id"));
    };
    let Some(amount) = int_field(&payload, &["amount", "total", "nominal"]) else {
        tracing::warn!(order_id = %order_id, "Notifikasi SumoPod tidak memuat nominal");
        return Ok(ignored("nominal"));
    };
    let event = text_field(&payload, &["event", "event_type"]);
    let status = text_field(&payload, &["status", "payment_status", "transaction_status"])
        .or_else(|| event.as_deref().and_then(status_from_event));

    let Some(status) = status else {
        tracing::warn!(order_id = %order_id, "Notifikasi SumoPod tidak memuat status");
        return Ok(ignored("status"));
    };
    let Some(order_status) = mapped_order_status(&status) else {
        tracing::info!(order_id = %order_id, status = %status, "Status SumoPod tidak memetakan ke status pesanan");
        return Ok(ignored("status"));
    };

    let transaction_id = text_field(&payload, &["transaction_id", "trx_id", "payment_id"]);
    let now = laravel::now().timestamp().as_second();

    let bill = db::query!("SELECT id, kode, status FROM bill WHERE kode = {order_id}")
        .select_one_as::<BillLookup>()
        .await?;

    if let Some(bill) = bill {
        return handle_bill_notification(bill, amount, &status, order_status, transaction_id.as_deref(), now).await;
    }

    let lookup = db::query!(
        "SELECT pb.id AS pembayaran_id, pb.pesanan_id, pb.nominal,
                pb.amount_gross, pb.net_amount, p.status AS status_pesanan
         FROM pembayaran pb
         JOIN pesanan p ON p.id = pb.pesanan_id
         WHERE p.kode = {order_id}"
    )
    .select_one_as::<PaymentLookup>()
    .await?;

    let Some(lookup) = lookup else {
        tracing::warn!(order_id = %order_id, "Notifikasi SumoPod untuk pesanan yang tidak dikenal");
        return Ok(ignored("order_id"));
    };

    let nominal_matches =
        amount == lookup.nominal || lookup.amount_gross == Some(amount) || lookup.net_amount == Some(amount);

    if !nominal_matches {
        tracing::warn!(
            order_id = %order_id,
            expected = lookup.nominal,
            expected_gross = ?lookup.amount_gross,
            expected_net = ?lookup.net_amount,
            received = amount,
            "Nominal notifikasi SumoPod tidak cocok, notifikasi diabaikan"
        );
        return Ok(ignored("nominal"));
    }

    if lookup.status_pesanan != "menunggu_pembayaran" {
        tracing::info!(
            order_id = %order_id,
            status = %lookup.status_pesanan,
            "Notifikasi SumoPod sudah pernah diproses"
        );
        return Ok(ignored("sudah_diproses"));
    }

    let pembayaran_id = lookup.pembayaran_id;
    let pesanan_id = lookup.pesanan_id;
    let dibayar_pada = if order_status == "dibayar" { Some(now) } else { None };

    let updated = db::transaction(async |tx| {
        let affected = db::query!(
            tx,
            "UPDATE pesanan
             SET status = {order_status}, dibayar_pada = COALESCE({dibayar_pada}, dibayar_pada)
             WHERE id = {pesanan_id} AND status = 'menunggu_pembayaran'"
        )
        .update()
        .await?;

        if affected > 0 {
            let status_sumopod = status.as_str();
            let transaction_id = transaction_id.as_deref();

            db::query!(
                tx,
                "UPDATE pembayaran
                 SET status_sumopod = {status_sumopod},
                     transaksi_id = COALESCE({transaction_id}, transaksi_id)
                 WHERE id = {pembayaran_id}"
            )
            .update()
            .await?;
        }

        Ok(affected)
    })
    .await?;

    if updated == 0 {
        return Ok(ignored("sudah_diproses"));
    }

    Ok(Json(json!({
        "status": "ok",
        "order_id": order_id,
        "order_status": order_status,
    })))
}
