import { router } from '@inertiajs/react';
import { Minus, Pencil, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';

import { MenuCustomizer } from '../../components/menu/MenuCustomizer';
import type { MenuForOrder, MenuSelection } from '../../components/menu/MenuCustomizer';
import { Button } from '../../components/ui/Button';
import { Tabs } from '../../components/ui/Tabs';
import type { TabItem } from '../../components/ui/Tabs';
import { cn } from '../../components/ui/cn';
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

const photoGradients = [
    'from-amber-200 via-orange-200 to-rose-200',
    'from-orange-200 via-amber-300 to-yellow-300',
    'from-rose-200 via-red-200 to-orange-300',
    'from-yellow-100 via-amber-200 to-yellow-300',
    'from-yellow-200 via-orange-200 to-amber-300',
    'from-sky-100 via-cyan-200 to-blue-200',
];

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

function menuInitials(name: string): string {
    const words = name.trim().split(/\s+/).filter(Boolean);

    if (words.length === 0) {
        return 'MN';
    }

    if (words.length === 1) {
        return words[0]!.slice(0, 2).toUpperCase();
    }

    return `${words[0]![0]}${words[1]![0]}`.toUpperCase();
}

function MenuImage({ item, className }: { item: MenuForOrder; className?: string }) {
    const src = item.fotoUrl ?? item.gambarUrl;
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src]);

    if (!src || failed) {
        const gradient = photoGradients[item.id % photoGradients.length];

        return (
            <div
                className={cn(
                    'relative flex items-center justify-center overflow-hidden bg-gradient-to-br',
                    gradient,
                    className,
                )}
            >
                <div
                    className="absolute inset-0 opacity-30"
                    style={{
                        backgroundImage: 'radial-gradient(circle at 20% 30%, white 1px, transparent 1px)',
                        backgroundSize: '16px 16px',
                    }}
                />
                <span className="relative grid size-14 place-items-center rounded-full bg-white/75 text-lg font-extrabold text-gray-700 shadow-sm">
                    {menuInitials(item.nama)}
                </span>
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={item.nama}
            loading="lazy"
            onError={() => setFailed(true)}
            className={cn('object-cover', className)}
        />
    );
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

    function scrollToCart() {
        const cartElement = document.getElementById('keranjang');
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        cartElement?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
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
            <div className="rounded-card border border-gray-200 bg-white p-5 shadow-card">
                <h2 className="text-lg font-bold text-gray-900">Meja tidak ditemukan</h2>
                <p className="mt-1 text-sm text-gray-500">{error}</p>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <section className="relative overflow-hidden rounded-card bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 p-4 text-white shadow-card">
                <div className="absolute -right-8 -top-10 size-32 rounded-full bg-white/10" />
                <div className="absolute -bottom-12 right-8 size-24 rounded-full bg-white/10" />
                <div className="relative">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-100">
                        Selamat datang di
                    </p>
                    <h2 className="mt-1 text-xl font-extrabold leading-tight">{toko.namaToko}</h2>
                    <p className="mt-1 max-w-[18rem] text-xs leading-5 text-brand-100">
                        Pilih menu favoritmu, pesan langsung dari meja, dan bayar tanpa antre.
                    </p>
                    <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold ring-1 ring-white/20">
                        <svg
                            className="size-3.5"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" />
                            <circle cx="12" cy="10" r="2.5" />
                        </svg>
                        Nomor {tableName ?? 'Meja'}
                    </div>
                </div>
            </section>

            <Tabs items={categoryTabs} value={category} onChange={setCategory} label="Kategori menu" />

            <section>
                <div className="mb-3 flex items-end justify-between gap-3">
                    <div>
                        <h2 className="text-base font-extrabold text-gray-900">
                            {category === 'Semua' ? 'Paling Laris' : category}
                        </h2>
                        <p className="text-[11px] font-medium text-gray-500">{visibleMenus.length} menu tersedia</p>
                    </div>
                    <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-bold text-brand-700">
                        {menus.length} menu
                    </span>
                </div>

                {visibleMenus.length === 0 ? (
                    <div className="rounded-card border border-dashed border-gray-300 bg-white/70 p-6 text-center">
                        <p className="text-sm font-semibold text-gray-700">Belum ada menu yang bisa dipesan.</p>
                        <p className="mt-1 text-xs text-gray-500">Coba pilih kategori lain.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-3">
                        {visibleMenus.map((item) => (
                            <article
                                key={item.id}
                                role="button"
                                tabIndex={0}
                                aria-label={`Lihat detail ${item.nama}`}
                                onClick={() => openMenu(item)}
                                onKeyDown={(event) => {
                                    if (
                                        event.target === event.currentTarget &&
                                        (event.key === 'Enter' || event.key === ' ')
                                    ) {
                                        event.preventDefault();
                                        openMenu(item);
                                    }
                                }}
                                className="group cursor-pointer overflow-hidden rounded-card border border-gray-200 bg-white shadow-card transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                            >
                                <div className="relative">
                                    <MenuImage item={item} className="aspect-square w-full" />
                                    {!item.tersedia && (
                                        <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-error-strong">
                                            Habis
                                        </span>
                                    )}
                                    {item.modifierGroups.some((group) => group.wajib) && (
                                        <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-brand-700">
                                            Wajib opsi
                                        </span>
                                    )}
                                </div>
                                <div className="space-y-2 p-3">
                                    <h3 className="text-sm font-extrabold leading-tight text-gray-900">{item.nama}</h3>
                                    <p className="text-sm font-extrabold text-brand-700">{formatRupiah(item.harga)}</p>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        fullWidth
                                        disabled={!item.tersedia}
                                        onClick={(event) => {
                                            event.stopPropagation();
                                            if (item.modifierGroups.length > 0) {
                                                openMenu(item);
                                            } else {
                                                cart.addLine(item.id);
                                            }
                                        }}
                                        aria-label={`Tambah ${item.nama} ke keranjang`}
                                    >
                                        Tambah
                                    </Button>
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>

            <section id="keranjang" aria-labelledby="keranjang-title" className="scroll-mt-4">
                <div className="rounded-card border border-gray-200 bg-white p-4 shadow-card">
                    <div className="flex items-start justify-between gap-2 border-b border-gray-100 pb-3">
                        <div>
                            <h2 id="keranjang-title" className="text-sm font-extrabold text-gray-900">
                                Keranjang
                            </h2>
                            <p className="text-[11px] font-medium text-gray-500">{cart.itemCount} item dipilih</p>
                        </div>
                        <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-bold text-brand-700">
                            {cartItems.length} baris
                        </span>
                    </div>

                    <div className="pt-3">
                        {cartItems.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-center text-sm text-gray-500">
                                Keranjang masih kosong. Pilih menu dulu.
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {cartItems.map(({ line, menu, unitPrice }) => (
                                    <div key={line.key} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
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
                                                <p className="mt-0.5 text-[11px] text-gray-500">
                                                    {formatRupiah(unitPrice)} per item
                                                </p>
                                            </div>
                                            <p className="shrink-0 text-sm font-extrabold text-gray-900">
                                                {formatRupiah(unitPrice * line.quantity)}
                                            </p>
                                        </div>

                                        <div className="mt-2 flex items-center justify-between gap-2">
                                            <div className="inline-flex items-center rounded-lg border border-gray-200 bg-white">
                                                <button
                                                    type="button"
                                                    onClick={() => cart.setQuantity(line.key, line.quantity - 1)}
                                                    aria-label={`Kurangi jumlah ${menu.nama}`}
                                                    className="grid size-10 place-items-center rounded-l-lg text-gray-500 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-inset"
                                                >
                                                    <Minus className="size-3.5" aria-hidden />
                                                </button>
                                                <span className="min-w-7 text-center text-xs font-bold tabular-nums text-gray-900">
                                                    {line.quantity}
                                                </span>
                                                <button
                                                    type="button"
                                                    disabled={line.quantity >= CART_MAX_QUANTITY}
                                                    onClick={() => cart.setQuantity(line.key, line.quantity + 1)}
                                                    aria-label={`Tambah jumlah ${menu.nama}`}
                                                    className="grid size-10 place-items-center rounded-r-lg text-gray-500 transition-colors hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-gray-300"
                                                >
                                                    <Plus className="size-3.5" aria-hidden />
                                                </button>
                                            </div>

                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => editLine(line, menu)}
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
                                ))}

                                <dl className="space-y-1.5 border-t border-gray-200 pt-3 text-xs">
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

                                {biaya.modePajak === 'termasuk' && (
                                    <p className="text-[11px] text-gray-500">
                                        Harga menu sudah termasuk pajak dan service charge.
                                    </p>
                                )}

                                {submitError && (
                                    <p
                                        role="alert"
                                        className="rounded-xl border border-error/20 bg-error/10 px-3 py-2 text-sm font-medium text-error-strong"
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
                    </div>
                </div>
            </section>

            {cart.itemCount > 0 && (
                <div className="fixed inset-x-0 bottom-0 z-30">
                    <div className="mx-auto w-full max-w-[480px] p-3">
                        <div className="flex items-center gap-3 rounded-card border border-gray-200 bg-white p-3 shadow-2xl">
                            <span className="relative grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                                <ShoppingBag className="size-5" aria-hidden />
                                <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-brand-600 text-[10px] font-extrabold text-white">
                                    {cart.itemCount}
                                </span>
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-semibold text-gray-500">
                                    {cart.itemCount} item di keranjang
                                </p>
                                <p className="text-base font-extrabold text-gray-900">{formatRupiah(biaya.total)}</p>
                            </div>
                            <button
                                type="button"
                                onClick={scrollToCart}
                                className="min-h-10 rounded-xl bg-brand-600 px-4 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                            >
                                Lihat Keranjang
                            </button>
                        </div>
                    </div>
                </div>
            )}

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
