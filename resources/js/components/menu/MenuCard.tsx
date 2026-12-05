import { ImageOff, Minus, Plus } from 'lucide-react';

import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { formatRupiah } from '../../lib/format';
import type { MenuForOrder } from './MenuCustomizer';

interface MenuCardProps {
    menu: MenuForOrder;
    quantity: number;
    onOpen: (menu: MenuForOrder) => void;
    onDecrease: (menu: MenuForOrder) => void;
    onQuickAdd: (menu: MenuForOrder) => void;
    compact?: boolean;
}

export function MenuCard({ menu, quantity, onOpen, onDecrease, onQuickAdd, compact = false }: MenuCardProps) {
    const foto = menu.fotoUrl ?? menu.gambarUrl;

    return (
        <article
            className={cn(
                'flex flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card',
                !menu.tersedia && 'opacity-80',
            )}
        >
            <button
                type="button"
                onClick={() => onOpen(menu)}
                className="group relative block w-full overflow-hidden bg-canvas text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset"
                aria-label={`Lihat detail ${menu.nama}`}
            >
                <div className={cn('relative w-full', compact ? 'aspect-[4/3]' : 'aspect-[5/4]')}>
                    {foto ? (
                        <img
                            src={foto}
                            alt={menu.nama}
                            loading="lazy"
                            className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                    ) : (
                        <div className="flex size-full flex-col items-center justify-center gap-1.5 text-muted">
                            <ImageOff className="size-7" aria-hidden />
                            <span className="px-2 text-center text-xs">Foto belum tersedia</span>
                        </div>
                    )}
                    {!menu.tersedia && (
                        <span className="absolute top-2 left-2 rounded-full bg-error px-2.5 py-1 text-xs font-bold text-white">
                            Habis
                        </span>
                    )}
                    {menu.terjual > 0 && menu.tersedia && (
                        <span className="absolute top-2 right-2 rounded-full bg-white/95 px-2 py-1 text-[11px] font-bold text-primary-700 shadow-card">
                            {menu.terjual} terjual
                        </span>
                    )}
                </div>
            </button>

            <div className="flex flex-1 flex-col gap-2 p-3">
                <button type="button" onClick={() => onOpen(menu)} className="min-w-0 text-left">
                    <h3 className={cn('font-bold text-ink', compact ? 'text-sm' : 'text-base')}>{menu.nama}</h3>
                </button>
                {!compact && menu.deskripsi && <p className="line-clamp-2 text-xs text-muted">{menu.deskripsi}</p>}
                <p className="mt-auto font-bold text-primary-700">{formatRupiah(menu.harga)}</p>

                {quantity > 0 ? (
                    <div className="inline-flex w-full items-center justify-between rounded-button border border-line bg-surface">
                        <button
                            type="button"
                            onClick={() => onDecrease(menu)}
                            aria-label={`Kurangi jumlah ${menu.nama}`}
                            className="grid size-10 place-items-center rounded-l-button text-muted transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset"
                        >
                            <Minus className="size-4" aria-hidden />
                        </button>
                        <span className="min-w-8 text-center text-sm font-bold tabular-nums text-ink">{quantity}</span>
                        <button
                            type="button"
                            onClick={() => (menu.modifierGroups.length > 0 ? onOpen(menu) : onQuickAdd(menu))}
                            aria-label={`Tambah jumlah ${menu.nama}`}
                            className="grid size-10 place-items-center rounded-r-button text-muted transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset"
                        >
                            <Plus className="size-4" aria-hidden />
                        </button>
                    </div>
                ) : (
                    <Button
                        type="button"
                        size="sm"
                        fullWidth
                        disabled={!menu.tersedia}
                        onClick={() => onOpen(menu)}
                        aria-label={`Tambah ${menu.nama}`}
                    >
                        <Plus className="size-4" aria-hidden />
                        Tambah
                    </Button>
                )}
            </div>
        </article>
    );
}
