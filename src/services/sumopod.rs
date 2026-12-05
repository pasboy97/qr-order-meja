use laravel::http::client;
use laravel::prelude::*;
use laravel::time::ToSpan;
use serde_json::{Value, json};

pub struct CreatedPayment {
    pub payment_id: String,
    pub payment_link_url: Option<String>,
    pub amount_gross: Option<i64>,
    pub fee: Option<i64>,
    pub net_amount: Option<i64>,
    pub expires_at: Option<String>,
    pub status: String,
}

fn field(data: &Value, keys: &[&str]) -> Option<String> {
    for key in keys {
        let Some(value) = data.get(key) else {
            continue;
        };

        if let Some(text) = value.as_str() {
            if !text.is_empty() {
                return Some(text.to_owned());
            }
        } else if value.is_number() {
            return Some(value.to_string());
        }
    }

    None
}

fn int_field(data: &Value, keys: &[&str]) -> Option<i64> {
    for key in keys {
        let Some(value) = data.get(key) else {
            continue;
        };

        if let Some(number) = value.as_i64() {
            return Some(number);
        }

        if let Some(number) = value.as_str().and_then(|text| text.parse().ok()) {
            return Some(number);
        }
    }

    None
}

pub async fn create_payment(
    base_url: &str,
    api_key: &str,
    kode: &str,
    total: i64,
    success_url: &str,
    cancel_url: &str,
) -> laravel::Result<CreatedPayment> {
    let url = format!("{}/api/v1/payments", base_url.trim_end_matches('/'));
    let response = client::post(&url)
        .header("x-api-key", api_key)
        .accept_json()
        .timeout(5.seconds())
        .json(json!({
            "order_id": kode,
            "amount": total,
            "currency": "IDR",
            "payment_method_type_code": "QRIS",
            "success_return_url": success_url,
            "cancel_return_url": cancel_url,
        }))
        .ensure_successful()
        .await
        .with_context(|| format!("SumoPod menolak pembuatan pembayaran {kode}"))?;

    let payload: Value = response
        .json()
        .with_context(|| format!("Respons pembayaran SumoPod untuk {kode} bukan JSON yang valid"))?;
    let data = payload.get("data").unwrap_or(&payload);

    Ok(CreatedPayment {
        payment_id: field(data, &["payment_id", "id", "sumopod_order_id"])
            .unwrap_or_else(|| kode.to_owned()),
        payment_link_url: field(data, &["payment_link_url", "payment_url", "link_url"]),
        amount_gross: int_field(data, &["amount"]),
        fee: int_field(data, &["fee"]),
        net_amount: int_field(data, &["net_amount"]),
        expires_at: field(data, &["expires_at"]),
        status: field(data, &["status"]).unwrap_or_else(|| "pending".to_owned()),
    })
}
