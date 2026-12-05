import { Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';

import { QrImage } from '../../components/QrImage';
import { Button } from '../../components/ui/Button';

interface Props {
    tableName: string;
    menuUrl: string;
    qrSvg: string;
}

export default function MejaQr({ tableName, menuUrl, qrSvg }: Props) {
    return (
        <main className="min-h-screen bg-canvas px-4 py-8 print:bg-white print:p-0">
            <style>{`
                @media print {
                    @page {
                        size: A6 portrait;
                        margin: 10mm;
                    }

                    .qr-print-sheet {
                        border: 0;
                        box-shadow: none;
                    }
                }
            `}</style>

            <div className="mx-auto w-full max-w-md space-y-5 print:max-w-none print:space-y-0">
                <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                    <Link
                        href="/admin/meja"
                        className="inline-flex min-h-11 items-center gap-2 rounded-button text-sm font-semibold text-primary-700 transition-colors hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
                    >
                        <ArrowLeft className="size-4" aria-hidden />
                        Kembali ke Kelola Meja
                    </Link>
                    <Button onClick={() => window.print()}>
                        <Printer className="size-4" aria-hidden />
                        Cetak QR
                    </Button>
                </div>

                <section className="qr-print-sheet mx-auto flex max-w-sm flex-col items-center gap-5 rounded-card border border-line bg-white p-8 text-center shadow-card print:max-w-none print:rounded-none print:p-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Restoran Ku</p>

                    <QrImage svg={qrSvg} label={`QR ${tableName}`} className="size-64" />

                    <div className="space-y-1">
                        <h1 className="text-2xl font-bold text-ink">{tableName}</h1>
                        <p className="text-sm text-muted">Pindai untuk melihat menu dan memesan.</p>
                    </div>

                    <p className="break-all font-mono text-xs text-muted">{menuUrl}</p>
                </section>
            </div>
        </main>
    );
}
