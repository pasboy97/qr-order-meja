import { Printer, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { PageHeader } from '../components/PageHeader';
import { KasirWorkspace } from '../components/kasir/KasirWorkspace';
import { PrintReceipt, modifierLabel, paymentLabel } from '../components/kasir/PrintReceipt';
import type { ReceiptItem, ReceiptOrder } from '../components/kasir/PrintReceipt';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { StatusBadge } from '../components/ui/StatusBadge';
import type { OrderStatus } from '../components/ui/StatusBadge';
import { apiErrorMessage, apiRequest } from '../lib/api';
import { formatTime } from '../lib/datetime';
import { formatRupiah } from '../lib/format';
import type { StoreSettings } from '../lib/pricing';

interface Props {
    restaurantName: string;
    pengaturan: StoreSettings;
}

interface KasirOrder extends ReceiptOrder {
    id: number;
    status: OrderStatus;
    items: ReceiptItem[];
}

export default function Kasir({ restaurantName, pengaturan }: Props) {
    const [orders, setOrders] = useState<KasirOrder[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [processingId, setProcessingId] = useState<number | null>(null);
    const [receipt, setReceipt] = useState<KasirOrder | null>(null);

    const loadOrders = useCallback(async () => {
        try {
            const data = await apiRequest<KasirOrder[]>('/api/kasir/pesanan', { method: 'GET' });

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
    }, [loadOrders]);

    useEffect(() => {
        if (!receipt) {
            return;
        }

        const clearReceipt = () => setReceipt(null);
        const frame = window.requestAnimationFrame(() => window.print());

        window.addEventListener('afterprint', clearReceipt);

        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener('afterprint', clearReceipt);
        };
    }, [receipt]);

    async function confirmCash(order: KasirOrder) {
        setProcessingId(order.id);
        setError(null);

        try {
            await apiRequest(`/api/kasir/pesanan/${order.id}/tunai`, { method: 'POST' });
            await loadOrders();
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setProcessingId(null);
        }
    }

    const paidOrders = orders.filter((order) => order.paymentStatus === 'paid' || order.paymentStatus === 'tunai');
    const paidTotal = paidOrders.reduce((sum, order) => sum + order.total, 0);

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow="Kasir"
                title="Kasir"
                description="Pilih mode Open Bill, Take Away, atau Bayar di Tempat. Ringkasan harian ada di bawah alur transaksi."
            />

            <KasirWorkspace restaurantName={restaurantName} pengaturan={pengaturan} onChanged={loadOrders} />

            <div className="border-t border-line pt-5">
                <h2 className="text-xl font-bold">Pesanan hari ini</h2>
                <p className="text-sm text-muted">Ringkasan pembayaran dan daftar pesanan yang masuk hari ini.</p>
            </div>

            <section aria-label="Ringkasan hari ini" className="grid gap-4 sm:grid-cols-2">
                <Card>
                    <CardContent>
                        <p className="text-sm text-muted">Total pesanan dibayar</p>
                        <p className="mt-1 text-3xl font-bold text-ink">{paidOrders.length}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent>
                        <p className="text-sm text-muted">Total nominal</p>
                        <p className="mt-1 text-3xl font-bold text-primary-700">{formatRupiah(paidTotal)}</p>
                    </CardContent>
                </Card>
            </section>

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
                    <CardContent>
                        <p className="text-muted">Belum ada pesanan hari ini.</p>
                    </CardContent>
                </Card>
            ) : (
                <section aria-label="Daftar pesanan hari ini" className="space-y-3">
                    {orders.map((order) => (
                        <Card key={order.id}>
                            <CardHeader>
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                                            {order.code}
                                        </p>
                                        <CardTitle className="mt-1 text-lg">{order.table}</CardTitle>
                                        <div className="mt-1 flex flex-wrap items-center gap-2">
                                            <span className="inline-flex rounded-full bg-canvas px-2 py-0.5 text-xs font-semibold text-muted">
                                                {order.billId
                                                    ? 'Open Bill'
                                                    : order.tipe === 'takeaway'
                                                      ? 'Take Away'
                                                      : 'Di Tempat'}
                                            </span>
                                            {order.namaPelanggan && (
                                                <span className="text-xs font-semibold text-ink">
                                                    {order.namaPelanggan}
                                                </span>
                                            )}
                                        </div>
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
                                            <div className="flex justify-between gap-3">
                                                <span className="text-ink">
                                                    <span className="font-semibold text-primary-700">
                                                        {item.quantity}x
                                                    </span>{' '}
                                                    {item.name}
                                                </span>
                                                <span className="text-muted">
                                                    {formatRupiah(item.price * item.quantity)}
                                                </span>
                                            </div>
                                            {item.modifiers.length > 0 && (
                                                <p className="pl-5 text-xs font-medium text-primary-700">
                                                    {item.modifiers.map(modifierLabel).join(', ')}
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

                                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                                    <div>
                                        <p className="text-sm font-bold text-ink">{formatRupiah(order.total)}</p>
                                        <p className="text-xs text-muted">{paymentLabel(order)}</p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button variant="secondary" size="sm" onClick={() => setReceipt(order)}>
                                            <Printer className="size-4" aria-hidden />
                                            Cetak struk
                                        </Button>
                                        {order.status === 'menunggu_pembayaran' && (
                                            <Button
                                                size="sm"
                                                loading={processingId === order.id}
                                                onClick={() => void confirmCash(order)}
                                            >
                                                <Wallet className="size-4" aria-hidden />
                                                Konfirmasi Tunai
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </section>
            )}

            {receipt !== null &&
                createPortal(<PrintReceipt order={receipt} restaurantName={restaurantName} />, document.body)}
        </div>
    );
}
