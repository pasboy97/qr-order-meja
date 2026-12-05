import { Link } from '@inertiajs/react';
import { CookingPot, HandPlatter, Printer, QrCode, ReceiptText, Wallet } from 'lucide-react';

interface Props {
    restaurantName?: string;
}

const features = [
    {
        icon: QrCode,
        title: 'Pesan via QR Meja',
        description: 'Pelanggan memindai QR di meja, langsung membuka menu digital tanpa perlu menunggu pelayan.',
    },
    {
        icon: Wallet,
        title: 'Bayar QRIS & Tunai',
        description: 'Pembayaran mandiri dengan QRIS atau konfirmasi tunai di kasir, dengan status yang jelas.',
    },
    {
        icon: CookingPot,
        title: 'Layar Dapur Real-time',
        description: 'Pesanan masuk ke layar dapur secara langsung dan diproses sesuai urutan.',
    },
    {
        icon: ReceiptText,
        title: 'Open Bill',
        description: 'Kasir dapat membuka bill per meja, menambah pesanan, lalu menutupnya di akhir.',
    },
    {
        icon: HandPlatter,
        title: 'Kasir & Pramusaji',
        description: 'Alur kerja staf terpisah untuk pembayaran, penyiapan pesanan, dan pengantaran ke meja.',
    },
    {
        icon: Printer,
        title: 'Cetak Tiket 80mm',
        description: 'Tiket dapur dan struk pelanggan siap dicetak dengan printer thermal 80mm.',
    },
];

const steps = [
    {
        title: 'Scan QR meja',
        description: 'Pelanggan memindai QR unik yang tertempel di meja.',
    },
    {
        title: 'Pilih menu',
        description: 'Menu, modifier, catatan, dan jumlah pesanan dipilih langsung dari HP.',
    },
    {
        title: 'Bayar',
        description: 'Pembayaran dilakukan dengan QRIS atau tunai di kasir.',
    },
    {
        title: 'Dapur menyiapkan',
        description: 'Pesanan diteruskan ke dapur, diproses, lalu diantar ke meja.',
    },
];

export default function Welcome({ restaurantName = 'QR Order Meja' }: Props) {
    const year = new Date().getFullYear();

    return (
        <div className="min-h-screen bg-gray-50 text-gray-800 antialiased">
            <header className="sticky top-0 z-50 bg-white shadow-sm">
                <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
                    <Link
                        href="/"
                        className="truncate text-xl font-bold text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 sm:text-2xl"
                    >
                        {restaurantName}
                    </Link>
                    <nav
                        aria-label="Navigasi utama"
                        className="hidden items-center gap-6 text-sm font-medium text-gray-600 md:flex"
                    >
                        <a href="#fitur" className="transition-colors hover:text-primary-600">
                            Fitur
                        </a>
                        <a href="#cara-kerja" className="transition-colors hover:text-primary-600">
                            Cara Kerja
                        </a>
                    </nav>
                    <Link
                        href="/masuk"
                        className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
                    >
                        Masuk Staf
                    </Link>
                </div>
            </header>

            <main>
                <section className="mx-auto max-w-6xl px-4 py-20 text-center">
                    <p className="mb-4 text-sm font-semibold tracking-wide text-primary-600 uppercase">QR Order Meja</p>
                    <h1 className="mx-auto mb-6 max-w-3xl text-4xl font-extrabold tracking-tight text-gray-900 md:text-5xl">
                        Pesan langsung dari meja, tanpa menunggu pelayan.
                    </h1>
                    <p className="mx-auto mb-8 max-w-2xl text-lg text-gray-600">
                        Pindai QR di meja, pilih menu, dan bayar dengan QRIS atau tunai. Pesanan langsung diteruskan ke
                        dapur dan statusnya bisa diikuti sampai siap.
                    </p>
                    <div className="flex flex-col justify-center gap-3 sm:flex-row">
                        <a
                            href="#cara-kerja"
                            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-primary-600 px-6 py-3 font-medium text-white transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
                        >
                            Lihat Cara Kerja
                        </a>
                        <Link
                            href="/masuk"
                            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-gray-300 bg-white px-6 py-3 font-medium text-gray-700 transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
                        >
                            Masuk Staf
                        </Link>
                    </div>
                </section>

                <section id="fitur" className="mx-auto max-w-6xl px-4 py-16">
                    <div className="mb-10 text-center">
                        <h2 className="text-3xl font-bold text-gray-900">Fitur Utama</h2>
                        <p className="mx-auto mt-3 max-w-2xl text-gray-600">
                            Alur pemesanan, pembayaran, dapur, dan kasir dalam satu sistem yang saling terhubung.
                        </p>
                    </div>
                    <div className="grid gap-8 md:grid-cols-3">
                        {features.map((feature) => {
                            const Icon = feature.icon;

                            return (
                                <article
                                    key={feature.title}
                                    className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm"
                                >
                                    <span className="mb-4 grid size-11 place-items-center rounded-lg bg-primary-50 text-primary-700">
                                        <Icon className="size-5" aria-hidden />
                                    </span>
                                    <h3 className="mb-2 text-xl font-semibold text-gray-900">{feature.title}</h3>
                                    <p className="text-sm text-gray-600">{feature.description}</p>
                                </article>
                            );
                        })}
                    </div>
                </section>

                <section id="cara-kerja" className="bg-white py-16">
                    <div className="mx-auto max-w-6xl px-4">
                        <div className="mb-10 text-center">
                            <h2 className="text-3xl font-bold text-gray-900">Cara Kerja</h2>
                            <p className="mx-auto mt-3 max-w-2xl text-gray-600">
                                Dari scan QR sampai pesanan siap, semuanya berjalan dalam satu alur yang jelas.
                            </p>
                        </div>
                        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                            {steps.map((step, index) => (
                                <div key={step.title} className="rounded-xl border border-gray-100 bg-gray-50 p-5">
                                    <span className="grid size-9 place-items-center rounded-full bg-primary-600 text-sm font-bold text-white">
                                        {index + 1}
                                    </span>
                                    <h3 className="mt-4 font-semibold text-gray-900">{step.title}</h3>
                                    <p className="mt-1 text-sm text-gray-600">{step.description}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </main>

            <footer className="border-t border-gray-200 bg-white">
                <div className="mx-auto max-w-6xl px-4 py-8 text-center text-sm text-gray-500">
                    &copy; {year} {restaurantName}. Hak cipta dilindungi.
                </div>
            </footer>
        </div>
    );
}
