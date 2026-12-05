use laravel::head::{self, Head};
use laravel::inertia::{self, Page, props};

pub async fn show() -> Page {
    head::merge(
        Head::new().title("Pesan lewat QR di meja").description(
            "Pindai QR meja, pilih menu, bayar QRIS atau tunai, dan pesanan langsung diteruskan ke dapur.",
        ),
    );

    inertia::render("Welcome", props! {})
}
