use laravel::db;
use laravel::db::AnyTransaction;

use crate::actions::order_items::{OrderLine, generate_order_code, insert_items, resolve_items, validate_lines};
use crate::models::Pengaturan;
use crate::support::pricing::{self, BiayaPesanan};

pub struct OrderDraft<'a> {
    pub meja_id: Option<i64>,
    pub bill_id: Option<i64>,
    pub status: &'a str,
    pub tipe: &'a str,
    pub nama_pelanggan: Option<&'a str>,
    pub dibayar_pada: Option<i64>,
    pub items: &'a [OrderLine],
    pub pengaturan: &'a Pengaturan,
    pub pelanggan_hp: Option<&'a str>,
    pub pelanggan_email: Option<&'a str>,
}

pub async fn create(
    tx: &mut AnyTransaction<'_>,
    draft: OrderDraft<'_>,
    now: i64,
    date: &str,
) -> laravel::Result<(i64, String, BiayaPesanan)> {
    validate_lines(draft.items)?;

    let (resolved, subtotal) = resolve_items(tx, draft.items).await?;
    let biaya = pricing::hitung(subtotal, draft.pengaturan);
    let kode = generate_order_code(tx, date).await?;

    let meja_id = draft.meja_id;
    let bill_id = draft.bill_id;
    let status = draft.status;
    let tipe = draft.tipe;
    let nama_pelanggan = draft.nama_pelanggan;
    let dibayar_pada = draft.dibayar_pada;
    let subtotal_db = biaya.subtotal;
    let pajak = biaya.pajak;
    let service = biaya.service;
    let total = biaya.total;
    let pajak_persen = biaya.pajak_persen;
    let service_persen = biaya.service_persen;
    let mode_pajak = biaya.mode_pajak.as_str();
    let pelanggan_hp = draft.pelanggan_hp;
    let pelanggan_email = draft.pelanggan_email;
    let kode_db = kode.as_str();

    let pesanan_id = db::query!(
        tx,
        "INSERT INTO pesanan
            (kode, meja_id, bill_id, status, tipe, nama_pelanggan, subtotal, pajak, service, total,
             pajak_persen, service_persen, mode_pajak, pelanggan_hp, pelanggan_email,
             dibayar_pada, dibuat_pada)
         VALUES
            ({kode_db}, {meja_id}, {bill_id}, {status}, {tipe}, {nama_pelanggan},
             {subtotal_db}, {pajak}, {service}, {total},
             {pajak_persen}, {service_persen}, {mode_pajak}, {pelanggan_hp}, {pelanggan_email},
             {dibayar_pada}, {now})
         RETURNING id"
    )
    .insert_returning_id()
    .await?
    .ok_or_else(|| laravel::Error::msg("ID pesanan tidak diterima dari database."))?;

    insert_items(tx, pesanan_id, resolved).await?;

    Ok((pesanan_id, kode, biaya))
}
