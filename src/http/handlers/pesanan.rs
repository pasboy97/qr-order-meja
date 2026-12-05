use std::collections::HashSet;
use std::time::{Duration, Instant};

use laravel::db;
use laravel::head::{self, Head};
use laravel::http::Created;
use laravel::http::sse::{Event, EventStream};
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::task;
use laravel::time::ToSpan;
use qrcode::QrCode;
use qrcode::render::svg;
use serde::Serialize;
use serde_json::{Value, json};

use crate::config::SumoPod;
use crate::services::sumopod::{self, CreatedPayment};

const MAX_ITEMS: usize = 30;
const MAX_QUANTITY: i64 = 20;
const PING_INTERVAL: Duration = Duration::from_secs(25);

#[laravel::input]
#[serde(rename_all = "camelCase")]
struct NewOrder {
    token_meja: String,
    items: Vec<NewOrderItem>,
}

#[laravel::input]
#[serde(rename_all = "camelCase")]
struct NewOrderItem {
    menu_id: i64,
    jumlah: i64,
}

#[derive(db::FromRow)]
struct MejaRow {
    id: i64,
}

#[derive(db::FromRow)]
struct MenuRow {
    nama: String,
    harga: i64,
    tersedia: i64,
    disembunyikan: i64,
}

struct ResolvedItem {
    menu_id: i64,
    nama: String,
    harga: i64,
    jumlah: i64,
}

#[derive(db::FromRow)]
struct OrderRow {
    id: i64,
    kode: String,
    status: String,
    total: i64,
    dibuat_pada: i64,
    meja_nama: String,
}

#[derive(db::FromRow, Serialize)]
#[serde(rename_all = "camelCase")]
struct OrderItem {
    id: i64,
    nama: String,
    harga: i64,
    jumlah: i64,
}

#[derive(db::FromRow)]
struct PaymentRow {
    qr_url: String,
    payment_link_url: Option<String>,
    amount_gross: Option<i64>,
    fee: Option<i64>,
    status_sumopod: String,
    kedaluwarsa_pada: i64,
}

fn payment_qr_svg(value: &str) -> laravel::Result<String> {
    let code = QrCode::new(value.as_bytes())
        .map_err(|error| laravel::Error::msg(format!("QR pembayaran gagal dibuat: {error}")))?;

    Ok(code
        .render::<svg::Color>()
        .min_dimensions(240, 240)
        .dark_color(svg::Color("#0F172A"))
        .light_color(svg::Color("#FFFFFF"))
        .build())
}

