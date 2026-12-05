import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { KasirWorkspace } from '../components/kasir/KasirWorkspace';
import type { KasirOrder } from '../components/kasir/KasirWorkspace';
import { PrintReceipt } from '../components/kasir/PrintReceipt';
import { apiErrorMessage, apiRequest } from '../lib/api';
import type { StoreSettings } from '../lib/pricing';

interface Props {
    restaurantName: string;
    stafEmail: string | null;
    pengaturan: StoreSettings;
}

export default function Kasir({ restaurantName, stafEmail, pengaturan }: Props) {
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

    return (
        <>
            <KasirWorkspace
                restaurantName={restaurantName}
                stafEmail={stafEmail}
                pengaturan={pengaturan}
                orders={orders}
                ordersLoading={loading}
                ordersError={error}
                processingId={processingId}
                onConfirmCash={confirmCash}
                onPrint={setReceipt}
                onChanged={loadOrders}
            />

            {receipt !== null &&
                createPortal(<PrintReceipt order={receipt} restaurantName={restaurantName} />, document.body)}
        </>
    );
}
