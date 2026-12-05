use laravel::auth::Auth;
use laravel::http::{Next, Request, Response, middleware};
use laravel::prelude::*;

use crate::models::Staf;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RequiredRole {
    Admin,
    Kasir,
    Pramusaji,
}

fn home_for(peran: &str) -> &'static str {
    match peran {
        "kasir" => "/kasir",
        "pramusaji" => "/antar",
        _ => "/dapur",
    }
}

#[middleware]
pub async fn require_role(
    auth: Auth<Staf>,
    request: Request,
    next: Next,
    role: RequiredRole,
) -> laravel::Result<Response> {
    let Some(staf) = auth.user().await? else {
        return Err(laravel::abort(401));
    };

    let allowed = match role {
        RequiredRole::Admin => staf.peran == "admin",
        RequiredRole::Kasir => matches!(staf.peran.as_str(), "kasir" | "admin"),
        RequiredRole::Pramusaji => matches!(staf.peran.as_str(), "pramusaji" | "admin"),
    };

    if !allowed {
        if request.path().starts_with("/api/") || request.wants_json() {
            return Err(laravel::abort(403));
        }

        return Ok(Redirect::to(home_for(&staf.peran)).into_response());
    }

    Ok(next.run(request).await)
}
