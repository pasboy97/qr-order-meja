import { Check, HandPlatter, Wifi, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { StatusBadge } from '../components/ui/StatusBadge';
import { cn } from '../components/ui/cn';
import { apiErrorMessage, apiRequest } from '../lib/api';
import { formatTime } from '../lib/datetime';
import { formatRupiah } from '../lib/format';

interface DeliveryModifier {
    namaGrup: string;
    namaOpsi: string;
    hargaTambahan: number;
}

interface DeliveryItem {
    name: string;
    price: number;
    quantity: number;
    catatan: string | null;
    modifiers: DeliveryModifier[];
}

interface DeliveryOrder {
    id: number;
    code: string;
    table: string;
    tipe: 'dine_in' | 'takeaway';
    namaPelanggan: string | null;
    createdAt: number;
    status: 'siap';
    total: number;
    items: DeliveryItem[];
}

function ConnectionBadge({ online }: { online: boolean }) {
    return (
        <span
            role="status"
            aria-live="polite"
            className={cn(
                'inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm font-semibold',
                online
                    ? 'border-success/30 bg-success/10 text-success-strong'
                    : 'border-error/30 bg-error/10 text-error-strong',
            )}
        >
            {online ? <Wifi className="size-4" aria-hidden /> : <WifiOff className="size-4" aria-hidden />}
            {online ? 'Terhubung' : 'Terputus, menyambung ulang'}
        </span>
    );
}

export default function Antar() {
    const [orders, setOrders] = useState<DeliveryOrder[]>([]);
    const [online, setOnline] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [deliveringId, setDeliveringId] = useState<number | null>(null);

    const loadOrders = useCallback(async () => {
        try {
            const data = await apiRequest<DeliveryOrder[]>('/api/antar/pesanan', { method: 'GET' });

            setOrders(data);
            setError(null);
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadOrders();

        const source = new EventSource('/api/antar/stream');
        const refresh = () => {
            setOnline(true);
            void loadOrders();
        };

        source.onopen = refresh;
        source.onerror = () => setOnline(false);
        source.addEventListener('pesanan_baru', refresh);
        source.addEventListener('status_berubah', refresh);
        source.addEventListener('ping', () => setOnline(true));

        return () => source.close();
    }, [loadOrders]);

    async function deliver(order: DeliveryOrder) {
        setDeliveringId(order.id);
        setError(null);

        try {
            await apiRequest(`/api/antar/pesanan/${order.id}/diantar`, { method: 'POST' });
            await loadOrders();
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setDeliveringId(null);
        }
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <PageHeader
                    eyebrow="Antar"
                    title="Antar Pesanan"
                    description="Pesanan yang sudah siap di dapur untuk diantar ke meja atau diserahkan sebagai take away."
                />
                <ConnectionBadge online={online} />
            </div>

            {error && (
                <div
                    role="alert"
                    className="rounded-button border border-error/30 bg-error/10 px-4 py-3 text-sm text-error-strong"
                >
                    {error}
                </div>
            )}

            {loading ? (
                <p className="text-sm text-muted">Memuat pesanan...</p>
            ) : orders.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                        <span className="grid size-12 place-items-center rounded-full bg-brand-50 text-brand-600">
                            <HandPlatter className="size-6" aria-hidden />
                        </span>
                        <p className="mt-3 text-sm font-bold text-gray-900">Belum ada pesanan siap diantar.</p>
                        <p className="mt-1 text-xs text-gray-500">Pesanan muncul setelah dapur menandainya siap.</p>
                    </CardContent>
                </Card>
            ) : (
                <section aria-label="Pesanan siap diantar" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {orders.map((order) => (
                        <Card key={order.id} className="overflow-hidden border-l-4 border-l-success">
                            <CardHeader>
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                                            {order.code}
                                        </p>
                                        <div className="mt-1 flex flex-wrap items-center gap-2">
                                            <CardTitle className="text-lg">{order.table}</CardTitle>
                                            {order.tipe === 'takeaway' && (
                                                <span className="rounded-full bg-primary-600 px-2 py-0.5 text-[11px] font-bold tracking-wide text-white">
                                                    TAKE AWAY
                                                </span>
                                            )}
                                        </div>
                                        {order.namaPelanggan && (
                                            <p className="mt-0.5 text-xs font-semibold text-primary-700">
                                                Pelanggan: {order.namaPelanggan}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex flex-col items-end gap-1.5">
                                        <span className="text-xs font-semibold text-muted">
                                            {formatTime(order.createdAt)}
                                        </span>
                                        <StatusBadge status={order.status} />
                                    </div>
                                </div>
                            </CardHeader>

                            <CardContent className="space-y-3">
                                <ul className="space-y-1 text-sm">
                                    {order.items.map((item, index) => (
                                        <li key={`${item.name}-${index}`} className="space-y-0.5">
                                            <span className="text-ink">
                                                <span className="font-semibold text-primary-700">{item.quantity}x</span>{' '}
                                                {item.name}
                                            </span>
                                            {item.modifiers.length > 0 && (
                                                <p className="pl-5 text-xs font-medium text-primary-700">
                                                    {item.modifiers
                                                        .map((modifier) =>
                                                            modifier.hargaTambahan > 0
                                                                ? `${modifier.namaOpsi} (+${formatRupiah(modifier.hargaTambahan)})`
                                                                : modifier.namaOpsi,
                                                        )
                                                        .join(', ')}
                                                </p>
                                            )}
                                            {item.catatan && (
                                                <p className="pl-5 text-xs text-warning-strong">
                                                    Catatan: {item.catatan}
                                                </p>
                                            )}
                                        </li>
                                    ))}
                                </ul>

                                <Button
                                    size="sm"
                                    fullWidth
                                    loading={deliveringId === order.id}
                                    onClick={() => void deliver(order)}
                                >
                                    <Check className="size-4" aria-hidden />
                                    Sudah Diantar
                                </Button>
                            </CardContent>
                        </Card>
                    ))}
                </section>
            )}

            {orders.length > 0 && (
                <p className="flex items-center gap-2 text-xs text-muted">
                    <HandPlatter className="size-4" aria-hidden />
                    Setelah ditandai, pesanan hilang dari layar dapur.
                </p>
            )}
        </div>
    );
}
