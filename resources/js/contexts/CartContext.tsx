import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export interface CartLine {
    menuId: number;
    quantity: number;
}

export const CART_MAX_QUANTITY = 20;

interface CartContextValue {
    lines: CartLine[];
    itemCount: number;
    addItem: (menuId: number) => void;
    decreaseItem: (menuId: number) => void;
    clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function storageKey(tableToken: string): string {
    return `qr-order-meja:keranjang:${tableToken}`;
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

        const seen = new Set<number>();
        const lines: CartLine[] = [];

        for (const entry of parsed) {
            if (typeof entry !== 'object' || entry === null) {
                continue;
            }

            const candidate = entry as Record<string, unknown>;
            const menuId = candidate.menuId;
            const quantity = candidate.quantity;

            if (
                typeof menuId !== 'number' ||
                !Number.isInteger(menuId) ||
                seen.has(menuId) ||
                typeof quantity !== 'number' ||
                !Number.isInteger(quantity) ||
                quantity < 1 ||
                quantity > CART_MAX_QUANTITY
            ) {
                continue;
            }

            seen.add(menuId);
            lines.push({ menuId, quantity });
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
        const addItem = (menuId: number) => {
            setLines((current) => {
                const existing = current.find((line) => line.menuId === menuId);

                if (!existing) {
                    return [...current, { menuId, quantity: 1 }];
                }

                if (existing.quantity >= CART_MAX_QUANTITY) {
                    return current;
                }

                return current.map((line) =>
                    line.menuId === menuId ? { ...line, quantity: line.quantity + 1 } : line,
                );
            });
        };

        const decreaseItem = (menuId: number) => {
            setLines((current) => {
                const existing = current.find((line) => line.menuId === menuId);

                if (!existing) {
                    return current;
                }

                if (existing.quantity <= 1) {
                    return current.filter((line) => line.menuId !== menuId);
                }

                return current.map((line) =>
                    line.menuId === menuId ? { ...line, quantity: line.quantity - 1 } : line,
                );
            });
        };

        return {
            lines,
            itemCount: lines.reduce((total, line) => total + line.quantity, 0),
            addItem,
            decreaseItem,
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
