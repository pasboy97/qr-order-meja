import { Link } from '@inertiajs/react';
import { CookingPot, HandPlatter, Printer, QrCode, ReceiptText, UtensilsCrossed, Wallet } from 'lucide-react';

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
        <div className="min-h-screen bg-gray-50 text-gray-900 antialiased">
            <header className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 backdrop-blur">
                <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
                    <Link
                        href="/"
                        className="flex min-w-0 items-center gap-2.5 rounded-xl font-extrabold text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                    >
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
                            <UtensilsCrossed className="size-5" aria-hidden />
                        </span>
                        <span className="truncate text-lg sm:text-xl">{restaurantName}</span>
                    </Link>
                    <nav
                        aria-label="Navigasi utama"
                        className="hidden items-center gap-6 text-sm font-semibold text-gray-600 md:flex"
                    >
                        <a href="#fitur" className="transition-colors hover:text-brand-700">
                            Fitur
                        </a>
                        <a href="#cara-kerja" className="transition-colors hover:text-brand-700">
                            Cara Kerja
                        </a>
                    </nav>
                    <Link
                        href="/masuk"
                        className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                    >
                        Masuk Staf
                    </Link>
                </div>
            </header>

            <main>
                <section className="relative overflow-hidden border-b border-gray-200 bg-gradient-to-b from-brand-50/70 via-white to-gray-50">
                    <div className="absolute -left-24 top-10 size-72 rounded-full bg-brand-100/60 blur-3xl" />
                    <div className="absolute -right-24 bottom-0 size-72 rounded-full bg-brand-200/40 blur-3xl" />
                    <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:items-center lg:py-20">
                        <div>
                            <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-brand-600">
                                QR Order Meja
                            </p>
                            <h1 className="max-w-2xl text-4xl font-extrabold leading-tight tracking-tight text-gray-900 md:text-5xl">
                                Pesan langsung dari meja, tanpa menunggu pelayan.
                            </h1>
                            <p className="mt-5 max-w-xl text-base leading-7 text-gray-600">
                                Pindai QR di meja, pilih menu, dan bayar dengan QRIS atau tunai. Pesanan langsung
                                diteruskan ke dapur dan statusnya bisa diikuti sampai siap.
                            </p>
                            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                                <a
                                    href="#cara-kerja"
                                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                                >
                                    Lihat Cara Kerja
                                </a>
                                <Link
                                    href="/masuk"
                                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-gray-300 bg-white px-6 py-3 text-sm font-bold text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                                >
                                    Masuk Staf
                                </Link>
                            </div>
                            <dl className="mt-10 grid max-w-md grid-cols-3 gap-3">
                                {[
                                    ['QR', 'Menu meja'],
                                    ['3', 'Mode kasir'],
                                    ['80mm', 'Tiket dapur'],
                                ].map(([value, label]) => (
                                    <div
                                        key={label}
                                        className="rounded-xl border border-gray-200 bg-white/80 p-3 shadow-sm"
                                    >
                                        <dt className="text-lg font-extrabold text-brand-700">{value}</dt>
                                        <dd className="text-[11px] font-semibold text-gray-500">{label}</dd>
                                    </div>
                                ))}
                            </dl>
                        </div>

                        <div className="relative">
                            <div className="absolute -inset-3 rounded-3xl bg-brand-100/50 blur-2xl" />
                            <div className="relative rounded-card border border-gray-200 bg-white p-4 shadow-2xl">
                                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                                    <div>
                                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">
                                            Ringkasan hari ini
                                        </p>
                                        <p className="text-sm font-extrabold text-gray-900">Restoran Ku</p>
                                    </div>
                                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                                        Terhubung
                                    </span>
                                </div>
                                <div className="mt-3 grid grid-cols-3 gap-2">
                                    {[
                                        ['Pesanan', '24'],
                                        ['Lunas', 'Rp1,8jt'],
                                        ['Siap', '3'],
                                    ].map(([label, value]) => (
                                        <div key={label} className="rounded-xl bg-gray-50 p-2.5">
                                            <p className="text-[10px] font-semibold text-gray-500">{label}</p>
                                            <p className="mt-0.5 text-sm font-extrabold text-gray-900">{value}</p>
                                        </div>
                                    ))}
                                </div>
                                <div className="mt-3 space-y-2">
                                    {[
                                        ['QRM-261206-PTFK', 'Meja 07', 'Dibayar', 'Rp82.800'],
                                        ['QRM-261206-HBAO', 'Meja 03', 'Open Bill', 'Rp57.750'],
                                        ['QRM-261206-3LTT', 'Take Away', 'Dibayar', 'Rp103.950'],
                                    ].map(([code, table, status, total], index) => (
                                        <div
                                            key={code}
                                            className="flex items-center justify-between gap-2 rounded-xl border border-gray-100 bg-white px-3 py-2"
                                        >
                                            <div className="min-w-0">
                                                <p className="truncate text-[10px] font-bold text-gray-500">{code}</p>
                                                <p className="truncate text-xs font-extrabold text-gray-900">{table}</p>
                                            </div>
                                            <div className="text-right">
                                                <span
                                                    className={
                                                        index === 1
                                                            ? 'rounded-full bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-700'
                                                            : 'rounded-full bg-brand-50 px-2 py-0.5 text-[9px] font-bold text-brand-700'
                                                    }
                                                >
                                                    {status}
                                                </span>
                                                <p className="mt-0.5 text-[10px] font-bold text-gray-700">{total}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <section id="fitur" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
                    <div className="mb-10 max-w-2xl">
                        <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-600">Fitur</p>
                        <h2 className="mt-2 text-3xl font-extrabold text-gray-900">Alur restoran dalam satu sistem</h2>
                        <p className="mt-3 text-sm leading-6 text-gray-500">
                            Pemesanan, pembayaran, dapur, dan kasir saling terhubung tanpa input ulang.
                        </p>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {features.map((feature) => {
                            const Icon = feature.icon;

                            return (
                                <article
                                    key={feature.title}
                                    className="rounded-card border border-gray-200 bg-white p-5 shadow-card transition-shadow hover:shadow-lg"
                                >
                                    <span className="mb-4 grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-700">
                                        <Icon className="size-5" aria-hidden />
                                    </span>
                                    <h3 className="mb-1.5 text-base font-extrabold text-gray-900">{feature.title}</h3>
                                    <p className="text-sm leading-6 text-gray-500">{feature.description}</p>
                                </article>
                            );
                        })}
                    </div>
                </section>

                <section id="cara-kerja" className="border-y border-gray-200 bg-white py-16">
                    <div className="mx-auto max-w-6xl px-4 sm:px-6">
                        <div className="mb-10 max-w-2xl">
                            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-600">Cara kerja</p>
                            <h2 className="mt-2 text-3xl font-extrabold text-gray-900">
                                Dari scan QR sampai pesanan siap
                            </h2>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            {steps.map((step, index) => (
                                <div key={step.title} className="rounded-card border border-gray-200 bg-gray-50 p-5">
                                    <span className="grid size-9 place-items-center rounded-full bg-brand-600 text-sm font-extrabold text-white shadow-sm">
                                        {index + 1}
                                    </span>
                                    <h3 className="mt-4 text-sm font-extrabold text-gray-900">{step.title}</h3>
                                    <p className="mt-1 text-sm leading-6 text-gray-500">{step.description}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </main>

            <footer className="bg-gray-50">
                <div className="mx-auto max-w-6xl px-4 py-8 text-center text-xs text-gray-500 sm:px-6">
                    &copy; {year} {restaurantName}. Hak cipta dilindungi.
                </div>
            </footer>
        </div>
    );
}
