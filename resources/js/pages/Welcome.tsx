import { QrCode } from 'lucide-react';

import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';

export default function Welcome() {
    return (
        <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col justify-center gap-8 px-6 py-12">
            <div className="flex items-center gap-3 text-primary-700">
                <QrCode className="size-8" aria-hidden />
                <span className="text-sm font-bold uppercase tracking-[0.18em]">QR Order Meja</span>
            </div>

            <div className="space-y-4">
                <h1 className="max-w-2xl text-[1.75rem] leading-tight md:text-h1">Pesan langsung dari meja Anda.</h1>
                <p className="max-w-xl text-lg text-muted">
                    Pindai QR di meja untuk membuka menu, memesan, dan membayar dengan QRIS. Pesanan diteruskan ke dapur
                    setelah pembayaran diterima.
                </p>
            </div>

            <Card className="max-w-xl">
                <CardHeader>
                    <CardTitle>Mulai dari QR di meja</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-muted">
                        Setiap meja punya QR sendiri. Bila QR tidak terbaca, minta bantuan staf.
                    </p>
                </CardContent>
            </Card>
        </main>
    );
}
