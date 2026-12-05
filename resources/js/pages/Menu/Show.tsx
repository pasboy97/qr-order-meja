import { Clock3, ImageOff, Search, ShoppingBag, X } from 'lucide-react';
import { useMemo, useState } from 'react';

import { CheckoutSheet } from '../../components/menu/CheckoutSheet';
import { MenuCustomizer } from '../../components/menu/MenuCustomizer';
import type { MenuForOrder, MenuSelection } from '../../components/menu/MenuCustomizer';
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

function isStoreOpen(jamBuka: string, now = new Date()): boolean {
    const parts = jamBuka.split(/\s*[-–]\s*/);

    if (parts.length !== 2) {
        return true;
    }

    const parse = (value: string): number | null => {
        const [hour, minute] = value.trim().replace('.', ':').split(':').map(Number);

        if (
            !Number.isInteger(hour) ||
            !Number.isInteger(minute) ||
            hour < 0 ||
            hour > 23 ||
            minute < 0 ||
            minute > 59
        ) {
            return null;
        }

        return hour * 60 + minute;
    };
    const start = parse(parts[0] ?? '');
    const end = parse(parts[1] ?? '');

    if (start === null || end === null) {
        return true;
    }

    const current = now.getHours() * 60 + now.getMinutes();

    return start <= end ? current >= start && current < end : current >= start || current < end;
}

function hasRequiredModifier(menu: MenuForOrder): boolean {
    return menu.modifierGroups.some((group) => group.wajib);
}

