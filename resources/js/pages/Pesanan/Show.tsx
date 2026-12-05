import { AlertTriangle, Bell, CheckCircle2, Clock, CookingPot, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';

import { PageHeader } from '../../components/PageHeader';
import { QrImage } from '../../components/QrImage';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/StatusBadge';
import type { OrderStatus } from '../../components/ui/StatusBadge';
import { cn } from '../../components/ui/cn';
import { formatRupiah } from '../../lib/format';

interface OrderItem {
    id: number;
    nama: string;
    harga: number;
    jumlah: number;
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

function StatusSummary({ status, tableName }: { status: OrderStatus; tableName: string }) {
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
                    message={`Pesanan siap, pelayan segera mengantar ke ${tableName}.`}
                />
            );
        case 'diantar':
            return <Notice icon={CheckCircle2} tone="success" title="Sudah diantar" message="Sudah diantar ke meja." />;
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
    status: OrderStatus;
    total: number;
    expiresAt: number;
    items: OrderItem[];
    paymentStatus: string | null;
    paymentAmount: number;
    paymentFee: number | null;
    paymentLinkUrl: string | null;
    qrSvg: string | null;
}

export default function Show({
    tableName,
    orderCode,
    status: initialStatus,
    total,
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
                description={`Kode pesanan ${orderCode} untuk ${tableName}.`}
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
                    ) : (
                        <StatusSummary status={displayStatus} tableName={tableName} />
                    )}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Rincian pesanan</CardTitle>
                    <CardDescription>
                        Kode {orderCode}, {tableName}
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    {items.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-4 text-sm">
                            <span className="text-muted">
                                {item.jumlah} x {item.nama}
                            </span>
                            <span className="font-semibold text-ink">{formatRupiah(item.harga * item.jumlah)}</span>
                        </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-line pt-3">
                        <span className="font-semibold text-ink">Subtotal pesanan</span>
                        <span className="font-bold text-primary-700">{formatRupiah(total)}</span>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
