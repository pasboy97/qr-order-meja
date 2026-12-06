import { Clock3, MapPin, UtensilsCrossed } from 'lucide-react';

import { cn } from './ui/cn';

interface CustomerHeaderProps {
    restaurantName: string;
    jamBuka: string;
    tableName?: string | null;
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

export function CustomerHeader({ restaurantName, jamBuka, tableName }: CustomerHeaderProps) {
    const open = isStoreOpen(jamBuka);

    return (
        <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/95 backdrop-blur">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
                        <UtensilsCrossed className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">Menu digital</p>
                        <h1 className="truncate text-base font-extrabold leading-tight text-gray-900">
                            {restaurantName}
                        </h1>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-gray-500">
                            <Clock3 className="size-3.5" aria-hidden />
                            Buka {jamBuka}
                            <span
                                className={cn(
                                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold',
                                    open ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600',
                                )}
                            >
                                <span
                                    className={cn('size-1.5 rounded-full', open ? 'bg-emerald-500' : 'bg-gray-400')}
                                    aria-hidden
                                />
                                {open ? 'Buka' : 'Tutup'}
                            </span>
                        </p>
                    </div>
                </div>

                {tableName && (
                    <div className="flex shrink-0 items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-brand-700">
                        <MapPin className="size-4" aria-hidden />
                        <div>
                            <p className="text-[9px] font-bold uppercase tracking-wide text-brand-500">
                                {tableName === 'Take Away' ? 'Tipe' : 'Meja'}
                            </p>
                            <p className="text-sm font-extrabold leading-tight">{tableName}</p>
                        </div>
                    </div>
                )}
            </div>
        </header>
    );
}