async fn store_payment(pesanan_id: i64, payment: &CreatedPayment) -> laravel::Result<()> {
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

async fn expire_pending_orders() -> laravel::Result<()> {
    let config = laravel::config();
    let sumopod = config.section::<SumoPod>();
    let expiry_seconds = sumopod.qris_expiry_minutes.max(1) * 60;
    let now = laravel::now().timestamp().as_second();
    let status = "kedaluwarsa";

    db::query!(
        "UPDATE pesanan
         SET status = {status}
         WHERE status = 'menunggu_pembayaran'
           AND dibuat_pada + {expiry_seconds} < {now}"
    )
    .update()
    .await?;

    Ok(())
}

async fn mark_payment_failed(pesanan_id: i64) -> laravel::Result<()> {
    let status = "gagal";

    db::query!(
        "UPDATE pembayaran SET status_sumopod = {status} WHERE pesanan_id = {pesanan_id}"
    )
    .update()
    .await?;

    Ok(())
}

fn invalid_order(message: impl Into<String>) -> laravel::Error {
    laravel::abort_with(422, message)
}

pub async fn show(Params(kode): Params<String>) -> laravel::Result<Page> {
    expire_pending_orders().await?;

    let kode_ref = kode.as_str();
    let order = db::query!(
        "SELECT p.id, p.kode, p.status, p.total, p.dibuat_pada, m.nama AS meja_nama
         FROM pesanan p
         JOIN meja m ON m.id = p.meja_id
         WHERE p.kode = {kode_ref}"
    )
    .select_one_as::<OrderRow>()
    .await?
    .ok_or_else(|| laravel::abort(404))?;

    let pesanan_id = order.id;
    let items = db::query!(
        "SELECT id, nama_menu AS nama, harga, jumlah
         FROM item_pesanan
         WHERE pesanan_id = {pesanan_id}
         ORDER BY id"
    )
    .select_as::<OrderItem>()
    .await?;

    let payment = db::query!(
        "SELECT qr_url, payment_link_url, amount_gross, fee, status_sumopod, kedaluwarsa_pada
         FROM pembayaran
         WHERE pesanan_id = {pesanan_id}"
    )
    .select_one_as::<PaymentRow>()
    .await?;

    let config = laravel::config();
    let sumopod = config.section::<SumoPod>();
    let expiry_seconds = sumopod.qris_expiry_minutes.max(1) * 60;
    let expires_at = payment
        .as_ref()
        .map(|payment| payment.kedaluwarsa_pada)
        .unwrap_or(order.dibuat_pada + expiry_seconds);
    let payment_link_url = payment.as_ref().and_then(|payment| {
        payment
            .payment_link_url
            .clone()
            .filter(|url| !url.is_empty())
            .or_else(|| (!payment.qr_url.is_empty()).then(|| payment.qr_url.clone()))
    });
    let payment_amount = payment
        .as_ref()
        .and_then(|payment| payment.amount_gross)
        .unwrap_or(order.total);
    let payment_fee = payment.as_ref().and_then(|payment| payment.fee);
    let qr_source = payment_link_url.as_deref();
    let qr_svg = match qr_source {
        Some(source) => match payment_qr_svg(source) {
            Ok(svg) => Some(svg),
            Err(error) => {
                tracing::warn!(kode = %order.kode, error = %error, "QR pembayaran gagal dibuat");
                None
            }
        },
        None => None,
    };
    let payment_status = payment.map(|payment| payment.status_sumopod);

    head::merge(Head::new().title(format!("Pembayaran Pesanan {kode}")));

    Ok(inertia::render(
        "Pesanan/Show",
        props! {
            tableName => order.meja_nama,
            orderCode => order.kode,
            status => order.status,
            total => order.total,
            expiresAt => expires_at,
            items => items,
            paymentStatus => payment_status,
            paymentAmount => payment_amount,
            paymentFee => payment_fee,
            paymentLinkUrl => payment_link_url,
            qrSvg => qr_svg,
        },
    ))
}

pub async fn stream(Params(kode): Params<String>) -> laravel::Result<EventStream> {
    expire_pending_orders().await?;

    let kode_ref = kode.as_str();
    let row = db::query!("SELECT status FROM pesanan WHERE kode = {kode_ref}")
        .select_one()
        .await?
        .ok_or_else(|| laravel::abort(404))?;
    let initial: String = row.try_get("status")?;

    Ok(EventStream::channel(async move |sender| {
        let mut status = initial;
        sender
            .send(Event::new("status", Json(json!({ "status": status }))))
            .await?;
        let mut last_ping = Instant::now();

        loop {
            task::sleep(2.seconds()).await;
            expire_pending_orders().await?;

            let kode_ref = kode.as_str();
            let row = db::query!("SELECT status FROM pesanan WHERE kode = {kode_ref}")
                .select_one()
                .await?;
            let Some(row) = row else {
                break;
            };
            let next: String = row.try_get("status")?;

            if next != status {
                status = next;
                sender
                    .send(Event::new("status", Json(json!({ "status": status }))))
                    .await?;
            }

            if last_ping.elapsed() >= PING_INTERVAL {
                sender
                    .send(Event::new("ping", Json(json!({ "status": "ok" }))))
                    .await?;
                last_ping = Instant::now();
            }
        }

        Ok(())
    }))
}

pub async fn store(request: Request) -> laravel::Result<Created<Value>> {
    let input: NewOrder = request.parse()?;

    if input.items.is_empty() {
        return Err(invalid_order("Keranjang masih kosong. Pilih menu dulu."));
    }

    if input.items.len() > MAX_ITEMS {
        return Err(invalid_order(format!(
            "Satu pesanan maksimal {MAX_ITEMS} baris item."
        )));
    }

    let mut seen = HashSet::with_capacity(input.items.len());

    for item in &input.items {
        if item.menu_id <= 0 {
            return Err(invalid_order(
                "Ada menu yang tidak valid di keranjang. Muat ulang halaman lalu coba lagi.",
            ));
        }

        if !(1..=MAX_QUANTITY).contains(&item.jumlah) {
            return Err(invalid_order(format!(
                "Jumlah setiap item harus antara 1 sampai {MAX_QUANTITY}."
            )));
        }

        if !seen.insert(item.menu_id) {
            return Err(invalid_order(
                "Setiap menu hanya boleh muncul satu kali di keranjang.",
            ));
        }
    }

    let now = laravel::now();
    let now_seconds = now.timestamp().as_second();
    let date = now.strftime("%y%m%d").to_string();
    let token = input.token_meja.as_str();
    let config = laravel::config();
    let sumopod = config.section::<SumoPod>();
    let api_key = sumopod
        .api_key
        .clone()
        .filter(|key| !key.trim().is_empty());
    let base_url = sumopod.base_url.clone();
    let expiry_seconds = sumopod.qris_expiry_minutes.max(1) * 60;
    let app_url = config.app.url.trim_end_matches('/').to_owned();
    let expires_at = now_seconds + expiry_seconds;

    let (kode, total, pesanan_id) = db::transaction(async |tx| {
        let meja = db::query!(
            tx,
            "SELECT id FROM meja WHERE token = {token} AND aktif = 1"
        )
        .select_one_as::<MejaRow>()
        .await?
        .ok_or_else(|| invalid_order("Meja tidak ditemukan. Minta bantuan staf."))?;

        let mut resolved = Vec::with_capacity(input.items.len());
        let mut total = 0_i64;

        for item in &input.items {
            let menu_id = item.menu_id;
            let menu = db::query!(
                tx,
                "SELECT nama, harga, tersedia, disembunyikan FROM menu WHERE id = {menu_id}"
            )
            .select_one_as::<MenuRow>()
            .await?
            .ok_or_else(|| {
                invalid_order("Menu di keranjang tidak ditemukan. Muat ulang halaman lalu coba lagi.")
            })?;

            if menu.disembunyikan != 0 {
                return Err(invalid_order(format!(
                    "Menu {} tidak lagi tersedia. Hapus dari keranjang lalu coba lagi.",
                    menu.nama
                )));
            }

            if menu.tersedia == 0 {
                return Err(invalid_order(format!(
                    "Menu {} sedang habis. Hapus dari keranjang lalu coba lagi.",
                    menu.nama
                )));
            }

            total += menu.harga * item.jumlah;
            resolved.push(ResolvedItem {
                menu_id,
                nama: menu.nama,
                harga: menu.harga,
                jumlah: item.jumlah,
            });
        }

        let kode = loop {
            let suffix = laravel::str::random(4).to_uppercase();
            let candidate = format!("QRM-{date}-{suffix}");
            let candidate_ref = candidate.as_str();
            let exists = db::query!(
                tx,
                "SELECT 1 FROM pesanan WHERE kode = {candidate_ref}"
            )
            .select_one()
            .await?;

            if exists.is_none() {
                break candidate;
            }
        };

        let meja_id = meja.id;
        let kode_db = kode.as_str();
        let pesanan_id = db::query!(
            tx,
            "INSERT INTO pesanan (kode, meja_id, status, total, dibuat_pada)
             VALUES ({kode_db}, {meja_id}, 'menunggu_pembayaran', {total}, {now_seconds})
             RETURNING id"
        )
        .insert_returning_id()
        .await?
        .ok_or_else(|| laravel::Error::msg("ID pesanan tidak diterima dari database."))?;

        for item in resolved {
            let menu_id = item.menu_id;
            let nama_menu = item.nama.as_str();
            let harga = item.harga;
            let jumlah = item.jumlah;

            db::query!(
                tx,
                "INSERT INTO item_pesanan (pesanan_id, menu_id, nama_menu, harga, jumlah)
                 VALUES ({pesanan_id}, {menu_id}, {nama_menu}, {harga}, {jumlah})"
            )
            .insert()
            .await?;
        }

        let placeholder_id = kode_db;
        let empty_qr = "";

        db::query!(
            tx,
            "INSERT INTO pembayaran
                (pesanan_id, sumopod_order_id, transaksi_id, qr_url, payment_code, nominal, status_sumopod, kedaluwarsa_pada)
             VALUES
                ({pesanan_id}, {placeholder_id}, NULL, {empty_qr}, NULL, {total}, 'pending', {expires_at})"
        )
        .insert()
        .await?;

        Ok((kode, total, pesanan_id))
    })
    .await?;

    let success_url = format!("{app_url}/pesanan/{kode}");
    let payment_result = match api_key.as_deref() {
        Some(api_key) => {
            sumopod::create_payment(
                &base_url,
                api_key,
                &kode,
                total,
                &success_url,
                &success_url,
            )
            .await
        }
        None => Err(laravel::Error::msg(
            "SUMOPOD_API_KEY belum diisi di environment.",
        )),
    };

    match payment_result {
        Ok(payment) => {
            if payment.payment_link_url.is_none() {
                tracing::warn!(
                    kode = %kode,
                    "SumoPod tidak mengembalikan tautan pembayaran"
                );

                if let Err(error) = mark_payment_failed(pesanan_id).await {
                    tracing::warn!(
                        kode = %kode,
                        error = %error,
                        "Status pembayaran gagal disimpan"
                    );
                }
            } else if let Err(error) = store_payment(pesanan_id, &payment).await {
                tracing::warn!(
                    kode = %kode,
                    error = %error,
                    "Data pembayaran SumoPod gagal disimpan"
                );
            }
        }
        Err(error) => {
            tracing::warn!(
                kode = %kode,
                error = %error,
                "Pembuatan pembayaran SumoPod gagal"
            );

            if let Err(update_error) = mark_payment_failed(pesanan_id).await {
                tracing::warn!(
                    kode = %kode,
                    error = %update_error,
                    "Status pembayaran gagal disimpan"
                );
            }
        }
    }

    Ok(Created(json!({
        "kode": kode,
        "total": total,
    })))
}
