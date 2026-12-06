import {
    AlertTriangle,
    Bell,
    CheckCircle2,
    Clock,
    CookingPot,
    Mail,
    Phone,
    Wallet,
    type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';

import { PageHeader } from '../../components/PageHeader';
import { QrImage } from '../../components/QrImage';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/StatusBadge';
import type { OrderStatus } from '../../components/ui/StatusBadge';
import { cn } from '../../components/ui/cn';
import { formatRupiah } from '../../lib/format';

interface OrderModifier {
    namaGrup: string;
    namaOpsi: string;
    hargaTambahan: number;
}

interface OrderItem {
    id: number;
    nama: string;
    harga: number;
    jumlah: number;
    catatan: string | null;
    modifiers: OrderModifier[];
}

function formatCountdown(seconds: number): string {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;

    return `${minutes}:${remainder.toString().padStart(2, '0')}`;
}

function formatClock(timestamp: number): string {
    const date = new Date(timestamp * 1000);

    return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

const ORDER_STATUSES: ReadonlyArray<OrderStatus> = [
    'menunggu_pembayaran',
    'open_bill',
    'dibayar',
    'diproses',
    'siap',
    'diantar',
    'kedaluwarsa',
];

function isOrderStatus(value: unknown): value is OrderStatus {
    return typeof value === 'string' && (ORDER_STATUSES as ReadonlyArray<string>).includes(value);
}

function readStatus(data: string): OrderStatus | null {
    try {
        const value: unknown = JSON.parse(data);

        if (typeof value === 'object' && value !== null && 'status' in value && isOrderStatus(value.status)) {
            return value.status;
        }
    } catch (error) {
        console.error('Status pesanan tidak dapat dibaca.', error);
    }

    return null;
}

const noticeStyles = {
    success: {
        container: 'border-success/30 bg-success/10 text-success-strong',
        icon: 'text-success',
    },
    primary: {
        container: 'border-primary-200 bg-primary-50 text-primary-900',
        icon: 'text-primary-700',
    },
    error: {
        container: 'border-error/30 bg-error/10 text-error-strong',
        icon: 'text-error',
    },
};

interface NoticeProps {
    icon: LucideIcon;
    title: string;
    message: string;
    tone: keyof typeof noticeStyles;
}

function Notice({ icon: Icon, title, message, tone }: NoticeProps) {
    const styles = noticeStyles[tone];

    return (
        <div className={cn('flex gap-3 rounded-card border p-4', styles.container)}>
            <Icon className={cn('mt-0.5 size-5 shrink-0', styles.icon)} aria-hidden />
            <div className="space-y-1">
                <p className="font-semibold text-ink">{title}</p>
                <p className="text-sm text-muted">{message}</p>
            </div>
        </div>
    );
}

function StatusSummary({ status, tableName, tipe }: { status: OrderStatus; tableName: string; tipe: string }) {
    switch (status) {
        case 'open_bill':
            return (
                <Notice
                    icon={CheckCircle2}
                    tone="primary"
                    title="Bill terbuka"
                    message="Pesanan sudah diteruskan ke dapur. Pembayaran dilakukan di kasir setelah selesai makan."
                />
            );
        case 'dibayar':
            return (
                <Notice
                    icon={CheckCircle2}
                    tone="success"
                    title="Pembayaran diterima"
                    message="Pembayaran diterima. Pesanan Anda sedang diteruskan ke dapur."
                />
            );
        case 'diproses':
            return (
                <Notice
                    icon={CookingPot}
                    tone="primary"
                    title="Pesanan sedang diproses"
                    message="Dapur sedang menyiapkan pesanan Anda."
                />
            );
        case 'siap':
            return (
                <Notice
                    icon={Bell}
                    tone="success"
                    title="Pesanan siap"
                    message={
                        tipe === 'takeaway'
                            ? 'Pesanan siap. Silakan ambil di kasir.'
                            : `Pesanan siap, pelayan segera mengantar ke ${tableName}.`
                    }
                />
            );
        case 'diantar':
            return (
                <Notice
                    icon={CheckCircle2}
                    tone="success"
                    title={tipe === 'takeaway' ? 'Sudah diserahkan' : 'Sudah diantar'}
                    message={tipe === 'takeaway' ? 'Pesanan sudah diserahkan ke pelanggan.' : 'Sudah diantar ke meja.'}
                />
            );
        case 'kedaluwarsa':
            return (
                <Notice
                    icon={AlertTriangle}
                    tone="error"
                    title="Waktu pembayaran habis"
                    message="Waktu pembayaran habis. Silakan pesan lagi."
                />
            );
        case 'menunggu_pembayaran':
            return null;
    }
}

interface Props {
    tableName: string;
    orderCode: string;
    tipe: 'dine_in' | 'takeaway';
    namaPelanggan: string | null;
    status: OrderStatus;
    subtotal: number;
    pajak: number;
    service: number;
    total: number;
    pajakPersen: number;
    servicePersen: number;
    modePajak: 'ditambah' | 'termasuk';
    pelangganHp: string | null;
    pelangganEmail: string | null;
    expiresAt: number;
    items: OrderItem[];
    paymentStatus: string | null;
    paymentAmount: number;
    paymentFee: number | null;
    paymentLinkUrl: string | null;
    qrSvg: string | null;
}

function modifierLabel(modifier: OrderModifier): string {
    return modifier.hargaTambahan > 0
        ? `${modifier.namaOpsi} (+${formatRupiah(modifier.hargaTambahan)})`
        : modifier.namaOpsi;
}

export default function Show({
    tableName,
    orderCode,
    tipe,
    namaPelanggan,
    status: initialStatus,
    subtotal,
    pajak,
    service,
    total,
    pajakPersen,
    servicePersen,
    modePajak,
    pelangganHp,
    pelangganEmail,
    expiresAt,
    items,
    paymentStatus,
    paymentAmount,
    paymentFee,
    paymentLinkUrl,
    qrSvg,
}: Props) {
    const [status, setStatus] = useState<OrderStatus>(initialStatus);
    const [now, setNow] = useState(() => Date.now());
    const [cashAtCashier] = useState(
        () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('metode') === 'tunai',
    );
    const remaining = Math.max(0, Math.ceil((expiresAt * 1000 - now) / 1000));
    const displayStatus: OrderStatus = status === 'menunggu_pembayaran' && remaining === 0 ? 'kedaluwarsa' : status;

    useEffect(() => {
        const source = new EventSource(`/api/pesanan/${encodeURIComponent(orderCode)}/stream`);
        const handleStatus = (event: MessageEvent) => {
            const next = readStatus(event.data);

            if (next) {
                setStatus(next);
            }
        };

        source.addEventListener('status', handleStatus);

        return () => {
            source.removeEventListener('status', handleStatus);
            source.close();
        };
    }, [orderCode]);

    useEffect(() => {
        if (status !== 'menunggu_pembayaran') {
            return;
        }

        const timer = window.setInterval(() => setNow(Date.now()), 1000);

        return () => window.clearInterval(timer);
    }, [status]);

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow="Pembayaran"
                title="Pembayaran & Status Pesanan"
                description={`Kode pesanan ${orderCode} untuk ${tableName}${namaPelanggan ? ` (${namaPelanggan})` : ''}.`}
            />

            <Card>
                <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                            <p className="text-sm text-muted">Total pembayaran</p>
                            <p className="text-3xl font-bold text-ink">{formatRupiah(paymentAmount)}</p>
                            {paymentFee !== null && paymentFee > 0 && (
                                <p className="text-xs text-muted">Termasuk biaya layanan {formatRupiah(paymentFee)}.</p>
                            )}
                        </div>
                        <StatusBadge status={displayStatus} />
                    </div>
                </CardHeader>

                <CardContent>
                    {displayStatus === 'menunggu_pembayaran' ? (
                        cashAtCashier ? (
                            <Notice
                                icon={Wallet}
                                tone="primary"
                                title="Bayar tunai di kasir"
                                message="Pesanan sudah diterima. Silakan bayar tunai di kasir. Pesanan diteruskan ke dapur setelah pembayaran dikonfirmasi."
                            />
                        ) : (
                            <div className="grid gap-6 sm:grid-cols-[minmax(0,14rem)_1fr] sm:items-center">
                                {qrSvg ? (
                                    <div className="mx-auto aspect-square w-full max-w-56 rounded-card border border-line bg-surface p-4">
                                        <QrImage
                                            svg={qrSvg}
                                            label={`QR pembayaran ${orderCode}`}
                                            className="size-full object-contain"
                                        />
                                    </div>
                                ) : (
                                    <div className="mx-auto flex aspect-square w-full max-w-56 flex-col items-center justify-center gap-2 rounded-card border border-dashed border-error/30 bg-error/10 p-6 text-center">
                                        <AlertTriangle className="size-8 text-error" aria-hidden />
                                        <p className="text-sm font-semibold text-error-strong">QRIS belum tersedia</p>
                                        <p className="text-xs text-error-strong">
                                            QRIS belum bisa dibuat. Coba lagi dengan membuat pesanan baru.
                                        </p>
                                    </div>
                                )}

                                <div className="space-y-4">
                                    <div>
                                        <p className="text-sm text-muted">Nominal pembayaran</p>
                                        <p className="text-2xl font-bold text-ink">{formatRupiah(paymentAmount)}</p>
                                    </div>

                                    <div className="inline-flex items-center gap-2 rounded-button bg-primary-50 px-3 py-2 text-primary-800">
                                        <Clock className="size-4" aria-hidden />
                                        <span className="text-sm font-semibold">
                                            Sisa waktu {formatCountdown(remaining)}
                                        </span>
                                    </div>

                                    {qrSvg ? (
                                        <p className="text-sm text-muted">
                                            Scan QR ini dengan aplikasi bank atau dompet digital. Berlaku sampai{' '}
                                            {formatClock(expiresAt)}.
                                        </p>
                                    ) : (
                                        <p className="text-sm text-muted">
                                            {paymentStatus === 'gagal'
                                                ? 'QRIS belum bisa dibuat. Coba lagi dengan membuat pesanan baru.'
                                                : 'QR pembayaran belum tersedia. Muat ulang halaman atau coba lagi.'}
                                        </p>
                                    )}

                                    {paymentLinkUrl && (
                                        <a
                                            href={paymentLinkUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex min-h-11 items-center justify-center rounded-button bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
                                        >
                                            Bayar sekarang
                                        </a>
                                    )}
                                </div>
                            </div>
                        )
                    ) : (
                        <StatusSummary status={displayStatus} tableName={tableName} tipe={tipe} />
                    )}
                </CardContent>
            </Card>

            <details className="group overflow-hidden rounded-card border border-line bg-surface shadow-card" open>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset">
                    <div>
                        <p className="font-bold text-ink">Rincian pesanan</p>
                        <p className="text-sm text-muted">
                            Kode {orderCode}, {tableName}
                        </p>
                    </div>
                    <p className="text-lg font-bold text-primary-700">{formatRupiah(total)}</p>
                </summary>

                <div className="space-y-4 border-t border-line px-5 py-4">
                    <div className="space-y-3">
                        {items.map((item) => (
                            <div
                                key={item.id}
                                className="space-y-1 border-b border-line pb-3 last:border-b-0 last:pb-0"
                            >
                                <div className="flex items-start justify-between gap-4 text-sm">
                                    <div className="min-w-0">
                                        <p className="font-semibold text-ink">
                                            <span className="text-primary-700">{item.jumlah}x</span> {item.nama}
                                        </p>
                                        {item.modifiers.length > 0 && (
                                            <p className="text-xs text-muted">
                                                {item.modifiers.map(modifierLabel).join(', ')}
                                            </p>
                                        )}
                                        {item.catatan && <p className="text-xs text-muted">Catatan: {item.catatan}</p>}
                                    </div>
                                    <span className="shrink-0 font-semibold text-ink">
                                        {formatRupiah(item.harga * item.jumlah)}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>

                    <dl className="space-y-1.5 border-t border-line pt-3 text-sm">
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted">Subtotal</dt>
                            <dd className="font-semibold text-ink">{formatRupiah(subtotal)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted">
                                Pajak PB1 ({pajakPersen}%){modePajak === 'termasuk' && ' termasuk'}
                            </dt>
                            <dd className="font-semibold text-ink">{formatRupiah(pajak)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted">
                                Service charge ({servicePersen}%){modePajak === 'termasuk' && ' termasuk'}
                            </dt>
                            <dd className="font-semibold text-ink">{formatRupiah(service)}</dd>
                        </div>
                        <div className="flex justify-between gap-3 border-t border-line pt-2 text-base">
                            <dt className="font-bold text-ink">Total</dt>
                            <dd className="font-bold text-primary-700">{formatRupiah(total)}</dd>
                        </div>
                    </dl>
                </div>
            </details>

            {(pelangganHp || pelangganEmail) && (
                <Card>
                    <CardHeader>
                        <CardTitle>Info pelanggan</CardTitle>
                        <CardDescription>Disimpan untuk keperluan struk dan komunikasi pesanan.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 text-sm">
                        {pelangganHp && (
                            <p className="flex items-center gap-2 text-ink">
                                <Phone className="size-4 text-muted" aria-hidden />
                                {pelangganHp}
                            </p>
                        )}
                        {pelangganEmail && (
                            <p className="flex items-center gap-2 text-ink">
                                <Mail className="size-4 text-muted" aria-hidden />
                                {pelangganEmail}
                            </p>
                        )}
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
