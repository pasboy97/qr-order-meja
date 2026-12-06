import { Minus, Plus, ShoppingBag } from 'lucide-react';
import { useEffect, useState } from 'react';

import { CheckoutSheet } from '../../components/menu/CheckoutSheet';
import { MenuCustomizer } from '../../components/menu/MenuCustomizer';
import type { MenuForOrder, MenuSelection } from '../../components/menu/MenuCustomizer';
import { Button } from '../../components/ui/Button';
import { Tabs } from '../../components/ui/Tabs';
import type { TabItem } from '../../components/ui/Tabs';
import { cn } from '../../components/ui/cn';
import { useCart } from '../../contexts/CartContext';
import type { CartLine } from '../../contexts/CartContext';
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
    const [checkoutOpen, setCheckoutOpen] = useState(false);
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
                        {visibleMenus.map((item) => {
                            const quantity = cart.quantityForMenu(item.id);
                            const hasModifiers = item.modifierGroups.length > 0;

                            return (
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
                                        <h3 className="text-sm font-extrabold leading-tight text-gray-900">
                                            {item.nama}
                                        </h3>
                                        <p className="text-sm font-extrabold text-brand-700">
                                            {formatRupiah(item.harga)}
                                        </p>
                                        {quantity > 0 ? (
                                            <div className="flex w-full items-center justify-between rounded-lg border border-brand-600 bg-white p-1">
                                                <button
                                                    type="button"
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        cart.reduceLast(item.id);
                                                    }}
                                                    aria-label={`Kurangi jumlah ${item.nama}`}
                                                    className="grid size-9 place-items-center rounded-md text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                                >
                                                    <Minus className="size-4" aria-hidden />
                                                </button>
                                                <span className="min-w-8 text-center text-sm font-extrabold tabular-nums text-brand-700">
                                                    {quantity}
                                                </span>
                                                <button
                                                    type="button"
                                                    disabled={!item.tersedia}
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        if (hasModifiers) {
                                                            openMenu(item);
                                                        } else {
                                                            cart.addLine(item.id);
                                                        }
                                                    }}
                                                    aria-label={`Tambah jumlah ${item.nama}`}
                                                    className="grid size-9 place-items-center rounded-md text-brand-700 hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:text-brand-300"
                                                >
                                                    <Plus className="size-4" aria-hidden />
                                                </button>
                                            </div>
                                        ) : (
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                size="sm"
                                                fullWidth
                                                disabled={!item.tersedia}
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    if (hasModifiers) {
                                                        openMenu(item);
                                                    } else {
                                                        cart.addLine(item.id);
                                                    }
                                                }}
                                                aria-label={`Tambah ${item.nama} ke keranjang`}
                                            >
                                                Tambah
                                            </Button>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            {cart.itemCount > 0 && (
                <div className="fixed inset-x-0 bottom-0 z-30">
                    <div className="mx-auto w-full max-w-[480px] p-3">
                        <button
                            type="button"
                            onClick={() => setCheckoutOpen(true)}
                            className="flex w-full items-center gap-3 rounded-card border border-gray-200 bg-white p-3 text-left shadow-2xl transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                        >
                            <span className="relative grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
                                <ShoppingBag className="size-5" aria-hidden />
                                <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-brand-600 text-[10px] font-extrabold text-white">
                                    {cart.itemCount}
                                </span>
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-semibold text-gray-500">Total</p>
                                <p className="text-base font-extrabold text-gray-900">{formatRupiah(biaya.total)}</p>
                            </div>
                            <span className="shrink-0 rounded-lg bg-brand-600 px-3 py-2 text-xs font-extrabold text-white">
                                CHECK OUT ({cart.itemCount})
                            </span>
                        </button>
                    </div>
                </div>
            )}

            {checkoutOpen && tableToken && (
                <CheckoutSheet
                    tableName={tableName ?? 'Meja'}
                    tableToken={tableToken}
                    menus={menus}
                    settings={toko}
                    onClose={() => setCheckoutOpen(false)}
                    onEditLine={editLine}
                />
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
