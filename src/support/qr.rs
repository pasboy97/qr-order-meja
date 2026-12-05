use qrcode::QrCode;
use qrcode::render::svg;

pub fn svg(value: &str) -> laravel::Result<String> {
    let code =
        QrCode::new(value.as_bytes()).map_err(|error| laravel::Error::msg(format!("QR gagal dibuat: {error}")))?;

    Ok(code
        .render::<svg::Color>()
        .min_dimensions(240, 240)
        .dark_color(svg::Color("#0F172A"))
        .light_color(svg::Color("#FFFFFF"))
        .build())
}
