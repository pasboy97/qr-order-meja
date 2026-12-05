import { router } from '@inertiajs/react';
import { ImageOff, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '../../components/PageHeader';
import { MenuCustomizer } from '../../components/menu/MenuCustomizer';
import type { MenuForOrder, MenuSelection } from '../../components/menu/MenuCustomizer';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Tabs } from '../../components/ui/Tabs';
import type { TabItem } from '../../components/ui/Tabs';
import { CART_MAX_QUANTITY, useCart } from '../../contexts/CartContext';
import type { CartLine } from '../../contexts/CartContext';
import { ApiError, apiErrorMessage, apiRequest } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { hitungBiaya } from '../../lib/pricing';
import type { StoreSettings } from '../../lib/pricing';

interface Props {
    tableName: string | null;
    tableToken: string | null;
    menus: MenuForOrder[];
    toko: StoreSettings;
    error?: string | null;
}

interface CustomizerState {
    menu: MenuForOrder;
    initial: MenuSelection | null;
    editingKey: string | null;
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

function modifierText(line: CartLine): string {
    return line.modifiers.map((modifier) => modifier.namaOpsi).join(', ');
}

function modifierPrice(line: CartLine): number {
    return line.modifiers.reduce((sum, modifier) => sum + modifier.hargaTambahan, 0);
}

export default function Show({ tableName, tableToken, menus, toko, error }: Props) {
    const [category, setCategory] = useState('Semua');
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [customizer, setCustomizer] = useState<CustomizerState | null>(null);
    const cart = useCart();
    const categoryTabs: ReadonlyArray<TabItem<string>> = [
        { value: 'Semua', label: 'Semua' },
        ...Array.from(new Set(menus.map((item) => item.kategori))).map((value) => ({ value, label: value })),
    ];
    const visibleMenus = category === 'Semua' ? menus : menus.filter((item) => item.kategori === category);
    const cartItems = cart.lines.flatMap((line) => {
        const menu = menus.find((item) => item.id === line.menuId);

        return menu ? [{ line, menu, unitPrice: menu.harga + modifierPrice(line) }] : [];
    });
    const subtotal = cartItems.reduce((sum, item) => sum + item.unitPrice * item.line.quantity, 0);
    const biaya = hitungBiaya(subtotal, toko);

    function openMenu(menu: MenuForOrder) {
        setCustomizer({ menu, initial: null, editingKey: null });
    }

    function editLine(line: CartLine, menu: MenuForOrder) {
        setCustomizer({
            menu,
            initial: {
                modifiers: line.modifiers,
                catatan: line.catatan,
                quantity: line.quantity,
            },
            editingKey: line.key,
        });
    }

    function applySelection(selection: MenuSelection) {
        if (!customizer) {
            return;
        }

        if (customizer.editingKey) {
            cart.saveLine(
                customizer.editingKey,
                customizer.menu.id,
                selection.modifiers,
                selection.catatan,
                selection.quantity,
            );
        } else {
            cart.addLine(customizer.menu.id, selection.modifiers, selection.catatan, selection.quantity);
        }

        setCustomizer(null);
    }

    const submitOrder = async () => {
        if (!tableToken || cartItems.length === 0) {
            return;
        }

        setSubmitting(true);
        setSubmitError(null);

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
                }),
            });

            if (!isOrderResponse(payload)) {
                throw new ApiError('Pesanan dibuat, tetapi kode pesanan tidak diterima. Muat ulang halaman ini.');
            }

            cart.clearCart();
            router.visit(`/pesanan/${encodeURIComponent(payload.kode)}`);
        } catch (submitFailure) {
            console.error('Gagal mengirim pesanan.', submitFailure);
            setSubmitError(apiErrorMessage(submitFailure));
        } finally {
            setSubmitting(false);
        }
    };

    if (error) {
        return (
            <div className="space-y-6">
                <PageHeader eyebrow="Menu" title="Meja tidak ditemukan" />
                <Card>
                    <CardContent>
                        <p className="text-muted">{error}</p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow="Menu"
                title={`${tableName ?? 'Meja'}, silakan pilih menu`}
                description="Pilih menu favorit Anda, atur jumlahnya di keranjang, lalu lanjutkan pembayaran."
            />

            <Tabs items={categoryTabs} value={category} onChange={setCategory} label="Kategori menu" />

            {visibleMenus.length === 0 ? (
                <Card>
                    <CardContent>
                        <p className="text-muted">Belum ada menu yang bisa dipesan saat ini.</p>
                    </CardContent>
                </Card>
            ) : (
                <section aria-label={`Menu ${category}`} className="grid gap-4 sm:grid-cols-2">
                    {visibleMenus.map((item) => (
                        <Card key={item.id} className="flex flex-col overflow-hidden">
                            <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden bg-canvas">
                                {(item.fotoUrl ?? item.gambarUrl) ? (
                                    <img
                                        src={item.fotoUrl ?? item.gambarUrl ?? undefined}
                                        alt={item.nama}
                                        loading="lazy"
                                        className="size-full object-cover"
                                    />
                                ) : (
                                    <div className="text-center text-muted">
                                        <ImageOff className="mx-auto size-8" aria-hidden />
                                        <p className="mt-2 text-xs">Foto belum tersedia</p>
                                    </div>
                                )}
                                {!item.tersedia && (
                                    <span className="absolute top-3 left-3 rounded-full bg-error px-2.5 py-1 text-xs font-bold text-white">
                                        Habis
                                    </span>
                                )}
                            </div>

                            <CardContent className="flex flex-1 flex-col gap-4">
                                <div className="space-y-1">
                                    <div className="flex items-start justify-between gap-3">
                                        <h2 className="text-lg font-bold text-ink">{item.nama}</h2>
                                        <p className="shrink-0 font-bold text-primary-700">
                                            {formatRupiah(item.harga)}
                                        </p>
                                    </div>
                                    {item.deskripsi && <p className="text-sm text-muted">{item.deskripsi}</p>}
                                </div>

                                <div className="mt-auto flex items-center justify-between gap-3">
                                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                                        {item.kategori}
                                    </span>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={!item.tersedia}
                                        onClick={() =>
                                            item.modifierGroups.length > 0 ? openMenu(item) : cart.addLine(item.id)
                                        }
                                        aria-label={`Tambah ${item.nama} ke keranjang`}
                                    >
                                        <Plus className="size-4" aria-hidden />
                                        Tambah
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </section>
            )}

            <section id="keranjang" aria-labelledby="keranjang-title" className="scroll-mt-6">
                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between gap-4">
                            <CardTitle id="keranjang-title">Keranjang</CardTitle>
                            <span className="text-sm text-muted">{cart.itemCount} item</span>
                        </div>
                    </CardHeader>

                    <CardContent>
                        {cartItems.length === 0 ? (
                            <p className="rounded-button border border-dashed border-line bg-canvas px-4 py-8 text-center text-muted">
                                Keranjang masih kosong. Pilih menu dulu.
                            </p>
                        ) : (
                            <div className="space-y-4">
                                {cartItems.map(({ line, menu, unitPrice }) => (
                                    <div
                                        key={line.key}
                                        className="flex flex-col gap-3 border-b border-line pb-4 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                                    >
                                        <div className="min-w-0">
                                            <p className="font-semibold text-ink">{menu.nama}</p>
                                            {line.modifiers.length > 0 && (
                                                <p className="text-sm text-muted">{modifierText(line)}</p>
                                            )}
                                            {line.catatan && (
                                                <p className="text-sm text-muted">Catatan: {line.catatan}</p>
                                            )}
                                            <p className="text-sm text-muted">{formatRupiah(unitPrice)} per item</p>
                                        </div>

                                        <div className="flex items-center justify-between gap-4 sm:justify-end">
                                            <div className="inline-flex items-center rounded-button border border-line bg-surface">
                                                <button
                                                    type="button"
                                                    onClick={() => cart.setQuantity(line.key, line.quantity - 1)}
                                                    aria-label={`Kurangi jumlah ${menu.nama}`}
                                                    className="grid size-11 place-items-center rounded-l-button text-muted transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset"
                                                >
                                                    <Minus className="size-4" aria-hidden />
                                                </button>
                                                <span className="min-w-8 text-center text-sm font-bold tabular-nums text-ink">
                                                    {line.quantity}
                                                </span>
                                                <button
                                                    type="button"
                                                    disabled={line.quantity >= CART_MAX_QUANTITY}
                                                    onClick={() => cart.setQuantity(line.key, line.quantity + 1)}
                                                    aria-label={`Tambah jumlah ${menu.nama}`}
                                                    className="grid size-11 place-items-center rounded-r-button text-muted transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-muted/40"
                                                >
                                                    <Plus className="size-4" aria-hidden />
                                                </button>
                                            </div>
                                            <p className="w-24 text-right font-bold text-ink">
                                                {formatRupiah(unitPrice * line.quantity)}
                                            </p>
                                        </div>

                                        <div className="flex items-center justify-end gap-1">
                                            <button
                                                type="button"
                                                onClick={() => editLine(line, menu)}
                                                className="inline-flex min-h-9 items-center gap-1 rounded-button px-2 text-xs font-semibold text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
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
                                ))}

                                <dl className="space-y-1.5 border-t border-line pt-4 text-sm">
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
                                </dl>

                                <div className="flex items-center justify-between border-t border-line pt-4">
                                    <span className="font-semibold text-ink">Total</span>
                                    <span className="text-xl font-bold text-primary-700">
                                        {formatRupiah(biaya.total)}
                                    </span>
                                </div>

                                {biaya.modePajak === 'termasuk' && (
                                    <p className="text-xs text-muted">
                                        Harga menu sudah termasuk pajak dan service charge.
                                    </p>
                                )}

                                {submitError && (
                                    <p
                                        role="alert"
                                        className="rounded-button border border-error/30 bg-error/10 px-3 py-2 text-sm text-error-strong"
                                    >
                                        {submitError}
                                    </p>
                                )}

                                <Button
                                    type="button"
                                    size="lg"
                                    fullWidth
                                    loading={submitting}
                                    onClick={() => void submitOrder()}
                                >
                                    Kirim Pesanan & Bayar
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </section>

            {customizer && (
                <MenuCustomizer
                    menu={customizer.menu}
                    initial={customizer.initial}
                    submitLabel={customizer.editingKey ? 'Simpan' : 'Tambah'}
                    onClose={() => setCustomizer(null)}
                    onSubmit={applySelection}
                />
            )}
        </div>
    );
}
