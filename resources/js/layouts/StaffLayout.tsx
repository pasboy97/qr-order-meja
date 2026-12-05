import { Link, router, usePage } from '@inertiajs/react';
import {
    ClipboardList,
    CookingPot,
    HandPlatter,
    History,
    LayoutGrid,
    LogOut,
    Settings,
    Users,
    UtensilsCrossed,
    Wallet,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '../components/ui/Button';
import { cn } from '../components/ui/cn';

type StaffRole = 'admin' | 'kasir' | 'pramusaji';

interface StaffLayoutProps {
    children: ReactNode;
    restaurantName?: string;
    peran?: StaffRole;
}

const navigationByRole = {
    admin: [
        { href: '/dapur', label: 'Dapur', icon: CookingPot },
        { href: '/kasir', label: 'Kasir', icon: Wallet },
        { href: '/antar', label: 'Antar', icon: HandPlatter },
        { href: '/admin/menu', label: 'Menu', icon: ClipboardList },
        { href: '/admin/meja', label: 'Meja', icon: LayoutGrid },
        { href: '/admin/pengguna', label: 'Pengguna', icon: Users },
        { href: '/admin/shift', label: 'Shift', icon: History },
        { href: '/admin/pengaturan', label: 'Toko', icon: Settings },
    ],
    kasir: [{ href: '/kasir', label: 'Kasir', icon: Wallet }],
    pramusaji: [{ href: '/antar', label: 'Antar', icon: HandPlatter }],
} as const;

function roleHome(role: StaffRole): string {
    switch (role) {
        case 'kasir':
            return '/kasir';
        case 'pramusaji':
            return '/antar';
        default:
            return '/dapur';
    }
}

export default function StaffLayout({ children, restaurantName = 'Restoran Ku', peran }: StaffLayoutProps) {
    const path = usePage().url.split('?')[0] ?? '/';
    const role: StaffRole = peran === 'kasir' || peran === 'pramusaji' ? peran : 'admin';
    const navigation = navigationByRole[role];
    const home = roleHome(role);
    const isKitchen = path === '/dapur';
    const logout = (
        <Button variant="ghost" size="sm" onClick={() => router.post('/api/keluar', {})}>
            <LogOut className="size-4" aria-hidden />
            Keluar
        </Button>
    );

    return (
        <div className={cn('flex min-h-screen flex-col bg-canvas', isKitchen && 'h-screen overflow-hidden')}>
            <header className="border-b border-line bg-surface">
                <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 sm:flex-nowrap sm:px-6">
                    <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-start">
                        <Link
                            href={home}
                            className="flex min-h-11 min-w-0 items-center gap-2.5 rounded-button px-1 font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
                        >
                            <span className="grid size-8 shrink-0 place-items-center rounded-button bg-primary-600 text-white">
                                <UtensilsCrossed className="size-4" aria-hidden />
                            </span>
                            <span className="truncate">{restaurantName}</span>
                        </Link>
                        <div className="sm:hidden">{logout}</div>
                    </div>

                    <nav aria-label="Navigasi staf" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                        {navigation.map((item) => {
                            const active = path === item.href;
                            const Icon = item.icon;

                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-button px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2',
                                        active
                                            ? 'bg-primary-50 text-primary-700'
                                            : 'text-muted hover:bg-canvas hover:text-ink',
                                    )}
                                >
                                    <Icon className="size-4" aria-hidden />
                                    {item.label}
                                </Link>
                            );
                        })}
                    </nav>

                    <div className="hidden sm:block">{logout}</div>
                </div>
            </header>

            <main
                className={cn(
                    'mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6',
                    isKitchen && 'max-w-none min-h-0 overflow-y-auto px-4 py-4',
                )}
            >
                {children}
            </main>
        </div>
    );
}
