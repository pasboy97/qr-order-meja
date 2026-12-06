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
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '../components/ui/Button';
import { cn } from '../components/ui/cn';

type StaffRole = 'admin' | 'kasir' | 'pramusaji';

interface StaffLayoutProps {
    children: ReactNode;
    restaurantName?: string;
    peran?: StaffRole;
    stafEmail?: string | null;
}

interface NavItem {
    href: string;
    label: string;
    icon: LucideIcon;
}

const navigationByRole: Record<StaffRole, { operational: NavItem[]; management: NavItem[] }> = {
    admin: {
        operational: [
            { href: '/dapur', label: 'Dapur', icon: CookingPot },
            { href: '/kasir', label: 'Kasir', icon: Wallet },
            { href: '/antar', label: 'Antar', icon: HandPlatter },
        ],
        management: [
            { href: '/admin/menu', label: 'Menu', icon: ClipboardList },
            { href: '/admin/meja', label: 'Meja', icon: LayoutGrid },
            { href: '/admin/pengguna', label: 'Pengguna', icon: Users },
            { href: '/admin/shift', label: 'Shift', icon: History },
            { href: '/admin/pengaturan', label: 'Toko', icon: Settings },
        ],
    },
    kasir: {
        operational: [{ href: '/kasir', label: 'Kasir', icon: Wallet }],
        management: [],
    },
    pramusaji: {
        operational: [{ href: '/antar', label: 'Antar', icon: HandPlatter }],
        management: [],
    },
};

const roleLabels: Record<StaffRole, string> = {
    admin: 'Admin',
    kasir: 'Kasir',
    pramusaji: 'Pramusaji',
};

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

function initials(value: string): string {
    const parts = value.trim().split(/\s+/).filter(Boolean);

    if (parts.length === 0) {
        return 'ST';
    }

    if (parts.length === 1) {
        return parts[0]!.slice(0, 2).toUpperCase();
    }

    return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
}

function todayLabel(): string {
    return new Intl.DateTimeFormat('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(new Date());
}

function NavLink({ item, active }: { item: NavItem; active: boolean }) {
    const Icon = item.icon;

    return (
        <Link
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
                'flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                active ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900',
            )}
        >
            <span
                className={cn(
                    'grid size-8 shrink-0 place-items-center rounded-lg',
                    active ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-500',
                )}
            >
                <Icon className="size-4" aria-hidden />
            </span>
            <span className="truncate">{item.label}</span>
        </Link>
    );
}

export default function StaffLayout({ children, restaurantName = 'Restoran Ku', peran, stafEmail }: StaffLayoutProps) {
    const path = usePage().url.split('?')[0] ?? '/';
    const role: StaffRole = peran === 'kasir' || peran === 'pramusaji' ? peran : 'admin';
    const navigation = navigationByRole[role];
    const home = roleHome(role);
    const isKitchen = path === '/dapur';
    const isKasir = path === '/kasir';
    const displayName = stafEmail?.split('@')[0]?.replace(/[._-]+/g, ' ') ?? roleLabels[role];
    const avatar = initials(displayName);
    const logout = (
        <Button
            variant="ghost"
            size="sm"
            className="px-2"
            aria-label="Keluar"
            title="Keluar"
            onClick={() => router.post('/api/keluar', {})}
        >
            <LogOut className="size-4" aria-hidden />
        </Button>
    );

    return (
        <div className={cn('flex bg-gray-50', isKitchen ? 'h-screen overflow-hidden' : 'min-h-screen')}>
            <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-gray-200 bg-white lg:flex">
                <div className="flex items-center gap-3 border-b border-gray-100 px-5 py-4">
                    <Link
                        href={home}
                        className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
                            <UtensilsCrossed className="size-5" aria-hidden />
                        </span>
                        <span className="min-w-0">
                            <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">
                                QR Order Meja
                            </span>
                            <span className="block truncate text-sm font-extrabold text-gray-900">
                                {restaurantName}
                            </span>
                        </span>
                    </Link>
                </div>

                <nav aria-label="Navigasi staf" className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
                    <div className="space-y-1">
                        <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">
                            Operasional
                        </p>
                        {navigation.operational.map((item) => (
                            <NavLink key={item.href} item={item} active={path === item.href} />
                        ))}
                    </div>

                    {navigation.management.length > 0 && (
                        <div className="space-y-1">
                            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">
                                Manajemen
                            </p>
                            {navigation.management.map((item) => (
                                <NavLink key={item.href} item={item} active={path === item.href} />
                            ))}
                        </div>
                    )}
                </nav>

                <div className="border-t border-gray-100 p-3">
                    <div className="flex items-center gap-3 rounded-xl bg-gray-50 p-2.5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-extrabold text-brand-700">
                            {avatar}
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-gray-800">{displayName}</p>
                            <p className="truncate text-[10px] text-gray-500">{stafEmail ?? roleLabels[role]}</p>
                        </div>
                        {logout}
                    </div>
                </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-30 shrink-0 border-b border-gray-200 bg-white/95 backdrop-blur">
                    <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
                        <div className="flex min-w-0 items-center gap-3">
                            <Link
                                href={home}
                                className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white shadow-sm lg:hidden"
                                aria-label="Kembali ke halaman utama"
                            >
                                <UtensilsCrossed className="size-5" aria-hidden />
                            </Link>
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">
                                    Area Staf
                                </p>
                                <p className="truncate text-sm font-extrabold text-gray-900">{restaurantName}</p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="hidden rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-700 sm:inline-flex">
                                {roleLabels[role]}
                            </span>
                            <span className="hidden rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 md:inline-flex">
                                {todayLabel()}
                            </span>
                            <span className="grid size-9 place-items-center rounded-full bg-brand-100 text-xs font-extrabold text-brand-700">
                                {avatar}
                            </span>
                            <div className="lg:hidden">{logout}</div>
                        </div>
                    </div>

                    <div className="border-t border-gray-100 px-3 py-2 lg:hidden">
                        <nav aria-label="Navigasi staf seluler" className="flex gap-1 overflow-x-auto no-scrollbar">
                            {[...navigation.operational, ...navigation.management].map((item) => {
                                const Icon = item.icon;
                                const active = path === item.href;

                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        aria-current={active ? 'page' : undefined}
                                        className={cn(
                                            'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors',
                                            active ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-50',
                                        )}
                                    >
                                        <Icon className="size-3.5" aria-hidden />
                                        {item.label}
                                    </Link>
                                );
                            })}
                        </nav>
                    </div>
                </header>

                <main
                    className={cn(
                        'min-w-0 flex-1',
                        isKitchen && 'min-h-0 overflow-y-auto p-4 lg:overflow-hidden',
                        isKasir && 'min-h-0 overflow-y-auto bg-gray-100 p-0',
                        !isKitchen && !isKasir && 'overflow-y-auto p-4 sm:p-6',
                    )}
                >
                    {isKitchen || isKasir ? children : <div className="mx-auto w-full max-w-7xl">{children}</div>}
                </main>
            </div>
        </div>
    );
}
