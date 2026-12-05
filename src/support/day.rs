pub fn today_window() -> laravel::Result<(i64, i64)> {
    let now = laravel::now();
    let start = now.start_of_day()?.timestamp().as_second();

    Ok((start, start + 86_400))
}
