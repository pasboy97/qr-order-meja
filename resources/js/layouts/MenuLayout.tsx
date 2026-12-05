import { MapPin, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '../components/ui/Button';
import { CartProvider, useCart } from '../contexts/CartContext';
import type { StoreSettings } from '../lib/pricing';

interface MenuLayoutProps {
    children: ReactNode;
    restaurantName?: string;
    tableName?: string;
    tableToken?: string;
    toko?: StoreSettings;
}

export default function MenuLayout({ tableToken, toko, restaurantName, ...props }: MenuLayoutProps) {
    return (
        <CartProvider key={tableToken ?? 'tanpa-meja'} tableToken={tableToken}>
            <MenuShell {...props} restaurantName={restaurantName ?? toko?.namaToko ?? 'Restoran Ku'} />
        </CartProvider>
    );
}

function MenuShell({
    children,
    restaurantName = 'Restoran Ku',
    tableName,
}: Pick<MenuLayoutProps, 'children' | 'restaurantName' | 'tableName'>) {
    const { itemCount } = useCart();

    const openCart = () => {
        const cart = document.getElementById('keranjang');
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        cart?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    };

    return (
        <div className="flex min-h-screen flex-col bg-canvas">
            <header className="border-b border-line bg-surface">
                <div className="mx-auto flex min-h-16 w-full max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
                    <div className="flex min-w-0 items-center gap-2.5">
                        <UtensilsCrossed className="size-5 shrink-0 text-primary-700" aria-hidden />
                        <span className="truncate font-bold text-ink">{restaurantName}</span>
                    </div>
                    {tableName && (
                        <span className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary-50 px-3 text-sm font-semibold text-primary-700">
                            <MapPin className="size-4" aria-hidden />
                            {tableName}
                        </span>
                    )}
                </div>
            </header>

            <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 pb-32 sm:px-6">{children}</main>

            <div className="fixed inset-x-4 bottom-4 z-40 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-80">
                <Button
                    type="button"
                    size="lg"
                    fullWidth
                    disabled={itemCount === 0}
                    onClick={openCart}
                    aria-label={
                        itemCount === 0
                            ? 'Keranjang masih kosong. Pilih menu dulu.'
                            : `Buka keranjang, ${itemCount} item`
                    }
                >
                    <ShoppingBag className="size-5" aria-hidden />
                    <span>{itemCount === 0 ? 'Keranjang kosong' : 'Keranjang'}</span>
                    {itemCount > 0 && (
                        <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">
                            {itemCount}
                        </span>
                    )}
                </Button>
            </div>
        </div>
    );
}
