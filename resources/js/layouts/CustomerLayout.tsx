import type { ReactNode } from 'react';

import { CustomerHeader } from '../components/CustomerHeader';
import { CartProvider } from '../contexts/CartContext';

interface CustomerLayoutProps {
    children: ReactNode;
    restaurantName?: string;
    jamBuka?: string;
    tableName?: string;
    tableToken?: string;
}

export default function CustomerLayout({
    tableToken,
    restaurantName = 'Restoran Ku',
    jamBuka = '10.00 - 22.00',
    tableName,
    children,
}: CustomerLayoutProps) {
    return (
        <CartProvider key={tableToken ?? 'tanpa-meja'} tableToken={tableToken}>
            <div className="min-h-screen bg-gray-50 md:bg-gray-100">
                <div className="mx-auto min-h-screen w-full max-w-[480px] bg-gray-50 md:shadow-2xl">
                    <CustomerHeader restaurantName={restaurantName} jamBuka={jamBuka} tableName={tableName} />
                    <main className="w-full px-4 py-4">{children}</main>
                </div>
            </div>
        </CartProvider>
    );
}
