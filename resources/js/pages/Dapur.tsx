import { AlertTriangle, ChefHat, CircleCheck, Clock3, Printer, Wifi, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { StatusBadge } from '../components/ui/StatusBadge';
import { cn } from '../components/ui/cn';
import { apiErrorMessage, apiRequest } from '../lib/api';
import { formatTime } from '../lib/datetime';
import { formatRupiah } from '../lib/format';

interface Props {
    restaurantName: string;
}

type KitchenStatus = 'open_bill' | 'dibayar' | 'diproses' | 'siap';

interface OrderModifier {
    namaGrup: string;
    namaOpsi: string;
    hargaTambahan: number;
}

interface OrderItem {
    name: string;
    price: number;
    quantity: number;
    catatan: string | null;
    modifiers: OrderModifier[];
}

interface KitchenOrder {
    id: number;
    code: string;
    table: string;
    tipe: 'dine_in' | 'takeaway';
    namaPelanggan: string | null;
    createdAt: number;
    status: KitchenStatus;
    total: number;
    printed: boolean;
    items: OrderItem[];
}

interface KitchenColumnDefinition {
    key: string;
    statuses: KitchenStatus[];
    title: string;
    hint: string;
    empty: string;
    emptyHint: string;
}

const columns: KitchenColumnDefinition[] = [
    {
        key: 'baru',
        statuses: ['open_bill', 'dibayar'],
        title: 'Baru',
        hint: 'Sudah dibayar atau open bill, menunggu dimasak.',
        empty: 'Belum ada pesanan masuk.',
        emptyHint: 'Pesanan muncul di sini setelah dibayar atau bill dibuka.',
    },
    {
        key: 'diproses',
        statuses: ['diproses'],
        title: 'Diproses',
        hint: 'Sedang dimasak di dapur.',
        empty: 'Tidak ada pesanan diproses.',
        emptyHint: 'Tekan "Mulai Proses" pada pesanan baru.',
    },
    {
        key: 'siap',
        statuses: ['siap'],
        title: 'Siap',
        hint: 'Menunggu diantar ke meja.',
        empty: 'Belum ada pesanan siap.',
        emptyHint: 'Tekan "Tandai Siap" setelah masakan selesai.',
    },
];

const nextStatus: Partial<Record<KitchenStatus, KitchenStatus>> = {
    open_bill: 'diproses',
    dibayar: 'diproses',
    diproses: 'siap',
};

function modifierLabel(modifier: OrderModifier): string {
    return modifier.hargaTambahan > 0
        ? `${modifier.namaOpsi} (+${formatRupiah(modifier.hargaTambahan)})`
        : modifier.namaOpsi;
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

interface OrderCardProps {
    order: KitchenOrder;
    highlighted: boolean;
    advancing: boolean;
    onAdvance: (id: number) => void;
    onPrint: (order: KitchenOrder) => void;
}

function KitchenOrderCard({ order, highlighted, advancing, onAdvance, onPrint }: OrderCardProps) {
    const next = nextStatus[order.status];
    const accent =
        order.status === 'siap'
            ? 'border-l-success'
            : order.status === 'diproses'
              ? 'border-l-brand-500'
              : 'border-l-warning';

    return (
        <Card className={cn('shrink-0 overflow-hidden border-l-4', accent, highlighted && 'ring-2 ring-brand-200')}>
            <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
                <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wide text-muted uppercase">{order.code}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <p className="text-lg font-bold text-ink">{order.table}</p>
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
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                        <Clock3 className="size-3.5" aria-hidden />
                        {formatTime(order.createdAt)}
                    </span>
                    <StatusBadge status={order.status} />
                </div>
            </div>

            <div className="space-y-2 px-4 py-3">
                <ul className="space-y-2 text-sm">
                    {order.items.map((item, index) => (
                        <li key={`${item.name}-${index}`} className="space-y-0.5">
                            <div className="flex justify-between gap-3">
                                <span className="text-ink">
                                    <span className="font-semibold text-primary-700">{item.quantity}x</span> {item.name}
                                </span>
                            </div>
                            {item.modifiers.length > 0 && (
                                <p className="pl-5 text-xs font-medium text-primary-700">
                                    {item.modifiers.map(modifierLabel).join(', ')}
                                </p>
                            )}
                            {item.catatan && (
                                <p className="pl-5 text-xs text-warning-strong">Catatan: {item.catatan}</p>
                            )}
                        </li>
                    ))}
                </ul>
                <div className="flex justify-between gap-3 border-t border-line pt-2 text-sm font-bold text-ink">
                    <span>Total</span>
                    <span>{formatRupiah(order.total)}</span>
                </div>
            </div>

            <div className="flex items-center gap-2 border-t border-line bg-gray-50/60 px-4 py-3">
                <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Cetak tiket ${order.code}`}
                    onClick={() => onPrint(order)}
                >
                    <Printer className="size-4" aria-hidden />
                    Cetak
                </Button>
                {next ? (
                    <Button size="sm" className="flex-1" loading={advancing} onClick={() => onAdvance(order.id)}>
                        {next === 'diproses' ? 'Mulai Proses' : 'Tandai Siap'}
                    </Button>
                ) : (
                    <p className="flex flex-1 items-center justify-end gap-1.5 text-sm font-semibold text-success-strong">
                        <CircleCheck className="size-4" aria-hidden />
                        Menunggu diantar
                    </p>
                )}
            </div>
        </Card>
    );
}

interface KitchenColumnProps {
    column: KitchenColumnDefinition;
    orders: KitchenOrder[];
    recentId: number | null;
    advancingId: number | null;
    onAdvance: (id: number) => void;
    onPrint: (order: KitchenOrder) => void;
}

function KitchenColumn({ column, orders, recentId, advancingId, onAdvance, onPrint }: KitchenColumnProps) {
    const countClass =
        column.key === 'baru'
            ? 'bg-warning/10 text-warning-strong'
            : column.key === 'diproses'
              ? 'bg-brand-50 text-brand-700'
              : 'bg-success/10 text-success-strong';

    return (
        <section
            aria-labelledby={`kolom-${column.key}`}
            className="flex min-h-[18rem] min-w-0 flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card md:min-h-0"
        >
            <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
                <div>
                    <h2 id={`kolom-${column.key}`} className="text-base font-extrabold">
                        {column.title}
                    </h2>
                    <p className="text-[11px] text-muted">{column.hint}</p>
                </div>
                <span
                    aria-label={`${orders.length} pesanan`}
                    className={cn(
                        'inline-flex min-w-8 items-center justify-center rounded-full px-2 py-1 text-sm font-extrabold',
                        countClass,
                    )}
                >
                    {orders.length}
                </span>
            </header>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3">
                {orders.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-1.5 rounded-card border border-dashed border-line px-4 py-8 text-center">
                        <ChefHat className="size-6 text-muted/60" aria-hidden />
                        <p className="text-sm font-semibold text-ink">{column.empty}</p>
                        <p className="max-w-56 text-xs text-muted">{column.emptyHint}</p>
                    </div>
                ) : (
                    orders.map((order) => (
                        <KitchenOrderCard
                            key={order.id}
                            order={order}
                            highlighted={order.id === recentId}
                            advancing={order.id === advancingId}
                            onAdvance={onAdvance}
                            onPrint={onPrint}
                        />
                    ))
                )}
            </div>
        </section>
    );
}

function PrintTicket({ order, restaurantName }: { order: KitchenOrder; restaurantName: string }) {
    return (
        <article className="print-ticket" aria-hidden="true">
            <header className="print-ticket-header">
                <p className="print-ticket-restaurant">{restaurantName}</p>
                <p className="print-ticket-label">TIKET DAPUR</p>
            </header>

            <div className="print-ticket-meta">
                <p>
                    <span>Kode</span>
                    <span>{order.code}</span>
                </p>
                <p>
                    <span>{order.tipe === 'takeaway' ? 'Lokasi' : 'Meja'}</span>
                    <span>{order.table}</span>
                </p>
                <p>
                    <span>Tipe</span>
                    <span>{order.tipe === 'takeaway' ? 'Take Away' : 'Di Tempat'}</span>
                </p>
                {order.namaPelanggan && (
                    <p>
                        <span>Pelanggan</span>
                        <span>{order.namaPelanggan}</span>
                    </p>
                )}
                <p>
                    <span>Jam pesan</span>
                    <span>{formatTime(order.createdAt)}</span>
                </p>
            </div>

            <ul className="print-ticket-items">
                {order.items.map((item, index) => (
                    <li key={`${item.name}-${index}`}>
                        <span>
                            {item.quantity}x {item.name}
                            {item.modifiers.length > 0 && (
                                <span className="print-ticket-modifier">
                                    {item.modifiers.map(modifierLabel).join(', ')}
                                </span>
                            )}
                            {item.catatan && <span className="print-ticket-modifier">Catatan: {item.catatan}</span>}
                        </span>
                        <span>{formatRupiah(item.price * item.quantity)}</span>
                    </li>
                ))}
            </ul>

            <p className="print-ticket-total">
                <span>Total</span>
                <span>{formatRupiah(order.total)}</span>
            </p>
            <p className="print-ticket-footer">
                {order.status === 'open_bill'
                    ? 'Open bill. Proses sesuai urutan masuk.'
                    : 'Sudah dibayar. Proses sesuai urutan masuk.'}
            </p>
        </article>
    );
}

export default function Dapur({ restaurantName }: Props) {
    const [orders, setOrders] = useState<KitchenOrder[]>([]);
    const [recentId, setRecentId] = useState<number | null>(null);
    const [printQueue, setPrintQueue] = useState<KitchenOrder[]>([]);
    const [online, setOnline] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [advancingId, setAdvancingId] = useState<number | null>(null);
    const claimedIds = useRef<Set<number>>(new Set());
    const claimingIds = useRef<Set<number>>(new Set());

    const claimPrint = useCallback(async (order: KitchenOrder) => {
        if (claimedIds.current.has(order.id) || claimingIds.current.has(order.id)) {
            return;
        }

        claimingIds.current.add(order.id);

        try {
            const result = await apiRequest<{ print: boolean }>(`/api/dapur/pesanan/${order.id}/cetak`, {
                method: 'POST',
            });

            claimedIds.current.add(order.id);

            if (result.print) {
                setPrintQueue((current) =>
                    current.some((queued) => queued.id === order.id) ? current : [...current, order],
                );
            }
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            claimingIds.current.delete(order.id);
        }
    }, []);

    const loadOrders = useCallback(async () => {
        try {
            const data = await apiRequest<KitchenOrder[]>('/api/dapur/pesanan', { method: 'GET' });

            setOrders(data);
            setError(null);

            for (const order of data) {
                if (!order.printed) {
                    void claimPrint(order);
                }
            }
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setLoading(false);
        }
    }, [claimPrint]);

    useEffect(() => {
        void loadOrders();

        const source = new EventSource('/api/dapur/stream');
        const refresh = () => {
            setOnline(true);
            void loadOrders();
        };

        source.onopen = refresh;
        source.onerror = () => setOnline(false);
        source.addEventListener('pesanan_baru', refresh);
        source.addEventListener('status_berubah', refresh);
        source.addEventListener('terhubung', () => setOnline(true));
        source.addEventListener('ping', () => setOnline(true));

        return () => source.close();
    }, [loadOrders]);

    useEffect(() => {
        if (!recentId) {
            return;
        }

        const timer = window.setTimeout(() => setRecentId(null), 700);

        return () => window.clearTimeout(timer);
    }, [recentId]);

    const ticketOrder = printQueue[0] ?? null;

    useEffect(() => {
        if (!ticketOrder) {
            return;
        }

        const clearTicket = () => setPrintQueue((current) => current.slice(1));
        const frame = window.requestAnimationFrame(() => window.print());

        window.addEventListener('afterprint', clearTicket);

        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener('afterprint', clearTicket);
        };
    }, [ticketOrder]);

    async function advanceOrder(id: number) {
        const order = orders.find((candidate) => candidate.id === id);
        const next = order ? nextStatus[order.status] : undefined;

        if (!order || !next) {
            return;
        }

        setAdvancingId(id);
        setError(null);

        try {
            await apiRequest(`/api/dapur/pesanan/${id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status: next }),
            });
            setRecentId(id);
            await loadOrders();
        } catch (failure) {
            setError(apiErrorMessage(failure));
            await loadOrders();
        } finally {
            setAdvancingId(null);
        }
    }

    function enqueuePrint(order: KitchenOrder) {
        setPrintQueue((current) => (current.some((queued) => queued.id === order.id) ? current : [...current, order]));
    }

    const groupedOrders = columns.map((column) => ({
        column,
        orders: orders.filter((order) => column.statuses.includes(order.status)),
    }));
    const countFor = (key: string) => groupedOrders.find((group) => group.column.key === key)?.orders.length ?? 0;

    return (
        <div className="flex h-full min-h-0 flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-600">Dapur</p>
                    <h1 className="text-2xl font-extrabold text-gray-900">Layar Dapur</h1>
                    <p className="mt-1 max-w-2xl text-sm text-gray-500">
                        Pesanan yang sudah dibayar atau open bill masuk ke kolom Baru. Klik Cetak untuk tiket kertas
                        80mm.
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-gray-600 shadow-card">
                            {orders.length} pesanan aktif
                        </span>
                        <span className="rounded-full bg-warning/10 px-3 py-1.5 text-xs font-bold text-warning-strong">
                            {countFor('baru')} baru
                        </span>
                        <span className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700">
                            {countFor('diproses')} diproses
                        </span>
                        <span className="rounded-full bg-success/10 px-3 py-1.5 text-xs font-bold text-success-strong">
                            {countFor('siap')} siap
                        </span>
                    </div>
                </div>
                <ConnectionBadge online={online} />
            </div>

            {!online && (
                <div
                    role="alert"
                    className="flex items-start gap-2 rounded-button border border-error/30 bg-error/10 px-4 py-3 text-sm text-error-strong"
                >
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <p>Koneksi terputus. Layar mencoba menyambung ulang dan memuat data terbaru saat tersambung.</p>
                </div>
            )}

            {error && (
                <div
                    role="alert"
                    className="rounded-button border border-error/30 bg-error/10 px-4 py-3 text-sm text-error-strong"
                >
                    {error}
                </div>
            )}

            {loading && <p className="text-sm text-muted">Memuat pesanan...</p>}

            <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-3">
                {groupedOrders.map(({ column, orders: columnOrders }) => (
                    <KitchenColumn
                        key={column.key}
                        column={column}
                        orders={columnOrders}
                        recentId={recentId}
                        advancingId={advancingId}
                        onAdvance={advanceOrder}
                        onPrint={enqueuePrint}
                    />
                ))}
            </div>

            {ticketOrder !== null &&
                createPortal(<PrintTicket order={ticketOrder} restaurantName={restaurantName} />, document.body)}
        </div>
    );
}
