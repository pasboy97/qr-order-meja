import { useState } from 'react';

import { cn } from '../ui/cn';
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

function hasRequiredModifier(menu: MenuForOrder): boolean {
    return menu.modifierGroups.some((group) => group.wajib);
}

interface OrderPickerProps {
    menu: MenuForOrder[];
    onPick: (menu: MenuForOrder) => void;
    onQuickAdd: (menu: MenuForOrder) => void;
}

export function OrderPicker({ menu, onPick, onQuickAdd }: OrderPickerProps) {
    const [category, setCategory] = useState('Semua');
    const [search, setSearch] = useState('');
    const categories = ['Semua', ...Array.from(new Set(menu.map((item) => item.kategori)))];
    const keyword = search.trim().toLowerCase();
    const filtered = menu.filter((item) => {
        const matchesCategory = category === 'Semua' || item.kategori === category;
        const matchesSearch =
            !keyword || item.nama.toLowerCase().includes(keyword) || item.kategori.toLowerCase().includes(keyword);

        return matchesCategory && matchesSearch;
    });

    return (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-sm font-extrabold text-gray-900">1. Pilih Menu</h2>
                <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Cari menu cepat..."
                    className="min-h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15 sm:w-64"
                />
            </div>

            <div className="flex flex-wrap gap-1.5">
                {categories.map((value) => (
                    <button
                        key={value}
                        type="button"
                        onClick={() => setCategory(value)}
                        className={cn(
                            'min-h-10 rounded-full px-3 py-1 text-[11px] font-bold transition-colors lg:min-h-0',
                            category === value
                                ? 'bg-brand-600 text-white shadow-sm'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                        )}
                    >
                        {value}
                    </button>
                ))}
            </div>

            <div className="grid max-h-[52vh] min-h-0 grid-cols-1 gap-2.5 overflow-y-auto pr-1 lg:max-h-[calc(100vh-27rem)] lg:grid-cols-2">
                {filtered.map((item) => (
                    <div
                        key={item.id}
                        className={cn(
                            'flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors',
                            item.tersedia
                                ? 'border-gray-200 bg-gray-50/60 hover:border-brand-400'
                                : 'border-gray-200 bg-gray-50 opacity-50',
                        )}
                    >
                        <div className="min-w-0 pr-2">
                            <div className="flex items-center gap-1.5">
                                <p className="truncate text-sm font-bold text-gray-900">{item.nama}</p>
                                {!item.tersedia && (
                                    <span className="shrink-0 rounded-full bg-gray-200 px-1.5 py-0.5 text-[10px] font-bold text-gray-500">
                                        Habis
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-gray-500">
                                {item.kategori} •{' '}
                                <span className="font-bold text-gray-700">{formatRupiah(item.harga)}</span>
                            </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                            <button
                                type="button"
                                disabled={!item.tersedia}
                                onClick={() => onPick(item)}
                                className="min-h-10 rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-semibold text-gray-600 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-50"
                                title="Pilih modifier dan catatan"
                            >
                                Opsi
                            </button>
                            <button
                                type="button"
                                disabled={!item.tersedia}
                                onClick={() => (hasRequiredModifier(item) ? onPick(item) : onQuickAdd(item))}
                                className="grid size-10 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white shadow-sm hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-not-allowed disabled:bg-brand-300 lg:size-7"
                                title={
                                    hasRequiredModifier(item) ? 'Pilih modifier wajib terlebih dahulu' : 'Tambah cepat'
                                }
                                aria-label={`Tambah cepat ${item.nama}`}
                            >
                                +
                            </button>
                        </div>
                    </div>
                ))}
            </div>

            {filtered.length === 0 && <p className="py-6 text-center text-xs text-gray-400">Menu tidak ditemukan.</p>}
        </div>
    );
}
