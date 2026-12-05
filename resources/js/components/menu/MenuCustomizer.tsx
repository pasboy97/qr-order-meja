import { Check, ImageOff, Minus, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { formatRupiah } from '../../lib/format';
import type { CartModifier } from '../../contexts/CartContext';
import { CART_MAX_QUANTITY } from '../../contexts/CartContext';

export interface MenuModifierOption {
    id: number;
    nama: string;
    hargaTambahan: number;
}

export interface MenuModifierGroup {
    id: number;
    nama: string;
    wajib: boolean;
    maksPilih: number;
    opsi: MenuModifierOption[];
}

export interface MenuForOrder {
    id: number;
    nama: string;
    deskripsi: string | null;
    kategori: string;
    harga: number;
    fotoUrl: string | null;
    gambarUrl: string | null;
    tersedia: boolean;
    terjual: number;
    modifierGroups: MenuModifierGroup[];
}

export interface MenuSelection {
    modifiers: CartModifier[];
    catatan: string;
    quantity: number;
}

interface MenuCustomizerProps {
    menu: MenuForOrder;
    initial?: MenuSelection | null;
    onClose: () => void;
    onSubmit: (selection: MenuSelection) => void;
    submitLabel?: string;
}

function initialSelection(menu: MenuForOrder, initial?: MenuSelection | null): Record<number, number[]> {
    const selected: Record<number, number[]> = {};

    for (const modifier of initial?.modifiers ?? []) {
        const group = menu.modifierGroups.find((group) => group.id === modifier.grupId);
        const option = group?.opsi.find((option) => option.id === modifier.opsiId);

        if (!group || !option) {
            continue;
        }

        selected[group.id] = [...(selected[group.id] ?? []), option.id];
    }

    return selected;
}

export function MenuCustomizer({ menu, initial, onClose, onSubmit, submitLabel = 'Tambah' }: MenuCustomizerProps) {
    const [selected, setSelected] = useState<Record<number, number[]>>(() => initialSelection(menu, initial));
    const [catatan, setCatatan] = useState(initial?.catatan ?? '');
    const [quantity, setQuantity] = useState(initial?.quantity ?? 1);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };

        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [onClose]);

    const chosenModifiers = useMemo(() => {
        const modifiers: CartModifier[] = [];

        for (const group of menu.modifierGroups) {
            const selectedIds = selected[group.id] ?? [];

            for (const option of group.opsi) {
                if (!selectedIds.includes(option.id)) {
                    continue;
                }

                modifiers.push({
                    grupId: group.id,
                    opsiId: option.id,
                    namaGrup: group.nama,
                    namaOpsi: option.nama,
                    hargaTambahan: option.hargaTambahan,
                });
            }
        }

        return modifiers;
    }, [menu.modifierGroups, selected]);

    const unitPrice = menu.harga + chosenModifiers.reduce((sum, modifier) => sum + modifier.hargaTambahan, 0);
    const total = unitPrice * quantity;
    const foto = menu.fotoUrl ?? menu.gambarUrl;

    function toggleOption(group: MenuModifierGroup, option: MenuModifierOption) {
        setError(null);
        setSelected((current) => {
            const selectedIds = current[group.id] ?? [];
            const alreadySelected = selectedIds.includes(option.id);

            if (alreadySelected) {
                return { ...current, [group.id]: selectedIds.filter((id) => id !== option.id) };
            }

            if (group.maksPilih === 1) {
                return { ...current, [group.id]: [option.id] };
            }

            if (group.maksPilih > 0 && selectedIds.length >= group.maksPilih) {
                return current;
            }

            return { ...current, [group.id]: [...selectedIds, option.id] };
        });
    }

    function submit() {
        for (const group of menu.modifierGroups) {
            const count = (selected[group.id] ?? []).length;

            if (group.wajib && count === 0) {
                setError(`Pilih ${group.nama} terlebih dahulu.`);
                return;
            }

            if (group.maksPilih > 0 && count > group.maksPilih) {
                setError(`${group.nama} maksimal ${group.maksPilih} pilihan.`);
                return;
            }
        }

        onSubmit({ modifiers: chosenModifiers, catatan: catatan.trim(), quantity });
    }

    return createPortal(
        <div
            role="presentation"
            className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-4"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                    onClose();
                }
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="menu-detail-title"
                className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-card border border-line bg-surface shadow-card sm:rounded-card"
            >
                <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                    <div>
                        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Detail menu</p>
                        <h2 id="menu-detail-title" className="text-lg font-bold text-ink">
                            {menu.nama}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup detail menu"
                        autoFocus
                        className="grid size-11 shrink-0 place-items-center rounded-button text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                    >
                        <X className="size-5" aria-hidden />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto">
                    <div className="relative aspect-[16/10] bg-canvas">
                        {foto ? (
                            <img src={foto} alt={menu.nama} className="size-full object-cover" />
                        ) : (
                            <div className="flex size-full flex-col items-center justify-center gap-2 text-muted">
                                <ImageOff className="size-10" aria-hidden />
                                <p className="text-sm">Foto belum tersedia</p>
                            </div>
                        )}
                    </div>

                    <div className="space-y-5 p-4">
                        <div className="space-y-1">
                            <div className="flex items-start justify-between gap-3">
                                <h3 className="text-xl font-bold text-ink">{menu.nama}</h3>
                                <p className="shrink-0 font-bold text-red-700">{formatRupiah(menu.harga)}</p>
                            </div>
                            {menu.deskripsi && <p className="text-sm text-muted">{menu.deskripsi}</p>}
                        </div>

                        {menu.modifierGroups.map((group) => {
                            const selectedIds = selected[group.id] ?? [];

                            return (
                                <fieldset key={group.id} className="space-y-2">
                                    <legend className="flex w-full flex-wrap items-center justify-between gap-2 text-sm font-bold text-ink">
                                        <span>
                                            {group.nama}
                                            {group.wajib && <span className="ml-1 text-error">*</span>}
                                        </span>
                                        <span className="text-xs font-medium text-muted">
                                            {group.wajib ? 'Wajib' : 'Opsional'}
                                            {group.maksPilih > 1 ? `, maks ${group.maksPilih}` : ''}
                                        </span>
                                    </legend>

                                    <div className="space-y-2">
                                        {group.opsi.map((option) => {
                                            const checked = selectedIds.includes(option.id);
                                            const disabled =
                                                !checked &&
                                                group.maksPilih > 1 &&
                                                selectedIds.length >= group.maksPilih;

                                            return (
                                                <button
                                                    key={option.id}
                                                    type="button"
                                                    role={group.maksPilih === 1 ? 'radio' : 'checkbox'}
                                                    aria-checked={checked}
                                                    disabled={disabled}
                                                    onClick={() => toggleOption(group, option)}
                                                    className={cn(
                                                        'flex min-h-12 w-full items-center justify-between gap-3 rounded-button border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-50',
                                                        checked
                                                            ? 'border-red-300 bg-red-50 text-red-900'
                                                            : 'border-line bg-surface text-ink hover:border-red-300 hover:bg-canvas',
                                                    )}
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <span
                                                            className={cn(
                                                                'grid size-5 shrink-0 place-items-center border',
                                                                group.maksPilih === 1 ? 'rounded-full' : 'rounded',
                                                                checked
                                                                    ? 'border-red-600 bg-red-600 text-white'
                                                                    : 'border-line bg-surface text-transparent',
                                                            )}
                                                        >
                                                            <Check className="size-3.5" aria-hidden />
                                                        </span>
                                                        {option.nama}
                                                    </span>
                                                    {option.hargaTambahan > 0 && (
                                                        <span className="shrink-0 font-semibold text-red-700">
                                                            +{formatRupiah(option.hargaTambahan)}
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </fieldset>
                            );
                        })}

                        <div className="space-y-1.5">
                            <label htmlFor="catatan-item" className="block text-sm font-bold text-ink">
                                Catatan item
                            </label>
                            <textarea
                                id="catatan-item"
                                rows={2}
                                maxLength={500}
                                value={catatan}
                                onChange={(event) => setCatatan(event.target.value)}
                                placeholder="Contoh: tanpa sambal, es sedikit."
                                className="w-full rounded-button border border-line bg-surface px-3.5 py-2.5 text-base text-ink transition-colors placeholder:text-muted/60 hover:border-red-300 focus-visible:border-red-600 focus-visible:ring-2 focus-visible:ring-red-600/20 focus-visible:outline-none"
                            />
                        </div>
                    </div>
                </div>

                <div className="space-y-3 border-t border-line bg-surface p-4">
                    {error && (
                        <p
                            role="alert"
                            className="rounded-button border border-error/30 bg-error/10 px-3 py-2 text-sm text-error-strong"
                        >
                            {error}
                        </p>
                    )}

                    <div className="flex items-center justify-between gap-3">
                        <div className="inline-flex items-center rounded-button border border-line bg-surface">
                            <button
                                type="button"
                                onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                                disabled={quantity <= 1}
                                aria-label={`Kurangi jumlah ${menu.nama}`}
                                className="grid size-11 place-items-center rounded-l-button text-muted transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-muted/40"
                            >
                                <Minus className="size-4" aria-hidden />
                            </button>
                            <span className="min-w-10 text-center text-sm font-bold tabular-nums text-ink">
                                {quantity}
                            </span>
                            <button
                                type="button"
                                onClick={() => setQuantity((current) => Math.min(CART_MAX_QUANTITY, current + 1))}
                                disabled={quantity >= CART_MAX_QUANTITY}
                                aria-label={`Tambah jumlah ${menu.nama}`}
                                className="grid size-11 place-items-center rounded-r-button text-muted transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-muted/40"
                            >
                                <Plus className="size-4" aria-hidden />
                            </button>
                        </div>

                        <Button
                            type="button"
                            variant="customer"
                            size="lg"
                            className="flex-1"
                            disabled={!menu.tersedia}
                            onClick={submit}
                        >
                            {submitLabel} - {formatRupiah(total)}
                        </Button>
                    </div>
                    {!menu.tersedia && <p className="text-center text-sm text-error">Menu sedang habis.</p>}
                </div>
            </div>
        </div>,
        document.body,
    );
}
