import { Printer, QrCode, RefreshCw, ShoppingBag, UtensilsCrossed, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { QrImage } from '../QrImage';
import { MenuCustomizer } from '../menu/MenuCustomizer';
import type { MenuForOrder, MenuSelection } from '../menu/MenuCustomizer';
import { BillMenuPicker } from './OpenBillPanel';
import type { DraftLine } from './OpenBillPanel';
import { PrintReceipt } from './PrintReceipt';
import type { ReceiptItem, ReceiptOrder } from './PrintReceipt';
import { Button } from '../ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { Input } from '../ui/Input';
import { cn } from '../ui/cn';
import { apiErrorMessage, apiRequest } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { hitungBiaya } from '../../lib/pricing';
import type { StoreSettings } from '../../lib/pricing';

interface TableOption {
    id: number;
    nama: string;
}

type OrderType = 'dine_in' | 'takeaway';
type PaymentMethod = 'tunai' | 'qris';

interface DirectOrderResponse {
    kode: string;
    status: string;
    tipe: OrderType;
    table: string;
    namaPelanggan: string | null;
    total: number;
    createdAt: number;
    paymentStatus: string;
    amountGross?: number | null;
    fee?: number | null;
    paymentLinkUrl?: string | null;
    qrSvg?: string | null;
}

interface QrisState {
    kode: string;
    table: string;
    tipe: OrderType;
    namaPelanggan: string | null;
    total: number;
    amountGross: number;
    fee: number | null;
    paymentStatus: string;
    paymentLinkUrl: string;
    qrSvg: string | null;
}

interface KasirOrderStatus {
    code: string;
    status: string;
    paymentStatus: string | null;
}

interface CustomizerState {
    menu: MenuForOrder;
    initial: MenuSelection | null;
    editingKey: string | null;
}

interface DirectOrderPanelProps {
    restaurantName: string;
    pengaturan: StoreSettings;
    onChanged: () => void | Promise<void>;
}

function draftKey(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function receiptItems(draft: DraftLine[], menu: MenuForOrder[]): ReceiptItem[] {
    return draft.flatMap((line) => {
        const item = menu.find((candidate) => candidate.id === line.menuId);

        if (!item) {
            return [];
        }

        const extra = line.modifiers.reduce((total, modifier) => total + modifier.hargaTambahan, 0);

        return [
            {
                name: item.nama,
                price: item.harga + extra,
                quantity: line.quantity,
                catatan: line.catatan || null,
                modifiers: line.modifiers.map((modifier) => ({
                    namaGrup: modifier.namaGrup,
                    namaOpsi: modifier.namaOpsi,
                    hargaTambahan: modifier.hargaTambahan,
                })),
            },
        ];
    });
}

export function DirectOrderPanel({ restaurantName, pengaturan, onChanged }: DirectOrderPanelProps) {
    const [tables, setTables] = useState<TableOption[]>([]);
    const [menu, setMenu] = useState<MenuForOrder[]>([]);
    const [loading, setLoading] = useState(true);
    const [tipe, setTipe] = useState<OrderType>('dine_in');
    const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
    const [namaPelanggan, setNamaPelanggan] = useState('');
    const [metode, setMetode] = useState<PaymentMethod>('tunai');
    const [draft, setDraft] = useState<DraftLine[]>([]);
    const [customizer, setCustomizer] = useState<CustomizerState | null>(null);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [qris, setQris] = useState<QrisState | null>(null);
    const [receipt, setReceipt] = useState<ReceiptOrder | null>(null);
    const [checkingQris, setCheckingQris] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);

        try {
            const [tableData, menuData] = await Promise.all([
                apiRequest<TableOption[]>('/api/kasir/meja', { method: 'GET' }),
                apiRequest<MenuForOrder[]>('/api/kasir/menu', { method: 'GET' }),
            ]);

            setTables(tableData);
            setMenu(menuData);
            setError(null);
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const subtotal = draft.reduce((sum, line) => {
        const item = menu.find((candidate) => candidate.id === line.menuId);
        const extra = line.modifiers.reduce((total, modifier) => total + modifier.hargaTambahan, 0);

        return item ? sum + (item.harga + extra) * line.quantity : sum;
    }, 0);
    const biaya = hitungBiaya(subtotal, pengaturan);
    const selectedTable = tables.find((table) => table.id === selectedTableId) ?? null;

    function addDraftLine(selection: MenuSelection) {
        if (!customizer) {
            return;
        }

        if (customizer.editingKey) {
            setDraft((current) =>
                current.map((line) =>
                    line.key === customizer.editingKey
                        ? {
                              ...line,
                              quantity: selection.quantity,
                              modifiers: selection.modifiers,
                              catatan: selection.catatan,
                          }
                        : line,
                ),
            );
        } else {
            setDraft((current) => [
                ...current,
                {
                    key: draftKey(),
                    menuId: customizer.menu.id,
                    quantity: selection.quantity,
                    modifiers: selection.modifiers,
                    catatan: selection.catatan,
                },
            ]);
        }

        setCustomizer(null);
    }

    function editDraftLine(line: DraftLine) {
        const item = menu.find((candidate) => candidate.id === line.menuId);

        if (!item) {
            return;
        }

        setCustomizer({
            menu: item,
            initial: {
                modifiers: line.modifiers,
                catatan: line.catatan,
                quantity: line.quantity,
            },
            editingKey: line.key,
        });
    }

    async function submitOrder() {
        if (draft.length === 0) {
            setError('Pilih menu dulu sebelum memproses pesanan.');
            return;
        }

        if (tipe === 'dine_in' && !selectedTable) {
            setError('Pilih meja untuk pesanan di tempat.');
            return;
        }

        setProcessing(true);
        setError(null);
        setNotice(null);
        setReceipt(null);
        setQris(null);

        const items = draft.map((line) => ({
            menuId: line.menuId,
            jumlah: line.quantity,
            opsiModifierIds: line.modifiers.map((modifier) => modifier.opsiId),
            catatan: line.catatan || null,
        }));
        const receiptLines = receiptItems(draft, menu);

        try {
            const response = await apiRequest<DirectOrderResponse>('/api/kasir/pesanan-langsung', {
                method: 'POST',
                body: JSON.stringify({
                    tipe,
                    mejaId: tipe === 'dine_in' ? (selectedTable?.id ?? null) : null,
                    namaPelanggan: namaPelanggan.trim() || null,
                    items,
                    metode,
                }),
            });

            await onChanged();
            setDraft([]);
            setQris(null);

            if (metode === 'tunai') {
                setReceipt({
                    code: response.kode,
                    table: response.table,
                    tipe: response.tipe,
                    namaPelanggan: response.namaPelanggan,
                    billId: null,
                    createdAt: response.createdAt,
                    status: response.status,
                    total: response.total,
                    paymentStatus: response.paymentStatus,
                    items: receiptLines,
                });
                setNotice(`Pesanan ${response.kode} dibayar tunai dan diteruskan ke dapur.`);
            } else {
                if (!response.paymentLinkUrl) {
                    setError('QRIS belum mengembalikan tautan pembayaran. Coba lagi.');
                    return;
                }

                setQris({
                    kode: response.kode,
                    table: response.table,
                    tipe: response.tipe,
                    namaPelanggan: response.namaPelanggan,
                    total: response.total,
                    amountGross: response.amountGross ?? response.total,
                    fee: response.fee ?? null,
                    paymentStatus: response.paymentStatus,
                    paymentLinkUrl: response.paymentLinkUrl,
                    qrSvg: response.qrSvg ?? null,
                });
                setNotice(`QRIS ${response.kode} dibuat. Tunjukkan QR ke pelanggan.`);
            }
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setProcessing(false);
        }
    }

    async function checkQrisStatus() {
        if (!qris) {
            return;
        }

        setCheckingQris(true);
        setError(null);

        try {
            const orders = await apiRequest<KasirOrderStatus[]>('/api/kasir/pesanan', { method: 'GET' });
            const order = orders.find((candidate) => candidate.code === qris.kode);

            if (!order) {
                setNotice('Pesanan belum ditemukan di daftar hari ini.');
            } else if (order.paymentStatus === 'paid' || order.status === 'dibayar') {
                setQris((current) => (current ? { ...current, paymentStatus: 'paid' } : current));
                setNotice('Pembayaran QRIS diterima. Pesanan diteruskan ke dapur.');
                await onChanged();
            } else {
                setNotice('Pembayaran QRIS belum diterima. Minta pelanggan menyelesaikan pembayaran.');
            }
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setCheckingQris(false);
        }
    }

    return (
        <section aria-labelledby="pesanan-langsung-title" className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 id="pesanan-langsung-title" className="text-xl font-bold">
                        Pesanan Langsung
                    </h2>
                    <p className="text-sm text-muted">
                        Buat pesanan di tempat atau take away dengan pembayaran tunai atau QRIS di awal.
                    </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => void load()} loading={loading}>
                    Muat ulang
                </Button>
            </div>

            {error && (
                <div
                    role="alert"
                    className="rounded-button border border-error/30 bg-error/10 px-4 py-3 text-sm text-error-strong"
                >
                    {error}
                </div>
            )}

            {notice && (
                <div
                    role="status"
                    className="rounded-button border border-success/30 bg-success/10 px-4 py-3 text-sm font-semibold text-success-strong"
                >
                    {notice}
                </div>
            )}

            <Card>
                <CardHeader>
                    <CardTitle>Pesanan baru</CardTitle>
                    <CardDescription>Pilih tipe, menu, lalu metode pembayaran.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                    <div className="grid grid-cols-2 gap-2">
                        <Button
                            type="button"
                            variant={tipe === 'dine_in' ? 'primary' : 'secondary'}
                            onClick={() => setTipe('dine_in')}
                        >
                            <UtensilsCrossed className="size-4" aria-hidden />
                            Di Tempat
                        </Button>
                        <Button
                            type="button"
                            variant={tipe === 'takeaway' ? 'primary' : 'secondary'}
                            onClick={() => setTipe('takeaway')}
                        >
                            <ShoppingBag className="size-4" aria-hidden />
                            Take Away
                        </Button>
                    </div>

                    {tipe === 'dine_in' ? (
                        <div className="space-y-2">
                            <p className="text-sm font-semibold text-ink">Pilih meja</p>
                            {loading && tables.length === 0 ? (
                                <p className="text-sm text-muted">Memuat meja...</p>
                            ) : tables.length === 0 ? (
                                <p className="text-sm text-error">Belum ada meja aktif.</p>
                            ) : (
                                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                                    {tables.map((table) => (
                                        <button
                                            key={table.id}
                                            type="button"
                                            onClick={() => setSelectedTableId(table.id)}
                                            className={cn(
                                                'min-h-11 rounded-button border px-2 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                                                selectedTableId === table.id
                                                    ? 'border-primary-600 bg-primary-50 text-primary-700'
                                                    : 'border-line bg-surface text-ink hover:border-primary-300 hover:bg-canvas',
                                            )}
                                        >
                                            {table.nama}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <p className="rounded-button border border-primary-200 bg-primary-50 px-3 py-2 text-sm font-semibold text-primary-700">
                            Take away tidak memakai meja.
                        </p>
                    )}

                    <Input
                        label="Nama pelanggan (opsional)"
                        value={namaPelanggan}
                        onChange={(event) => setNamaPelanggan(event.target.value)}
                        maxLength={100}
                        placeholder={tipe === 'takeaway' ? 'Contoh: Rina' : 'Kosongkan bila tidak perlu'}
                    />

                    <BillMenuPicker
                        menu={menu}
                        draft={draft}
                        onPick={(item) => setCustomizer({ menu: item, initial: null, editingKey: null })}
                        onEdit={editDraftLine}
                        onQuantity={(key, quantity) =>
                            setDraft((current) =>
                                quantity <= 0
                                    ? current.filter((line) => line.key !== key)
                                    : current.map((line) =>
                                          line.key === key ? { ...line, quantity: Math.min(20, quantity) } : line,
                                      ),
                            )
                        }
                        onRemove={(key) => setDraft((current) => current.filter((line) => line.key !== key))}
                        onSubmit={() => undefined}
                        submitLabel=""
                        processing={processing}
                        error={null}
                        draftTitle="Pilihan pesanan langsung"
                        showSubmit={false}
                    />

                    <dl className="space-y-1.5 rounded-card border border-line bg-canvas p-4 text-sm">
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted">Subtotal</dt>
                            <dd className="font-semibold text-ink">{formatRupiah(biaya.subtotal)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted">
                                Pajak PB1 ({biaya.pajakPersen}%)
                                {biaya.modePajak === 'termasuk' && ' termasuk'}
                            </dt>
                            <dd className="font-semibold text-ink">{formatRupiah(biaya.pajak)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                            <dt className="text-muted">
                                Service charge ({biaya.servicePersen}%)
                                {biaya.modePajak === 'termasuk' && ' termasuk'}
                            </dt>
                            <dd className="font-semibold text-ink">{formatRupiah(biaya.service)}</dd>
                        </div>
                        <div className="flex justify-between gap-3 border-t border-line pt-2 text-base">
                            <dt className="font-bold text-ink">Total</dt>
                            <dd className="font-bold text-primary-700">{formatRupiah(biaya.total)}</dd>
                        </div>
                    </dl>

                    <div className="space-y-2">
                        <p className="text-sm font-semibold text-ink">Metode bayar</p>
                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                type="button"
                                variant={metode === 'tunai' ? 'primary' : 'secondary'}
                                onClick={() => setMetode('tunai')}
                            >
                                <Wallet className="size-4" aria-hidden />
                                Tunai
                            </Button>
                            <Button
                                type="button"
                                variant={metode === 'qris' ? 'primary' : 'secondary'}
                                onClick={() => setMetode('qris')}
                            >
                                <QrCode className="size-4" aria-hidden />
                                QRIS
                            </Button>
                        </div>
                    </div>

                    <Button
                        type="button"
                        size="lg"
                        fullWidth
                        loading={processing}
                        disabled={draft.length === 0 || (tipe === 'dine_in' && !selectedTable)}
                        onClick={() => void submitOrder()}
                    >
                        {metode === 'tunai' ? 'Proses Tunai' : 'Buat QRIS'} - {formatRupiah(biaya.total)}
                    </Button>
                </CardContent>
            </Card>

            {receipt && (
                <Card className="border-success/30">
                    <CardHeader>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <CardTitle>Pesanan tunai selesai</CardTitle>
                                <CardDescription>
                                    {receipt.code} · {receipt.table}
                                    {receipt.namaPelanggan ? ` · ${receipt.namaPelanggan}` : ''}
                                </CardDescription>
                            </div>
                            <span className="rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success-strong">
                                Lunas tunai
                            </span>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <p className="text-2xl font-bold text-primary-700">{formatRupiah(receipt.total)}</p>
                        <ul className="space-y-1 text-sm">
                            {receipt.items.map((item, index) => (
                                <li key={`${item.name}-${index}`} className="flex justify-between gap-3">
                                    <span className="text-ink">
                                        {item.quantity}x {item.name}
                                        {item.modifiers.length > 0 && (
                                            <span className="block text-xs text-primary-700">
                                                {item.modifiers
                                                    .map((modifier) =>
                                                        modifier.hargaTambahan > 0
                                                            ? `${modifier.namaOpsi} (+${formatRupiah(modifier.hargaTambahan)})`
                                                            : modifier.namaOpsi,
                                                    )
                                                    .join(', ')}
                                            </span>
                                        )}
                                    </span>
                                    <span className="font-semibold text-ink">
                                        {formatRupiah(item.price * item.quantity)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                            <Button type="button" size="sm" onClick={() => window.print()}>
                                <Printer className="size-4" aria-hidden />
                                Cetak struk 80mm
                            </Button>
                            <Button type="button" variant="secondary" size="sm" onClick={() => setReceipt(null)}>
                                Tutup ringkasan
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {qris && (
                <Card className="border-primary-200">
                    <CardHeader>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <CardTitle>QRIS {qris.kode}</CardTitle>
                                <CardDescription>
                                    {qris.table}
                                    {qris.namaPelanggan ? ` · ${qris.namaPelanggan}` : ''}
                                </CardDescription>
                            </div>
                            <span className="rounded-full bg-warning/10 px-2.5 py-1 text-xs font-semibold text-warning-strong">
                                {qris.paymentStatus === 'paid' ? 'Lunas' : 'Menunggu pembayaran'}
                            </span>
                        </div>
                    </CardHeader>
                    <CardContent className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_1fr] sm:items-center">
                        {qris.qrSvg ? (
                            <div className="mx-auto aspect-square w-full max-w-56 rounded-card border border-line bg-surface p-4">
                                <QrImage
                                    svg={qris.qrSvg}
                                    label={`QRIS pesanan ${qris.kode}`}
                                    className="size-full object-contain"
                                />
                            </div>
                        ) : (
                            <p className="text-sm text-muted">
                                QR belum tersedia. Gunakan tautan pembayaran di samping.
                            </p>
                        )}
                        <div className="space-y-3">
                            <div>
                                <p className="text-sm text-muted">Nominal pembayaran</p>
                                <p className="text-2xl font-bold text-ink">{formatRupiah(qris.amountGross)}</p>
                                {qris.fee !== null && qris.fee > 0 && (
                                    <p className="text-xs text-muted">
                                        Termasuk biaya layanan {formatRupiah(qris.fee)}.
                                    </p>
                                )}
                            </div>
                            <a
                                href={qris.paymentLinkUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-11 items-center justify-center rounded-button bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
                            >
                                Bayar sekarang
                            </a>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    loading={checkingQris}
                                    onClick={() => void checkQrisStatus()}
                                >
                                    <RefreshCw className="size-4" aria-hidden />
                                    Cek status
                                </Button>
                                <Button type="button" variant="ghost" size="sm" onClick={() => setQris(null)}>
                                    Tutup tampilan
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            )}

            {customizer && (
                <MenuCustomizer
                    menu={customizer.menu}
                    initial={customizer.initial}
                    onClose={() => setCustomizer(null)}
                    onSubmit={addDraftLine}
                />
            )}

            {receipt !== null &&
                createPortal(<PrintReceipt order={receipt} restaurantName={restaurantName} />, document.body)}
        </section>
    );
}
