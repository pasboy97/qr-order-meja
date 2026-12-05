import { ImageOff } from 'lucide-react';

import { Button } from '../ui/Button';
import { formatRupiah } from '../../lib/format';
import type { CartModifier } from '../../contexts/CartContext';
import type { MenuForOrder } from '../menu/MenuCustomizer';

export interface DraftLine {
    key: string;
    menuId: number;
    quantity: number;
    modifiers: CartModifier[];
    catatan: string;
}

export function draftKey(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function modifierText(modifiers: ReadonlyArray<{ namaOpsi: string; hargaTambahan: number }>): string {
    return modifiers
        .map((modifier) =>
            modifier.hargaTambahan > 0
                ? `${modifier.namaOpsi} (+${formatRupiah(modifier.hargaTambahan)})`
                : modifier.namaOpsi,
        )
        .join(', ');
}

interface OrderPickerProps {
    menu: MenuForOrder[];
    onPick: (menu: MenuForOrder) => void;
}

export function OrderPicker({ menu, onPick }: OrderPickerProps) {
    return (
        <div className="space-y-3">
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {menu.map((item) => {
                    const foto = item.fotoUrl ?? item.gambarUrl;

                    return (
                        <div
                            key={item.id}
                            className="flex items-center gap-3 rounded-button border border-line bg-surface p-2.5"
                        >
                            <div className="size-12 shrink-0 overflow-hidden rounded-button bg-canvas">
                                {foto ? (
                                    <img src={foto} alt={item.nama} loading="lazy" className="size-full object-cover" />
                                ) : (
                                    <div className="grid size-full place-items-center text-muted">
                                        <ImageOff className="size-4" aria-hidden />
                                    </div>
                                )}
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-ink">{item.nama}</p>
                                <p className="text-xs text-muted">
                                    {item.kategori} · {formatRupiah(item.harga)}
                                </p>
                            </div>
                            <Button type="button" size="sm" variant="secondary" onClick={() => onPick(item)}>
                                Pilih
                            </Button>
                        </div>
                    );
                })}
            </div>

            {menu.length === 0 && <p className="text-sm text-muted">Belum ada menu yang tersedia.</p>}
        </div>
    );
}
