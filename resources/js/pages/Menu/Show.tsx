import { Search, ShoppingBag } from 'lucide-react';
import { useMemo, useState } from 'react';

import { CheckoutSheet } from '../../components/menu/CheckoutSheet';
import { MenuCard } from '../../components/menu/MenuCard';
import { MenuCustomizer } from '../../components/menu/MenuCustomizer';
import type { MenuForOrder, MenuSelection } from '../../components/menu/MenuCustomizer';
import { Button } from '../../components/ui/Button';
import { Tabs } from '../../components/ui/Tabs';
import type { TabItem } from '../../components/ui/Tabs';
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

export default function Show({ tableName, tableToken, menus, toko, error }: Props) {
    const [category, setCategory] = useState('Semua');
    const [search, setSearch] = useState('');
    const [customizer, setCustomizer] = useState<CustomizerState | null>(null);
    const [checkoutOpen, setCheckoutOpen] = useState(false);
    const cart = useCart();

    const categoryTabs: ReadonlyArray<TabItem<string>> = useMemo(
        () => [
            { value: 'Semua', label: 'Semua' },
            ...Array.from(new Set(menus.map((item) => item.kategori))).map((value) => ({ value, label: value })),
        ],
        [menus],
    );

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
            <div className="space-y-4">
                <div className="rounded-card border border-line bg-surface p-5 shadow-card">
                    <h2 className="text-lg font-bold text-ink">Meja tidak ditemukan</h2>
                    <p className="mt-1 text-muted">{error}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5 pb-24">
            <div className="space-y-3">
                <label className="relative block">
                    <span className="sr-only">Cari menu</span>
                    <Search
                        className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted"
                        aria-hidden
                    />
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Cari menu, contoh: kopi"
                        className="min-h-12 w-full rounded-button border border-line bg-surface pr-4 pl-11 text-base text-ink shadow-card transition-colors placeholder:text-muted/60 hover:border-primary-300 focus-visible:border-primary-600 focus-visible:ring-2 focus-visible:ring-primary-600/20 focus-visible:outline-none"
                    />
                </label>

                <Tabs items={categoryTabs} value={category} onChange={setCategory} label="Kategori menu" />
            </div>

            {bestSellers.length > 0 && !search.trim() && category === 'Semua' && (
                <section aria-labelledby="paling-laris-title" className="space-y-3">
                    <div className="flex items-end justify-between gap-3">
                        <div>
                            <h2 id="paling-laris-title" className="text-lg font-bold text-ink">
                                Paling laris
                            </h2>
                            <p className="text-xs text-muted">Menu yang paling sering dipesan pelanggan.</p>
                        </div>
                    </div>
                    <div className="flex gap-3 overflow-x-auto pb-1">
                        {bestSellers.map((menu) => (
                            <div key={menu.id} className="w-40 shrink-0">
                                <MenuCard
                                    menu={menu}
                                    compact
                                    quantity={cart.quantityForMenu(menu.id)}
                                    onOpen={openMenu}
                                    onDecrease={(item) => cart.reduceLast(item.id)}
                                    onQuickAdd={(item) => cart.addLine(item.id)}
                                />
                            </div>
                        ))}
                    </div>
                </section>
            )}

            <section aria-labelledby="daftar-menu-title" className="space-y-3">
                <div className="flex items-end justify-between gap-3">
                    <div>
                        <h2 id="daftar-menu-title" className="text-lg font-bold text-ink">
                            {category === 'Semua' ? 'Semua menu' : category}
                        </h2>
                        <p className="text-xs text-muted">Ketuk menu untuk melihat detail dan pilihan.</p>
                    </div>
                    <span className="text-xs font-semibold text-muted">{filteredMenus.length} menu</span>
                </div>

                {filteredMenus.length === 0 ? (
                    <div className="rounded-card border border-dashed border-line bg-surface px-4 py-10 text-center">
                        <p className="font-semibold text-ink">Menu tidak ditemukan.</p>
                        <p className="mt-1 text-sm text-muted">Coba kata kunci lain atau pilih kategori Semua.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        {filteredMenus.map((menu) => (
                            <MenuCard
                                key={menu.id}
                                menu={menu}
                                quantity={cart.quantityForMenu(menu.id)}
                                onOpen={openMenu}
                                onDecrease={(item) => cart.reduceLast(item.id)}
                                onQuickAdd={(item) => cart.addLine(item.id)}
                            />
                        ))}
                    </div>
                )}
            </section>

            {cart.itemCount > 0 && (
                <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface p-3 shadow-[0_-4px_16px_rgb(15_23_42_/_0.08)]">
                    <div className="mx-auto flex max-w-3xl items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-button bg-primary-50 text-primary-700">
                            <ShoppingBag className="size-5" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-muted">{cart.itemCount} item</p>
                            <p className="truncate text-lg font-bold text-ink">{formatRupiah(biaya.total)}</p>
                        </div>
                        <Button type="button" size="lg" onClick={() => setCheckoutOpen(true)}>
                            Checkout
                        </Button>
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
