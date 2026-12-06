import { router } from '@inertiajs/react';
import { Minus, Pencil, Plus, QrCode, Trash2, Wallet, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { cn } from '../ui/cn';
import { ApiError, apiErrorMessage, apiRequest } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { hitungBiaya } from '../../lib/pricing';
import type { StoreSettings } from '../../lib/pricing';
import { useCart } from '../../contexts/CartContext';
import type { CartLine } from '../../contexts/CartContext';
import { MenuPhoto } from './MenuPhoto';
import type { MenuForOrder } from './MenuCustomizer';

type PaymentMethod = 'tunai' | 'qris';

interface CheckoutSheetProps {
    tableName: string;
    tableToken: string;
    menus: MenuForOrder[];
    settings: StoreSettings;
    onClose: () => void;
    onEditLine: (line: CartLine, menu: MenuForOrder) => void;
}

function modifierText(line: CartLine): string {
    return line.modifiers
        .map((modifier) =>
            modifier.hargaTambahan > 0
                ? `${modifier.namaOpsi} (+${formatRupiah(modifier.hargaTambahan)})`
                : modifier.namaOpsi,
        )
        .join(', ');
}

function unitPrice(menu: MenuForOrder, line: CartLine): number {
    return menu.harga + line.modifiers.reduce((sum, modifier) => sum + modifier.hargaTambahan, 0);
}

function isOrderResponse(value: unknown): value is { kode: string } {
    return (
        typeof value === 'object' &&
        value !== null &&
        'kode' in value &&
        typeof value.kode === 'string' &&
        value.kode.length > 0
    );
}

export function CheckoutSheet({ tableName, tableToken, menus, settings, onClose, onEditLine }: CheckoutSheetProps) {
    const cart = useCart();
    const [customerName, setCustomerName] = useState('');
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('qris');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [onClose]);

    const cartItems = useMemo(
        () =>
            cart.lines.flatMap((line) => {
                const menu = menus.find((candidate) => candidate.id === line.menuId);

                return menu ? [{ line, menu }] : [];
            }),
        [cart.lines, menus],
    );

    const subtotal = cartItems.reduce((sum, { line, menu }) => sum + unitPrice(menu, line) * line.quantity, 0);
    const biaya = hitungBiaya(subtotal, settings);

    async function submitOrder() {
        if (cartItems.length === 0) {
            return;
        }

        setSubmitting(true);
        setError(null);

        try {
            const payload = await apiRequest<unknown>('/api/pesanan', {
                method: 'POST',
                body: JSON.stringify({
                    tokenMeja: tableToken,
                    items: cartItems.map(({ line }) => ({
                        menuId: line.menuId,
                        jumlah: line.quantity,
                        opsiModifierIds: line.modifiers.map((modifier) => modifier.opsiId),
                        catatan: line.catatan || null,
                    })),
                    namaPelanggan: customerName.trim() || null,
                    metode: paymentMethod,
                }),
            });

            if (!isOrderResponse(payload)) {
                throw new ApiError('Pesanan dibuat, tetapi kode pesanan tidak diterima. Muat ulang halaman ini.');
            }

            cart.clearCart();
            const target = `/pesanan/${encodeURIComponent(payload.kode)}`;
            router.visit(paymentMethod === 'tunai' ? `${target}?metode=tunai` : target);
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setSubmitting(false);
        }
    }

    return createPortal(
        <div
            role="presentation"
            className="fixed inset-0 z-40 flex items-end justify-center bg-gray-900/50 p-0 sm:items-center sm:p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                    onClose();
                }
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="checkout-title"
                className="flex max-h-[94vh] w-full max-w-[480px] flex-col overflow-hidden rounded-t-2xl border border-gray-200 bg-white shadow-2xl sm:rounded-2xl"
            >
                <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">Keranjang</p>
                        <h2 id="checkout-title" className="text-lg font-extrabold text-gray-900">
                            Pesanan {tableName}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup checkout"
                        className="grid size-10 place-items-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                        <X className="size-5" aria-hidden />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4">
                    {cartItems.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-10 text-center">
                            <p className="font-bold text-gray-900">Keranjang masih kosong.</p>
                            <p className="mt-1 text-sm text-gray-500">Pilih menu dulu sebelum checkout.</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <section aria-label="Item pesanan" className="space-y-2.5">
                                {cartItems.map(({ line, menu }) => (
                                    <div key={line.key} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                                        <div className="flex gap-3">
                                            <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-gray-200">
                                                <MenuPhoto
                                                    src={menu.fotoUrl ?? menu.gambarUrl}
                                                    alt={menu.nama}
                                                    className="size-full"
                                                    iconClassName="size-4"
                                                />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-bold text-gray-900">{menu.nama}</p>
                                                        {line.modifiers.length > 0 && (
                                                            <p className="text-[11px] font-semibold text-brand-700">
                                                                {modifierText(line)}
                                                            </p>
                                                        )}
                                                        {line.catatan && (
                                                            <p className="text-[11px] text-warning-strong">
                                                                Catatan: {line.catatan}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <p className="shrink-0 text-sm font-extrabold text-gray-900">
                                                        {formatRupiah(unitPrice(menu, line) * line.quantity)}
                                                    </p>
                                                </div>

                                                <div className="mt-2 flex items-center justify-between gap-2">
                                                    <div className="inline-flex items-center rounded-lg border border-gray-200 bg-white">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                cart.setQuantity(line.key, line.quantity - 1)
                                                            }
                                                            aria-label={`Kurangi jumlah ${menu.nama}`}
                                                            className="grid size-10 place-items-center rounded-l-lg text-gray-500 hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-inset"
                                                        >
                                                            <Minus className="size-3.5" aria-hidden />
                                                        </button>
                                                        <span className="min-w-7 text-center text-xs font-bold tabular-nums text-gray-900">
                                                            {line.quantity}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                cart.setQuantity(line.key, line.quantity + 1)
                                                            }
                                                            disabled={line.quantity >= 20}
                                                            aria-label={`Tambah jumlah ${menu.nama}`}
                                                            className="grid size-10 place-items-center rounded-r-lg text-gray-500 hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-gray-300"
                                                        >
                                                            <Plus className="size-3.5" aria-hidden />
                                                        </button>
                                                    </div>

                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => onEditLine(line, menu)}
                                                            className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                                        >
                                                            <Pencil className="size-3" aria-hidden />
                                                            Ubah
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => cart.removeLine(line.key)}
                                                            aria-label={`Hapus ${menu.nama}`}
                                                            className="grid size-10 place-items-center rounded-lg text-gray-400 hover:bg-error/10 hover:text-error-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                                                        >
                                                            <Trash2 className="size-3.5" aria-hidden />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </section>

                            <Input
                                label="Nama pelanggan"
                                value={customerName}
                                onChange={(event) => setCustomerName(event.target.value)}
                                maxLength={100}
                                placeholder="Contoh: Azar"
                                hint="Opsional. Membantu kasir mengenali pesanan."
                            />

                            <section aria-labelledby="metode-pembayaran-title" className="space-y-2">
                                <div>
                                    <h3 id="metode-pembayaran-title" className="text-sm font-bold text-gray-900">
                                        Metode pembayaran
                                    </h3>
                                    <p className="text-[11px] text-gray-500">
                                        Tunai dibayar di kasir, QRIS dibayar langsung dari HP.
                                    </p>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        aria-pressed={paymentMethod === 'tunai'}
                                        onClick={() => setPaymentMethod('tunai')}
                                        className={cn(
                                            'flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                                            paymentMethod === 'tunai'
                                                ? 'border-brand-600 bg-brand-50 text-brand-700'
                                                : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50',
                                        )}
                                    >
                                        <Wallet className="size-4" aria-hidden />
                                        Tunai di Kasir
                                    </button>
                                    <button
                                        type="button"
                                        aria-pressed={paymentMethod === 'qris'}
                                        onClick={() => setPaymentMethod('qris')}
                                        className={cn(
                                            'flex min-h-11 items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                                            paymentMethod === 'qris'
                                                ? 'border-brand-600 bg-brand-50 text-brand-700'
                                                : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50',
                                        )}
                                    >
                                        <QrCode className="size-4" aria-hidden />
                                        QRIS
                                    </button>
                                </div>
                            </section>

                            <section
                                aria-labelledby="rincian-biaya-title"
                                className="rounded-xl border border-gray-200 bg-gray-50 p-3"
                            >
                                <h3 id="rincian-biaya-title" className="text-sm font-bold text-gray-900">
                                    Rincian biaya
                                </h3>
                                <dl className="mt-2 space-y-1.5 text-xs">
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-gray-500">Subtotal</dt>
                                        <dd className="font-semibold text-gray-900">{formatRupiah(biaya.subtotal)}</dd>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-gray-500">
                                            Pajak PB1 ({biaya.pajakPersen}%)
                                            {biaya.modePajak === 'termasuk' && ' termasuk'}
                                        </dt>
                                        <dd className="font-semibold text-gray-900">{formatRupiah(biaya.pajak)}</dd>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-gray-500">
                                            Service charge ({biaya.servicePersen}%)
                                            {biaya.modePajak === 'termasuk' && ' termasuk'}
                                        </dt>
                                        <dd className="font-semibold text-gray-900">{formatRupiah(biaya.service)}</dd>
                                    </div>
                                    <div className="flex justify-between gap-3 border-t border-gray-200 pt-2 text-base">
                                        <dt className="font-extrabold text-gray-900">Total</dt>
                                        <dd className="font-extrabold text-brand-700">{formatRupiah(biaya.total)}</dd>
                                    </div>
                                </dl>
                            </section>

                            {error && (
                                <p
                                    role="alert"
                                    className="rounded-xl border border-error/20 bg-error/10 px-3 py-2 text-sm font-medium text-error-strong"
                                >
                                    {error}
                                </p>
                            )}
                        </div>
                    )}
                </div>

                <div className="border-t border-gray-200 bg-white p-4">
                    {cartItems.length === 0 ? (
                        <Button type="button" variant="secondary" fullWidth onClick={onClose}>
                            Kembali ke menu
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            variant="customer"
                            size="lg"
                            fullWidth
                            loading={submitting}
                            onClick={() => void submitOrder()}
                        >
                            Kirim Pesanan & Bayar - {formatRupiah(biaya.total)}
                        </Button>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
}
