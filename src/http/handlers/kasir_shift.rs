use laravel::auth::Authenticated;
use laravel::prelude::*;

use crate::actions::shift::{self, CloseInput, CloseResult, ShiftStatus};
use crate::models::Staf;

#[laravel::input]
#[serde(rename_all = "camelCase")]
#[validate(authenticated)]
pub struct StartShift {
    #[validate(min_value(0))]
    uang_awal: i64,
}

#[laravel::input]
#[serde(rename_all = "camelCase")]
#[validate(authenticated)]
pub struct CloseShift {
    #[validate(min_value(0))]
    uang_diserahkan: i64,
    #[serde(default)]
    penerima_id: Option<i64>,
    #[validate(max_length(1000))]
    catatan: Option<String>,
}

pub async fn status(staf: Authenticated<Staf>) -> laravel::Result<Json<ShiftStatus>> {
    Ok(Json(shift::status(staf.id).await?))
}

pub async fn store(staf: Authenticated<Staf>, Valid(input): Valid<StartShift>) -> laravel::Result<Json<ShiftStatus>> {
    Ok(Json(shift::start(staf.id, input.uang_awal).await?))
}

pub async fn close(staf: Authenticated<Staf>, Valid(input): Valid<CloseShift>) -> laravel::Result<Json<CloseResult>> {
    let catatan = input
        .catatan
        .as_deref()
        .map(str::trim)
        .filter(|catatan| !catatan.is_empty());

    Ok(Json(
        shift::close(
            staf.id,
            CloseInput {
                uang_diserahkan: input.uang_diserahkan,
                penerima_id: input.penerima_id,
                catatan,
            },
        )
        .await?,
    ))
}
