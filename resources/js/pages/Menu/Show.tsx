import { router } from '@inertiajs/react';
import { ImageOff, Minus, Plus } from 'lucide-react';
import { useState } from 'react';

import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/Card';
import { Tabs } from '../../components/ui/Tabs';
import type { TabItem } from '../../components/ui/Tabs';
import { CART_MAX_QUANTITY, useCart } from '../../contexts/CartContext';
import { formatRupiah } from '../../lib/format';

interface MenuItem {
    id: number;
    nama: string;
    deskripsi: string | null;
    kategori: string;
    harga: number;
    gambarUrl: string | null;
    tersedia: boolean;
}

interface Props {
    tableName: string | null;
    tableToken: string | null;
    menus: MenuItem[];
    error?: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isOrderResponse(value: unknown): value is { kode: string } {
    if (!isRecord(value)) {
        return false;
    }

    return typeof value.kode === 'string' && value.kode.length > 0;
}

function readErrorMessage(value: unknown): string | null {
    if (!isRecord(value) || typeof value.message !== 'string' || !value.message.trim()) {
        return null;
    }

    return value.message;
}

export default function Show({ tableName, tableToken, menus, error }: Props) {
    const [category, setCategory] = useState('Semua');
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const cart = useCart();
    const categoryTabs: ReadonlyArray<TabItem<string>> = [
        { value: 'Semua', label: 'Semua' },
        ...Array.from(new Set(menus.map((item) => item.kategori))).map((value) => ({ value, label: value })),
    ];
    const visibleMenus = category === 'Semua' ? menus : menus.filter((item) => item.kategori === category);
    const cartItems = cart.lines.flatMap((line) => {
        const menu = menus.find((item) => item.id === line.menuId);

        return menu ? [{ ...menu, quantity: line.quantity }] : [];
    });
    const total = cartItems.reduce((sum, item) => sum + item.harga * item.quantity, 0);

    const submitOrder = async () => {
        if (!tableToken || cartItems.length === 0) {
            return;
        }

        setSubmitting(true);
        setSubmitError(null);

        try {
            const response = await fetch('/api/pesanan', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    tokenMeja: tableToken,
                    items: cartItems.map((item) => ({ menuId: item.id, jumlah: item.quantity })),
                }),
            });
            const payload: unknown = await response.json().catch(() => null);

            if (response.status === 429) {
                throw new Error('Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.');
            }

            if (!response.ok) {
                throw new Error(readErrorMessage(payload) ?? 'Pesanan belum bisa dikirim. Coba lagi.');
            }

            if (!isOrderResponse(payload)) {
                throw new Error('Pesanan dibuat, tetapi kode pesanan tidak diterima. Muat ulang halaman ini.');
            }

