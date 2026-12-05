use laravel::db;
use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};
use serde::Serialize;

#[derive(db::FromRow, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShiftHistory {
    id: i64,
    kasir_nama: String,
    mulai_pada: i64,
    selesai_pada: Option<i64>,
    uang_awal: i64,
    total_tunai_sistem: i64,
    uang_diserahkan: i64,
    selisih: i64,
    penerima_nama: Option<String>,
    catatan: Option<String>,
    status: String,
}

async fn shifts() -> laravel::Result<Vec<ShiftHistory>> {
    db::query!(
        "SELECT s.id, k.nama AS kasir_nama, s.mulai_pada, s.selesai_pada,
                s.uang_awal, s.total_tunai_sistem, s.uang_diserahkan, s.selisih,
                p.nama AS penerima_nama, s.catatan, s.status
         FROM shift s
         JOIN pengguna k ON k.id = s.kasir_id
         LEFT JOIN pengguna p ON p.id = s.penerima_id
         ORDER BY s.mulai_pada DESC, s.id DESC"
    )
    .select_as::<ShiftHistory>()
    .await
}

pub async fn page() -> laravel::Result<Page> {
    head::merge(
        Head::new()
            .title("Riwayat Shift")
            .description("Riwayat shift kasir, total tunai sistem, uang diserahkan, dan selisih."),
    );

    let shifts = shifts().await?;

    Ok(inertia::render("Admin/Shift", props! { shifts }))
}
