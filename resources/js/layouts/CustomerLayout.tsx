import { Clock3, MapPin, UtensilsCrossed } from 'lucide-react';
import type { ReactNode } from 'react';

import { CartProvider } from '../contexts/CartContext';

interface CustomerLayoutProps {
    children: ReactNode;
    restaurantName?: string;
    jamBuka?: string;
    tableName?: string;
    tableToken?: string;
}

export default function CustomerLayout({ tableToken, ...props }: CustomerLayoutProps) {
    return (
        <CartProvider key={tableToken ?? 'tanpa-meja'} tableToken={tableToken}>
            {tableToken ? props.children : <CustomerShell {...props} />}
        </CartProvider>
    );
}

function CustomerShell({
    children,
    restaurantName = 'Restoran Ku',
    jamBuka = '10.00 - 22.00',
    tableName,
}: Omit<CustomerLayoutProps, 'tableToken'>) {
    return (
        <div className="flex min-h-screen flex-col bg-canvas">
            <header className="border-b border-primary-700 bg-primary-600 text-white">
                <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold tracking-wide text-primary-100 uppercase">
                            Selamat datang di
                        </p>
                        <div className="mt-1 flex min-w-0 items-center gap-2.5">
                            <span className="grid size-9 shrink-0 place-items-center rounded-button bg-white/15">
                                <UtensilsCrossed className="size-5" aria-hidden />
                            </span>
                            <h1 className="truncate text-xl font-bold text-white sm:text-2xl">{restaurantName}</h1>
                        </div>
                        <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-primary-100">
                            <Clock3 className="size-4" aria-hidden />
                            Buka {jamBuka}
                        </p>
                    </div>

                    {tableName && (
                        <div className="flex min-h-14 items-center gap-3 rounded-card bg-white px-4 py-2.5 text-primary-900 shadow-card">
                            <MapPin className="size-5 shrink-0 text-primary-600" aria-hidden />
                            <div>
                                <p className="text-xs font-semibold text-muted uppercase">Nomor meja</p>
                                <p className="text-lg font-bold">{tableName}</p>
                            </div>
                        </div>
                    )}
                </div>
            </header>

            <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-5 sm:px-6">{children}</main>
        </div>
    );
}