            cart.clearCart();
            router.visit(`/pesanan/${encodeURIComponent(payload.kode)}`);
        } catch (submitFailure) {
            console.error('Gagal mengirim pesanan.', submitFailure);
            setSubmitError(
                submitFailure instanceof Error
                    ? submitFailure.message
                    : 'Pesanan belum bisa dikirim. Periksa koneksi lalu coba lagi.',
            );
        } finally {
            setSubmitting(false);
        }
    };

    if (error) {
        return (
            <div className="space-y-6">
                <PageHeader eyebrow="Menu" title="Meja tidak ditemukan" />
                <Card>
                    <CardContent>
                        <p className="text-muted">{error}</p>
                    </CardContent>
                </Card>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow="Menu"
                title={`${tableName ?? 'Meja'}, silakan pilih menu`}
                description="Pilih menu favorit Anda, atur jumlahnya di keranjang, lalu lanjutkan pembayaran."
            />

            <Tabs items={categoryTabs} value={category} onChange={setCategory} label="Kategori menu" />

            {visibleMenus.length === 0 ? (
                <Card>
                    <CardContent>
                        <p className="text-muted">Belum ada menu yang bisa dipesan saat ini.</p>
                    </CardContent>
                </Card>
            ) : (
                <section aria-label={`Menu ${category}`} className="grid gap-4 sm:grid-cols-2">
                    {visibleMenus.map((item) => (
                        <Card key={item.id} className="flex flex-col overflow-hidden">
                            <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden bg-canvas">
                                {item.gambarUrl ? (
                                    <img
                                        src={item.gambarUrl}
                                        alt={item.nama}
                                        loading="lazy"
                                        className="size-full object-cover"
                                    />
                                ) : (
                                    <div className="text-center text-muted">
                                        <ImageOff className="mx-auto size-8" aria-hidden />
                                        <p className="mt-2 text-xs">Foto belum tersedia</p>
                                    </div>
                                )}
                                {!item.tersedia && (
                                    <span className="absolute top-3 left-3 rounded-full bg-error px-2.5 py-1 text-xs font-bold text-white">
                                        Habis
                                    </span>
                                )}
                            </div>

                            <CardContent className="flex flex-1 flex-col gap-4">
                                <div className="space-y-1">
                                    <div className="flex items-start justify-between gap-3">
                                        <h2 className="text-lg font-bold text-ink">{item.nama}</h2>
                                        <p className="shrink-0 font-bold text-primary-700">
                                            {formatRupiah(item.harga)}
                                        </p>
                                    </div>
                                    {item.deskripsi && <p className="text-sm text-muted">{item.deskripsi}</p>}
                                </div>

                                <div className="mt-auto flex items-center justify-between gap-3">
                                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                                        {item.kategori}
                                    </span>
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={!item.tersedia}
                                        onClick={() => cart.addItem(item.id)}
                                        aria-label={`Tambah ${item.nama} ke keranjang`}
                                    >
                                        <Plus className="size-4" aria-hidden />
                                        Tambah
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </section>
            )}

            <section id="keranjang" aria-labelledby="keranjang-title" className="scroll-mt-6">
                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between gap-4">
                            <CardTitle id="keranjang-title">Keranjang</CardTitle>
                            <span className="text-sm text-muted">
                                {cartItems.reduce((sum, item) => sum + item.quantity, 0)} item
                            </span>
                        </div>
                    </CardHeader>

                    <CardContent>
                        {cartItems.length === 0 ? (
                            <p className="rounded-button border border-dashed border-line bg-canvas px-4 py-8 text-center text-muted">
                                Keranjang masih kosong. Pilih menu dulu.
                            </p>
                        ) : (
                            <div className="space-y-4">
                                {cartItems.map((item) => (
                                    <div
                                        key={item.id}
                                        className="flex flex-col gap-3 border-b border-line pb-4 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                                    >
                                        <div className="min-w-0">
                                            <p className="font-semibold text-ink">{item.nama}</p>
                                            <p className="text-sm text-muted">{formatRupiah(item.harga)} per item</p>
                                        </div>

                                        <div className="flex items-center justify-between gap-4 sm:justify-end">
                                            <div className="inline-flex items-center rounded-button border border-line bg-surface">
                                                <button
                                                    type="button"
                                                    onClick={() => cart.decreaseItem(item.id)}
                                                    aria-label={`Kurangi jumlah ${item.nama}`}
                                                    className="grid size-11 place-items-center rounded-l-button text-muted transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset"
                                                >
                                                    <Minus className="size-4" aria-hidden />
                                                </button>
                                                <span className="min-w-8 text-center text-sm font-bold tabular-nums text-ink">
                                                    {item.quantity}
                                                </span>
                                                <button
                                                    type="button"
                                                    disabled={item.quantity >= CART_MAX_QUANTITY}
                                                    onClick={() => cart.addItem(item.id)}
                                                    aria-label={`Tambah jumlah ${item.nama}`}
                                                    className="grid size-11 place-items-center rounded-r-button text-muted transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-muted/40"
                                                >
                                                    <Plus className="size-4" aria-hidden />
                                                </button>
                                            </div>
                                            <p className="w-24 text-right font-bold text-ink">
                                                {formatRupiah(item.harga * item.quantity)}
                                            </p>
                                        </div>
                                    </div>
                                ))}

                                <div className="flex items-center justify-between border-t border-line pt-4">
                                    <span className="font-semibold text-ink">Total</span>
                                    <span className="text-xl font-bold text-primary-700">{formatRupiah(total)}</span>
                                </div>

                                {submitError && (
                                    <p
                                        role="alert"
                                        className="rounded-button border border-error/30 bg-error/10 px-3 py-2 text-sm text-error-strong"
                                    >
                                        {submitError}
                                    </p>
                                )}

                                <Button
                                    type="button"
                                    size="lg"
                                    fullWidth
                                    loading={submitting}
                                    onClick={() => void submitOrder()}
                                >
                                    Kirim Pesanan & Bayar
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </section>
        </div>
    );
}
