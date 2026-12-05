import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export interface CartModifier {
    grupId: number;
    opsiId: number;
    namaGrup: string;
    namaOpsi: string;
    hargaTambahan: number;
}

export interface CartLine {
    key: string;
    menuId: number;
    quantity: number;
    modifiers: CartModifier[];
    catatan: string;
}

export const CART_MAX_QUANTITY = 20;

interface CartContextValue {
    lines: CartLine[];
    itemCount: number;
    addLine: (menuId: number, modifiers?: CartModifier[], catatan?: string, quantity?: number) => void;
    saveLine: (
        previousKey: string | null,
        menuId: number,
        modifiers: CartModifier[],
        catatan: string,
        quantity: number,
    ) => void;
    setQuantity: (key: string, quantity: number) => void;
    removeLine: (key: string) => void;
    reduceLast: (menuId: number) => void;
    quantityForMenu: (menuId: number) => number;
    clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function storageKey(tableToken: string): string {
    return `qr-order-meja:keranjang:${tableToken}`;
}

function normalizeNote(catatan: string): string {
    return catatan.trim();
}

function lineKey(menuId: number, modifiers: CartModifier[], catatan: string): string {
    const optionIds = modifiers
        .map((modifier) => modifier.opsiId)
        .sort((left, right) => left - right)
        .join(',');
    const note = normalizeNote(catatan);

    return `${menuId}:${optionIds}:${note}`;
}

function isModifier(value: unknown): value is CartModifier {
    if (typeof value !== 'object' || value === null) {
        return false;
    }

    const modifier = value as Record<string, unknown>;

    return (
        typeof modifier.grupId === 'number' &&
        Number.isInteger(modifier.grupId) &&
        typeof modifier.opsiId === 'number' &&
        Number.isInteger(modifier.opsiId) &&
        typeof modifier.namaGrup === 'string' &&
        typeof modifier.namaOpsi === 'string' &&
        typeof modifier.hargaTambahan === 'number' &&
        Number.isFinite(modifier.hargaTambahan)
    );
}

function normalizeLine(value: unknown): CartLine | null {
    if (typeof value !== 'object' || value === null) {
        return null;
    }

    const candidate = value as Record<string, unknown>;
    const menuId = candidate.menuId;
    const quantity = candidate.quantity;

    if (typeof menuId !== 'number' || !Number.isInteger(menuId) || menuId <= 0) {
        return null;
    }

    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > CART_MAX_QUANTITY) {
        return null;
    }

    const modifiers = Array.isArray(candidate.modifiers) ? candidate.modifiers.filter(isModifier) : [];
    const catatan = typeof candidate.catatan === 'string' ? normalizeNote(candidate.catatan) : '';
    const key =
        typeof candidate.key === 'string' && candidate.key ? candidate.key : lineKey(menuId, modifiers, catatan);

    return { key, menuId, quantity, modifiers, catatan };
}

function readCart(tableToken: string): CartLine[] {
    if (typeof window === 'undefined') {
        return [];
    }

    try {
        const raw = window.localStorage.getItem(storageKey(tableToken));

        if (!raw) {
            return [];
        }

        const parsed: unknown = JSON.parse(raw);

        if (!Array.isArray(parsed)) {
            return [];
        }

        const seen = new Set<string>();
        const lines: CartLine[] = [];

        for (const entry of parsed) {
            const line = normalizeLine(entry);

            if (!line || seen.has(line.key)) {
                continue;
            }

            seen.add(line.key);
            lines.push(line);
        }

        return lines;
    } catch (error) {
        console.error('Keranjang tidak dapat dibaca dari penyimpanan browser.', error);
        return [];
    }
}

interface CartProviderProps {
    tableToken?: string;
    children: ReactNode;
}

export function CartProvider({ tableToken, children }: CartProviderProps) {
    const [lines, setLines] = useState<CartLine[]>(() => (tableToken ? readCart(tableToken) : []));

    useEffect(() => {
        if (!tableToken) {
            return;
        }

        try {
            window.localStorage.setItem(storageKey(tableToken), JSON.stringify(lines));
        } catch (error) {
            console.error('Keranjang tidak dapat disimpan di penyimpanan browser.', error);
        }
    }, [lines, tableToken]);

    const value = useMemo<CartContextValue>(() => {
        const addLine = (menuId: number, modifiers: CartModifier[] = [], catatan = '', quantity = 1) => {
            const key = lineKey(menuId, modifiers, catatan);
            const jumlah = Math.min(CART_MAX_QUANTITY, Math.max(1, quantity));

            setLines((current) => {
                const existing = current.find((line) => line.key === key);

                if (!existing) {
                    return [...current, { key, menuId, quantity: jumlah, modifiers, catatan: normalizeNote(catatan) }];
                }

                return current.map((line) =>
                    line.key === key
                        ? { ...line, quantity: Math.min(CART_MAX_QUANTITY, line.quantity + jumlah) }
                        : line,
                );
            });
        };

        const saveLine = (
            previousKey: string | null,
            menuId: number,
            modifiers: CartModifier[],
            catatan: string,
            quantity: number,
        ) => {
            const key = lineKey(menuId, modifiers, catatan);
            const jumlah = Math.min(CART_MAX_QUANTITY, Math.max(1, quantity));
            const note = normalizeNote(catatan);

            setLines((current) => {
                const withoutPrevious = previousKey ? current.filter((line) => line.key !== previousKey) : current;
                const existing = withoutPrevious.find((line) => line.key === key);

                if (existing) {
                    return withoutPrevious.map((line) =>
                        line.key === key ? { ...line, quantity: jumlah, modifiers, catatan: note } : line,
                    );
                }

                return [...withoutPrevious, { key, menuId, quantity: jumlah, modifiers, catatan: note }];
            });
        };

        const setQuantity = (key: string, quantity: number) => {
            if (quantity <= 0) {
                setLines((current) => current.filter((line) => line.key !== key));
                return;
            }

            const jumlah = Math.min(CART_MAX_QUANTITY, quantity);

            setLines((current) => current.map((line) => (line.key === key ? { ...line, quantity: jumlah } : line)));
        };

        const removeLine = (key: string) => {
            setLines((current) => current.filter((line) => line.key !== key));
        };

        const reduceLast = (menuId: number) => {
            setLines((current) => {
                const index = [...current].reverse().findIndex((line) => line.menuId === menuId);

                if (index === -1) {
                    return current;
                }

                const targetIndex = current.length - 1 - index;
                const target = current[targetIndex];

                if (!target) {
                    return current;
                }

                if (target.quantity <= 1) {
                    return current.filter((_, lineIndex) => lineIndex !== targetIndex);
                }

                return current.map((line, lineIndex) =>
                    lineIndex === targetIndex ? { ...line, quantity: line.quantity - 1 } : line,
                );
            });
        };

        return {
            lines,
            itemCount: lines.reduce((total, line) => total + line.quantity, 0),
            addLine,
            saveLine,
            setQuantity,
            removeLine,
            reduceLast,
            quantityForMenu: (menuId: number) =>
                lines.reduce((total, line) => (line.menuId === menuId ? total + line.quantity : total), 0),
            clearCart: () => setLines([]),
        };
    }, [lines]);

    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
    const cart = useContext(CartContext);

    if (!cart) {
        throw new Error('useCart harus dipakai di dalam CartProvider.');
    }

    return cart;
}
