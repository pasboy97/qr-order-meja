import type { ReactNode } from 'react';

import { CustomerHeader } from '../components/CustomerHeader';
import { CartProvider } from '../contexts/CartContext';
import type { StoreSettings } from '../lib/pricing';

interface MenuLayoutProps {
    children: ReactNode;
    restaurantName?: string;
    tableName?: string;
    tableToken?: string;
    toko?: StoreSettings;
}

export default function MenuLayout({ tableToken, toko, restaurantName, tableName, children }: MenuLayoutProps) {
    return (
        <CartProvider key={tableToken ?? 'tanpa-meja'} tableToken={tableToken}>
            <div className="min-h-screen bg-gray-50 md:bg-gray-100">
                <div className="mx-auto min-h-screen w-full max-w-[480px] bg-gray-50 md:shadow-2xl">
                    <CustomerHeader
                        restaurantName={restaurantName ?? toko?.namaToko ?? 'Restoran Ku'}
                        jamBuka={toko?.jamBuka ?? '10.00 - 22.00'}
                        tableName={tableName}
                    />
                    <main className="w-full px-4 py-4 pb-32">{children}</main>
                </div>
            </div>
        </CartProvider>
    );
}
