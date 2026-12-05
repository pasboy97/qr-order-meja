import { router } from '@inertiajs/react';
import { ImageOff, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { apiErrorMessage, apiRequest } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { hitungBiaya } from '../../lib/pricing';
import type { StoreSettings } from '../../lib/pricing';
import { useCart } from '../../contexts/CartContext';
import type { CartLine } from '../../contexts/CartContext';
import type { MenuForOrder } from './MenuCustomizer';

interface CheckoutSheetProps {
    tableName: string;
    tableToken: string;
    menus: MenuForOrder[];
    settings: StoreSettings;
    onClose: () => void;
    onEditLine: (line: CartLine, menu: MenuForOrder) => void;
    onOpenMenu: (menu: MenuForOrder) => void;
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

export function CheckoutSheet({
    tableName,
    tableToken,
    menus,
    settings,
    onClose,
    onEditLine,
    onOpenMenu,
}: CheckoutSheetProps) {
    const cart = useCart();
    const [customerPhone, setCustomerPhone] = useState('');
    const [customerEmail, setCustomerEmail] = useState('');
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

    const upsell = useMemo(() => {
        const cartMenuIds = new Set(cart.lines.map((line) => line.menuId));
        const cartCategories = new Set(cartItems.map(({ menu }) => menu.kategori));

        return menus
            .filter((menu) => menu.tersedia && !cartMenuIds.has(menu.id))
            .sort((left, right) => {
                const leftSame = cartCategories.has(left.kategori) ? 1 : 0;
                const rightSame = cartCategories.has(right.kategori) ? 1 : 0;

                return rightSame - leftSame || right.terjual - left.terjual;
            })
            .slice(0, 4);
    }, [cart.lines, cartItems, menus]);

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
                    pelangganHp: customerPhone.trim() || null,
                    pelangganEmail: customerEmail.trim() || null,
                }),
            });

            if (!isOrderResponse(payload)) {
                throw new Error('Pesanan dibuat, tetapi kode pesanan tidak diterima. Muat ulang halaman ini.');
            }

            cart.clearCart();
            router.visit(`/pesanan/${encodeURIComponent(payload.kode)}`);
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setSubmitting(false);
        }
    }

    return createPortal(
        <div
            role="presentation"
            className="fixed inset-0 z-40 flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-4"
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
                className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-card border border-line bg-surface shadow-card sm:rounded-card"
            >
                <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                    <div>
                        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Checkout</p>
                        <h2 id="checkout-title" className="text-lg font-bold text-ink">
                            Pesanan {tableName}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup checkout"
                        className="grid size-11 place-items-center rounded-button text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                    >
                        <X className="size-5" aria-hidden />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4">
                    {cartItems.length === 0 ? (
                        <div className="rounded-card border border-dashed border-line bg-canvas px-4 py-10 text-center">
                            <p className="font-semibold text-ink">Keranjang masih kosong.</p>
                            <p className="mt-1 text-sm text-muted">Pilih menu dulu sebelum checkout.</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <section aria-label="Item pesanan" className="space-y-3">
                                {cartItems.map(({ line, menu }) => (
                                    <div
                                        key={line.key}
                                        className="flex gap-3 rounded-card border border-line bg-surface p-3"
                                    >
                                        <div className="size-16 shrink-0 overflow-hidden rounded-button bg-canvas">
                                            {menu.fotoUrl || menu.gambarUrl ? (
                                                <img
                                                    src={menu.fotoUrl ?? menu.gambarUrl ?? ''}
                                                    alt={menu.nama}
                                                    className="size-full object-cover"
                                                />
                                            ) : (
                                                <div className="grid size-full place-items-center text-muted">
                                                    <ImageOff className="size-5" aria-hidden />
                                                </div>
                                            )}
                                        </div>

                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-ink">{menu.nama}</p>
                                                    {line.modifiers.length > 0 && (
                                                        <p className="text-xs text-muted">{modifierText(line)}</p>
                                                    )}
                                                    {line.catatan && (
                                                        <p className="text-xs text-muted">Catatan: {line.catatan}</p>
                                                    )}
                                                </div>
                                                <p className="shrink-0 text-sm font-bold text-ink">
                                                    {formatRupiah(unitPrice(menu, line) * line.quantity)}
                                                </p>
                                            </div>

                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                                <div className="inline-flex items-center rounded-button border border-line">
                                                    <button
                                                        type="button"
                                                        onClick={() => cart.setQuantity(line.key, line.quantity - 1)}
                                                        aria-label={`Kurangi jumlah ${menu.nama}`}
                                                        className="grid size-9 place-items-center rounded-l-button text-muted hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-inset"
                                                    >
                                                        <Minus className="size-4" aria-hidden />
                                                    </button>
                                                    <span className="min-w-8 text-center text-sm font-bold tabular-nums text-ink">
                                                        {line.quantity}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => cart.setQuantity(line.key, line.quantity + 1)}
                                                        disabled={line.quantity >= 20}
                                                        aria-label={`Tambah jumlah ${menu.nama}`}
                                                        className="grid size-9 place-items-center rounded-r-button text-muted hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-muted/40"
                                                    >
                                                        <Plus className="size-4" aria-hidden />
                                                    </button>
                                                </div>

                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => onEditLine(line, menu)}
                                                        className="inline-flex min-h-9 items-center gap-1 rounded-button px-2 text-xs font-semibold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                                                    >
                                                        <Pencil className="size-3.5" aria-hidden />
                                                        Ubah
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => cart.removeLine(line.key)}
                                                        aria-label={`Hapus ${menu.nama}`}
                                                        className="grid size-9 place-items-center rounded-button text-muted hover:bg-error/10 hover:text-error-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                                                    >
                                                        <Trash2 className="size-4" aria-hidden />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </section>

                            {upsell.length > 0 && (
                                <section aria-labelledby="menu-terkait-title" className="space-y-2">
                                    <div>
                                        <h3 id="menu-terkait-title" className="font-bold text-ink">
                                            Menu terkait
                                        </h3>
                                        <p className="text-xs text-muted">Sering dipesan bersama menu di keranjang.</p>
                                    </div>
                                    <div className="flex gap-2 overflow-x-auto pb-1">
                                        {upsell.map((menu) => (
                                            <div
                                                key={menu.id}
                                                className="flex w-40 shrink-0 flex-col overflow-hidden rounded-card border border-line bg-surface"
                                            >
                                                <div className="aspect-[4/3] bg-canvas">
                                                    {menu.fotoUrl || menu.gambarUrl ? (
                                                        <img
                                                            src={menu.fotoUrl ?? menu.gambarUrl ?? ''}
                                                            alt={menu.nama}
                                                            loading="lazy"
                                                            className="size-full object-cover"
                                                        />
                                                    ) : (
                                                        <div className="grid size-full place-items-center text-muted">
                                                            <ImageOff className="size-5" aria-hidden />
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="flex flex-1 flex-col gap-1 p-2">
                                                    <p className="text-sm font-semibold text-ink">{menu.nama}</p>
                                                    <p className="text-xs font-bold text-red-700">
                                                        {formatRupiah(menu.harga)}
                                                    </p>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="customerOutline"
                                                        className="mt-auto"
                                                        onClick={() =>
                                                            menu.modifierGroups.length > 0
                                                                ? onOpenMenu(menu)
                                                                : cart.addLine(menu.id)
                                                        }
                                                    >
                                                        <Plus className="size-3.5" aria-hidden />
                                                        Tambah
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            <section aria-labelledby="info-pelanggan-title" className="space-y-3">
                                <div>
                                    <h3 id="info-pelanggan-title" className="font-bold text-ink">
                                        Info pelanggan
                                    </h3>
                                    <p className="text-xs text-muted">
                                        Opsional. Isi bila ingin menerima struk atau dihubungi staf.
                                    </p>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Input
                                        label="Nomor HP (opsional)"
                                        type="tel"
                                        inputMode="tel"
                                        maxLength={30}
                                        value={customerPhone}
                                        onChange={(event) => setCustomerPhone(event.target.value)}
                                        placeholder="08xxxxxxxxxx"
                                    />
                                    <Input
                                        label="Email untuk struk (opsional)"
                                        type="email"
                                        maxLength={255}
                                        value={customerEmail}
                                        onChange={(event) => setCustomerEmail(event.target.value)}
                                        placeholder="nama@email.com"
                                    />
                                </div>
                            </section>

                            <section
                                aria-labelledby="rincian-biaya-title"
                                className="rounded-card border border-line bg-canvas p-4"
                            >
                                <h3 id="rincian-biaya-title" className="font-bold text-ink">
                                    Rincian biaya
                                </h3>
                                <dl className="mt-3 space-y-1.5 text-sm">
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-muted">Subtotal</dt>
                                        <dd className="font-semibold text-ink">{formatRupiah(biaya.subtotal)}</dd>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-muted">
                                            Pajak PB1 ({biaya.pajakPersen}%)
                                            {biaya.modePajak === 'termasuk' && ' termasuk'}
                                        </dt>
                                        <dd className="font-semibold text-ink">{formatRupiah(biaya.pajak)}</dd>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                        <dt className="text-muted">
                                            Service charge ({biaya.servicePersen}%)
                                            {biaya.modePajak === 'termasuk' && ' termasuk'}
                                        </dt>
                                        <dd className="font-semibold text-ink">{formatRupiah(biaya.service)}</dd>
                                    </div>
                                    <div className="flex justify-between gap-3 border-t border-line pt-2 text-base">
                                        <dt className="font-bold text-ink">Total</dt>
                                        <dd className="font-bold text-red-700">{formatRupiah(biaya.total)}</dd>
                                    </div>
                                </dl>
                                {biaya.modePajak === 'termasuk' && (
                                    <p className="mt-2 text-xs text-muted">
                                        Harga menu sudah termasuk pajak dan service charge.
                                    </p>
                                )}
                            </section>

                            {error && (
                                <p
                                    role="alert"
                                    className="rounded-button border border-error/30 bg-error/10 px-3 py-2 text-sm text-error-strong"
                                >
                                    {error}
                                </p>
                            )}
                        </div>
                    )}
                </div>

                <div className="border-t border-line bg-surface p-4">
                    {cartItems.length === 0 ? (
                        <Button type="button" variant="customer" fullWidth onClick={onClose}>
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