export default function Show({ tableName, tableToken, menus, toko, error }: Props) {
    const [category, setCategory] = useState('Semua');
    const [search, setSearch] = useState('');
    const [searchOpen, setSearchOpen] = useState(false);
    const [customizer, setCustomizer] = useState<CustomizerState | null>(null);
    const [checkoutOpen, setCheckoutOpen] = useState(false);
    const cart = useCart();

    const categories = useMemo(() => ['Semua', ...Array.from(new Set(menus.map((item) => item.kategori)))], [menus]);

    const filteredMenus = useMemo(() => {
        const keyword = search.trim().toLowerCase();

        return menus.filter((menu) => {
            const matchesCategory = category === 'Semua' || menu.kategori === category;
            const matchesSearch =
                !keyword ||
                menu.nama.toLowerCase().includes(keyword) ||
                (menu.deskripsi?.toLowerCase().includes(keyword) ?? false);

            return matchesCategory && matchesSearch;
        });
    }, [category, menus, search]);

    const bestSellers = useMemo(
        () =>
            menus
                .filter((menu) => menu.terjual > 0 && menu.tersedia)
                .sort((left, right) => right.terjual - left.terjual)
                .slice(0, 4),
        [menus],
    );

    const subtotal = cart.lines.reduce((sum, line) => {
        const menu = menus.find((candidate) => candidate.id === line.menuId);
        const modifiers = line.modifiers.reduce((total, modifier) => total + modifier.hargaTambahan, 0);

        return menu ? sum + (menu.harga + modifiers) * line.quantity : sum;
    }, 0);
    const biaya = hitungBiaya(subtotal, toko);
    const isOpen = isStoreOpen(toko.jamBuka);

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

    function toggleSearch() {
        if (searchOpen) {
            setSearch('');
        }

        setSearchOpen((current) => !current);
    }

    if (error) {
        return (
            <div className="space-y-4">
                <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                    <h2 className="text-lg font-bold text-gray-900">Meja tidak ditemukan</h2>
                    <p className="mt-1 text-sm text-gray-500">{error}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="mx-auto min-h-screen max-w-[480px] bg-gray-100 pb-12">
            <div className="relative flex h-48 flex-col justify-between bg-slate-900 p-5 text-white">
                <div className="flex justify-end">
                    <button
                        type="button"
                        onClick={toggleSearch}
                        aria-label={searchOpen ? 'Tutup pencarian' : 'Cari menu'}
                        className="flex size-9 items-center justify-center rounded-full bg-white text-gray-800 shadow transition-colors hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                    >
                        {searchOpen ? <X className="size-4" aria-hidden /> : <Search className="size-4" aria-hidden />}
                    </button>
                </div>
                <div>
                    <p className="text-xs font-medium tracking-wide text-white/60 uppercase">Menu digital</p>
                    <p className="text-lg font-semibold">Pilih menu favoritmu</p>
                </div>
            </div>

            <div className="relative z-10 mx-4 -mt-6 rounded-xl bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <h1 className="truncate text-lg font-bold text-gray-900">{toko.namaToko}</h1>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500">
                            <Clock3 className="size-3.5" aria-hidden />
                            Buka {toko.jamBuka}
                        </p>
                    </div>
                    <span
                        className={cn(
                            'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
                            isOpen ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600',
                        )}
                    >
                        {isOpen ? 'Buka' : 'Tutup'}
                    </span>
                </div>
            </div>

            <div className="mx-4 mt-3 overflow-hidden rounded-xl bg-white shadow-sm">
                <div className="bg-amber-50 py-2.5 text-center text-sm font-semibold text-amber-900">
                    Nomor Meja: {tableName ?? '—'}
                </div>
            </div>

            {searchOpen && (
                <div className="mx-4 mt-3">
                    <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 shadow-sm">
                        <Search className="size-4 shrink-0 text-gray-400" aria-hidden />
                        <input
                            type="search"
                            autoFocus
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Cari menu..."
                            className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
                        />
                        <button
                            type="button"
                            onClick={toggleSearch}
                            aria-label="Tutup pencarian"
                            className="grid size-8 place-items-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                        >
                            <X className="size-4" aria-hidden />
                        </button>
                    </div>
                </div>
            )}

            <nav
                aria-label="Kategori menu"
                className="no-scrollbar sticky top-0 z-20 mt-3 flex overflow-x-auto border-b border-gray-200 bg-white px-4"
            >
                {categories.map((value) => (
                    <button
                        key={value}
                        type="button"
                        onClick={() => setCategory(value)}
                        className={cn(
                            'shrink-0 border-b-2 px-4 py-3 text-sm transition-colors',
                            category === value
                                ? 'border-red-600 font-semibold text-gray-900'
                                : 'border-transparent text-gray-500 hover:text-gray-900',
                        )}
                    >
                        {value}
                    </button>
                ))}
            </nav>

            {bestSellers.length > 0 && !search.trim() && category === 'Semua' && (
                <section className="px-4 pt-4">
                    <div className="mb-3">
                        <h2 className="text-base font-bold text-gray-900">Paling Laris</h2>
                        <p className="text-xs text-gray-500">Menu favorit pelanggan.</p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        {bestSellers.map((menu) => {
                            const foto = menu.fotoUrl ?? menu.gambarUrl;

                            return (
                                <button
                                    key={menu.id}
                                    type="button"
                                    onClick={() => openMenu(menu)}
                                    className="overflow-hidden rounded-xl bg-white text-left shadow-sm transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                                >
                                    <div className="relative h-32 w-full overflow-hidden bg-gray-200">
                                        {foto ? (
                                            <img
                                                src={foto}
                                                alt={menu.nama}
                                                loading="lazy"
                                                className="h-32 w-full object-cover"
                                            />
                                        ) : (
                                            <div className="flex h-32 w-full items-center justify-center text-gray-400">
                                                <ImageOff className="size-7" aria-hidden />
                                            </div>
                                        )}
                                        {menu.terjual > 0 && (
                                            <span className="absolute top-2 right-2 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-gray-700 shadow">
                                                {menu.terjual}x terjual
                                            </span>
                                        )}
                                    </div>
                                    <div className="space-y-1 p-3">
                                        <p className="line-clamp-2 text-sm font-semibold text-gray-900">{menu.nama}</p>
                                        <p className="text-xs text-gray-600">{formatRupiah(menu.harga)}</p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </section>
            )}

            <section className="mt-4">
                <div className="mb-3 flex items-end justify-between gap-3 px-4">
                    <div>
                        <h2 className="text-base font-bold text-gray-900">
                            {category === 'Semua' ? 'Semua Menu' : category}
                        </h2>
                        <p className="text-xs text-gray-500">{filteredMenus.length} menu</p>
                    </div>
                </div>

                {filteredMenus.length === 0 ? (
                    <div className="mx-4 rounded-xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center">
                        <p className="text-sm font-semibold text-gray-900">Menu tidak ditemukan.</p>
                        <p className="mt-1 text-xs text-gray-500">Coba kata kunci lain atau pilih kategori Semua.</p>
                    </div>
                ) : (
                    <div className="flex flex-col divide-y divide-gray-100 bg-white px-4">
                        {filteredMenus.map((menu) => {
                            const required = hasRequiredModifier(menu);
                            const quantity = cart.quantityForMenu(menu.id);

                            return (
                                <div
                                    key={menu.id}
                                    className={cn(
                                        'flex items-center justify-between gap-3 py-3.5',
                                        !menu.tersedia && 'opacity-50',
                                    )}
                                >
                                    <button
                                        type="button"
                                        disabled={!menu.tersedia}
                                        onClick={() => openMenu(menu)}
                                        className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                                    >
                                        <div className="flex items-center gap-2">
                                            <h3 className="truncate text-sm font-semibold text-gray-900">
                                                {menu.nama}
                                            </h3>
                                            {quantity > 0 && (
                                                <span className="shrink-0 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">
                                                    {quantity}
                                                </span>
                                            )}
                                        </div>
                                        {menu.deskripsi && (
                                            <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">
                                                {menu.deskripsi}
                                            </p>
                                        )}
                                        <p className="mt-1 text-xs font-semibold text-gray-700">
                                            {formatRupiah(menu.harga)}
                                        </p>
                                    </button>
                                    <button
                                        type="button"
                                        disabled={!menu.tersedia}
                                        onClick={() => (required ? openMenu(menu) : cart.addLine(menu.id))}
                                        className={cn(
                                            'shrink-0 rounded-lg border px-4 py-1.5 text-xs font-semibold transition-colors',
                                            menu.tersedia
                                                ? 'border-red-600 text-red-600 hover:bg-red-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500'
                                                : 'pointer-events-none border-gray-300 text-gray-400',
                                        )}
                                    >
                                        {menu.tersedia ? 'Tambah' : 'Habis'}
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

            {cart.itemCount > 0 && <div className="h-20" aria-hidden />}

            {cart.itemCount > 0 && (
                <div className="fixed inset-x-0 bottom-0 z-30">
                    <div className="mx-auto flex max-w-[480px] items-center gap-3 border-t border-gray-200 bg-white p-3 shadow-[0_-4px_16px_rgb(15_23_42_/_0.08)]">
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600">
                            <ShoppingBag className="size-5" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="text-xs text-gray-500">{cart.itemCount} item</p>
                            <p className="truncate text-lg font-bold text-gray-900">{formatRupiah(biaya.total)}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setCheckoutOpen(true)}
                            className="min-h-11 rounded-lg bg-red-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
                        >
                            Checkout
                        </button>
                    </div>
                </div>
            )}

            {customizer && (
                <MenuCustomizer
                    menu={customizer.menu}
                    initial={customizer.initial}
                    onClose={() => setCustomizer(null)}
                    onSubmit={applySelection}
                />
            )}

            {checkoutOpen && tableToken && (
                <CheckoutSheet
                    tableName={tableName ?? 'Meja'}
                    tableToken={tableToken}
                    menus={menus}
                    settings={toko}
                    onClose={() => setCheckoutOpen(false)}
                    onEditLine={editLine}
                    onOpenMenu={(menu) => setCustomizer({ menu, initial: null, editingKey: null })}
                />
            )}
        </div>
    );
}
