use laravel::db;
use laravel::db::AnyTransaction;
use serde::Serialize;

#[derive(db::FromRow)]
pub struct ShiftRow {
    pub id: i64,
    pub kasir_id: i64,
    pub mulai_pada: i64,
    pub uang_awal: i64,
}

#[derive(db::FromRow)]
struct TotalRow {
    total: i64,
}

#[derive(db::FromRow)]
struct PreviousRow {
    uang_diserahkan: i64,
}

#[derive(db::FromRow, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Recipient {
    pub id: i64,
    pub nama: String,
    pub peran: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveShift {
    pub id: i64,
    pub mulai_pada: i64,
    pub uang_awal: i64,
    pub total_tunai: i64,
    pub uang_seharusnya: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShiftStatus {
    pub active: Option<ActiveShift>,
    pub previous_uang_diserahkan: Option<i64>,
    pub penerima: Vec<Recipient>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClosedShift {
    pub id: i64,
    pub mulai_pada: i64,
    pub selesai_pada: i64,
    pub uang_awal: i64,
    pub total_tunai_sistem: i64,
    pub uang_diserahkan: i64,
    pub uang_seharusnya: i64,
    pub selisih: i64,
    pub penerima_id: Option<i64>,
    pub catatan: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CloseResult {
    pub closed: ClosedShift,
    pub status: ShiftStatus,
}

pub struct CloseInput<'a> {
    pub uang_diserahkan: i64,
    pub penerima_id: Option<i64>,
    pub catatan: Option<&'a str>,
}

pub async fn active_for(tx: &mut AnyTransaction<'_>, kasir_id: i64) -> laravel::Result<Option<ShiftRow>> {
    db::query!(
        tx,
        "SELECT id, kasir_id, mulai_pada, uang_awal
         FROM shift
         WHERE kasir_id = {kasir_id} AND status = 'aktif'
         ORDER BY id DESC
         LIMIT 1"
    )
    .select_one_as::<ShiftRow>()
    .await
}

pub async fn require_active(tx: &mut AnyTransaction<'_>, kasir_id: i64) -> laravel::Result<ShiftRow> {
    active_for(tx, kasir_id)
        .await?
        .ok_or_else(|| laravel::abort_with(422, "Mulai shift dulu untuk menerima tunai."))
}

pub async fn cash_total(
    tx: &mut AnyTransaction<'_>,
    kasir_id: i64,
    mulai_pada: i64,
    selesai_pada: Option<i64>,
) -> laravel::Result<i64> {
    let row = db::query!(
        tx,
        "SELECT COALESCE(SUM(pb.nominal), 0) AS total
         FROM pembayaran pb
         JOIN pesanan p ON p.id = pb.pesanan_id
         WHERE pb.kasir_id = {kasir_id}
           AND pb.status_sumopod = 'tunai'
           AND p.dibayar_pada >= {mulai_pada}
           AND ({selesai_pada} IS NULL OR p.dibayar_pada <= {selesai_pada})"
    )
    .select_one_as::<TotalRow>()
    .await?
    .ok_or_else(|| laravel::Error::msg("Total tunai shift tidak diterima dari database."))?;

    Ok(row.total)
}

async fn recipients(tx: &mut AnyTransaction<'_>) -> laravel::Result<Vec<Recipient>> {
    db::query!(
        tx,
        "SELECT id, nama, peran
         FROM pengguna
         WHERE aktif = 1 AND peran IN ('admin', 'kasir')
         ORDER BY nama ASC, id ASC"
    )
    .select_as::<Recipient>()
    .await
}

async fn status_in_tx(tx: &mut AnyTransaction<'_>, kasir_id: i64) -> laravel::Result<ShiftStatus> {
    let active = match active_for(tx, kasir_id).await? {
        Some(shift) => {
            let total_tunai = cash_total(tx, kasir_id, shift.mulai_pada, None).await?;

            Some(ActiveShift {
                id: shift.id,
                mulai_pada: shift.mulai_pada,
                uang_awal: shift.uang_awal,
                total_tunai,
                uang_seharusnya: shift.uang_awal + total_tunai,
            })
        }
        None => None,
    };

    let previous = db::query!(
        tx,
        "SELECT uang_diserahkan
         FROM shift
         WHERE kasir_id = {kasir_id} AND status = 'selesai'
         ORDER BY selesai_pada DESC, id DESC
         LIMIT 1"
    )
    .select_one_as::<PreviousRow>()
    .await?
    .map(|row| row.uang_diserahkan);

    Ok(ShiftStatus {
        active,
        previous_uang_diserahkan: previous,
        penerima: recipients(tx).await?,
    })
}

pub async fn status(kasir_id: i64) -> laravel::Result<ShiftStatus> {
    db::transaction(async |tx| status_in_tx(tx, kasir_id).await).await
}

pub async fn start(kasir_id: i64, uang_awal: i64) -> laravel::Result<ShiftStatus> {
    db::transaction(async |tx| {
        if active_for(tx, kasir_id).await?.is_some() {
            return Err(laravel::abort_with(409, "Shift aktif sudah ada. Tutup shift dulu."));
        }

        let now = laravel::now().timestamp().as_second();

        db::query!(
            tx,
            "INSERT INTO shift (kasir_id, mulai_pada, uang_awal, status)
             VALUES ({kasir_id}, {now}, {uang_awal}, 'aktif')"
        )
        .insert()
        .await?;

        status_in_tx(tx, kasir_id).await
    })
    .await
}

pub async fn close(kasir_id: i64, input: CloseInput<'_>) -> laravel::Result<CloseResult> {
    db::transaction(async |tx| {
        let shift = require_active(tx, kasir_id).await?;
        let now = laravel::now().timestamp().as_second();
        let total_tunai_sistem = cash_total(tx, kasir_id, shift.mulai_pada, Some(now)).await?;
        let uang_seharusnya = shift.uang_awal + total_tunai_sistem;
        let selisih = input.uang_diserahkan - uang_seharusnya;

        if let Some(penerima_id) = input.penerima_id {
            let valid = db::query!(
                tx,
                "SELECT 1 FROM pengguna
                 WHERE id = {penerima_id} AND aktif = 1 AND peran IN ('admin', 'kasir')"
            )
            .select_one()
            .await?;

            if valid.is_none() {
                return Err(laravel::abort_with(
                    422,
                    "Penerima harus pengguna aktif dengan peran kasir atau admin.",
                ));
            }
        }

        let uang_diserahkan = input.uang_diserahkan;
        let penerima_id = input.penerima_id;
        let catatan = input.catatan;
        let shift_id = shift.id;

        db::query!(
            tx,
            "UPDATE shift
             SET selesai_pada = {now},
                 total_tunai_sistem = {total_tunai_sistem},
                 uang_diserahkan = {uang_diserahkan},
                 selisih = {selisih},
                 penerima_id = {penerima_id},
                 catatan = {catatan},
                 status = 'selesai'
             WHERE id = {shift_id} AND status = 'aktif'"
        )
        .update()
        .await?;

        let status = status_in_tx(tx, kasir_id).await?;

        Ok(CloseResult {
            closed: ClosedShift {
                id: shift.id,
                mulai_pada: shift.mulai_pada,
                selesai_pada: now,
                uang_awal: shift.uang_awal,
                total_tunai_sistem,
                uang_diserahkan: input.uang_diserahkan,
                uang_seharusnya,
                selisih,
                penerima_id: input.penerima_id,
                catatan: input.catatan.map(ToOwned::to_owned),
            },
            status,
        })
    })
    .await
}
