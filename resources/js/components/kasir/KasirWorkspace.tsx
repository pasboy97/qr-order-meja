import {
    Minus,
    Pencil,
    Plus,
    Printer,
    QrCode,
    ReceiptText,
    RefreshCw,
    ShoppingBag,
    Trash2,
    UtensilsCrossed,
    Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { QrImage } from '../QrImage';
import { MenuCustomizer } from '../menu/MenuCustomizer';
import type { MenuForOrder, MenuSelection } from '../menu/MenuCustomizer';
import { OrderPicker, draftKey, modifierText } from './OrderPicker';
import type { DraftLine } from './OrderPicker';
import { PrintReceipt } from './PrintReceipt';
import type { ReceiptItem, ReceiptOrder } from './PrintReceipt';
import { Button } from '../ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { Input } from '../ui/Input';
import { StatusBadge } from '../ui/StatusBadge';
import type { OrderStatus } from '../ui/StatusBadge';
import { cn } from '../ui/cn';
import { ApiError, apiErrorMessage, apiRequest } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { hitungBiaya } from '../../lib/pricing';
import type { BiayaPesanan, StoreSettings } from '../../lib/pricing';

type Mode = 'open_bill' | 'takeaway' | 'dine_in';
type PaymentMethod = 'tunai' | 'qris';

interface TableOption {
    id: number;
    nama: string;
}

interface BillModifier {
    namaGrup: string;
    namaOpsi: string;
    hargaTambahan: number;
}

interface BillItem {
    name: string;
    price: number;
    quantity: number;
    catatan: string | null;
    modifiers: BillModifier[];
}

interface BillOrder {
    id: number;
    code: string;
    status: OrderStatus;
    total: number;
    createdAt: number;
    items: BillItem[];
}

interface OpenBill {
    code: string;
    tableId: number;
    tableName: string;
    total: number;
    orders: BillOrder[];
    paymentStatus: string | null;
    paymentLinkUrl: string | null;
    qrSvg: string | null;
    paymentAmount: number | null;
}

interface BillCloseResponse {
    status: string;
    metode: string;
    billCode: string;
    total: number;
    amountGross?: number | null;
    fee?: number | null;
    paymentStatus?: string;
    paymentLinkUrl?: string | null;
    qrSvg?: string | null;
}

interface DirectOrderResponse {
    kode: string;
    status: string;
    tipe: 'dine_in' | 'takeaway';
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
    code: string;
    kind: 'order' | 'bill';
    table: string;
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

interface KasirWorkspaceProps {
    restaurantName: string;
    pengaturan: StoreSettings;
    onChanged: () => void | Promise<void>;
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

function paymentStatusLabel(status: string | null): string {
    switch (status) {
        case 'pending':
            return 'QRIS menunggu pembayaran';
        case 'expired':
        case 'gagal':
        case 'failed':
        case 'cancelled':
        case 'canceled':
            return 'QRIS gagal atau kedaluwarsa';
        default:
            return 'Belum dibayar';
    }
}

interface OrderSummaryProps {
    draft: DraftLine[];
    menu: MenuForOrder[];
    biaya: BiayaPesanan;
    onQuantity: (key: string, quantity: number) => void;
    onEdit: (line: DraftLine) => void;
    onRemove: (key: string) => void;
}

function OrderSummary({ draft, menu, biaya, onQuantity, onEdit, onRemove }: OrderSummaryProps) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>2. Ringkasan pesanan</CardTitle>
                <CardDescription>Periksa item, modifier, dan catatan sebelum diproses.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {draft.length === 0 ? (
                    <p className="rounded-button border border-dashed border-line bg-canvas px-4 py-6 text-center text-sm text-muted">
                        Belum ada item. Pilih menu pada langkah pertama.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {draft.map((line) => {
                            const item = menu.find((candidate) => candidate.id === line.menuId);
                            const extra = line.modifiers.reduce((total, modifier) => total + modifier.hargaTambahan, 0);
                            const unit = (item?.harga ?? 0) + extra;

                            return (
                                <div
                                    key={line.key}
                                    className="space-y-1 border-b border-line pb-3 last:border-b-0 last:pb-0"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="font-semibold text-ink">{item?.nama ?? 'Menu'}</p>
                                            {line.modifiers.length > 0 && (
                                                <p className="text-xs text-primary-700">
                                                    {modifierText(line.modifiers)}
                                                </p>
                                            )}
                                            {line.catatan && (
                                                <p className="text-xs text-warning-strong">Catatan: {line.catatan}</p>
                                            )}
                                        </div>
                                        <p className="shrink-0 text-sm font-bold text-ink">
                                            {formatRupiah(unit * line.quantity)}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="inline-flex items-center rounded-button border border-line bg-surface">
                                            <button
                                                type="button"
                                                onClick={() => onQuantity(line.key, line.quantity - 1)}
                                                aria-label={`Kurangi ${item?.nama ?? 'menu'}`}
                                                className="grid size-9 place-items-center rounded-l-button text-muted hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset"
                                            >
                                                <Minus className="size-4" aria-hidden />
                                            </button>
                                            <span className="min-w-8 text-center text-sm font-bold tabular-nums text-ink">
                                                {line.quantity}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => onQuantity(line.key, line.quantity + 1)}
                                                disabled={line.quantity >= 20}
                                                aria-label={`Tambah ${item?.nama ?? 'menu'}`}
                                                className="grid size-9 place-items-center rounded-r-button text-muted hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-inset disabled:cursor-not-allowed disabled:text-muted/40"
                                            >
                                                <Plus className="size-4" aria-hidden />
                                            </button>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                onClick={() => onEdit(line)}
                                                className="inline-flex min-h-9 items-center gap-1 rounded-button px-2 text-xs font-semibold text-primary-700 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                                            >
                                                <Pencil className="size-3.5" aria-hidden />
                                                Ubah
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onRemove(line.key)}
                                                aria-label={`Hapus ${item?.nama ?? 'menu'}`}
                                                className="grid size-9 place-items-center rounded-button text-muted hover:bg-error/10 hover:text-error-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                                            >
                                                <Trash2 className="size-4" aria-hidden />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                <dl className="space-y-1.5 rounded-button border border-line bg-canvas p-3 text-sm">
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
            </CardContent>
        </Card>
    );
}

export function KasirWorkspace({ restaurantName, pengaturan, onChanged }: KasirWorkspaceProps) {
    const [mode, setMode] = useState<Mode>('open_bill');
    const [tables, setTables] = useState<TableOption[]>([]);
    const [menu, setMenu] = useState<MenuForOrder[]>([]);
    const [bills, setBills] = useState<OpenBill[]>([]);
    const [loading, setLoading] = useState(true);
    const [draft, setDraft] = useState<DraftLine[]>([]);
    const [customizer, setCustomizer] = useState<CustomizerState | null>(null);
    const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
    const [namaPelanggan, setNamaPelanggan] = useState('');
    const [metode, setMetode] = useState<PaymentMethod>('tunai');
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [selectedBillCode, setSelectedBillCode] = useState<string | null>(null);
    const [qris, setQris] = useState<QrisState | null>(null);
    const [receipt, setReceipt] = useState<ReceiptOrder | null>(null);
    const [checkingQris, setCheckingQris] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);

        try {
            const [tableData, menuData, billData] = await Promise.all([
                apiRequest<TableOption[]>('/api/kasir/meja', { method: 'GET' }),
                apiRequest<MenuForOrder[]>('/api/kasir/menu', { method: 'GET' }),
                apiRequest<OpenBill[]>('/api/kasir/bill', { method: 'GET' }),
            ]);

            setTables(tableData);
            setMenu(menuData);
            setBills(billData);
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

    const selectedTable = tables.find((table) => table.id === selectedTableId) ?? null;
    const activeBillForTable = bills.find((bill) => bill.tableId === selectedTableId) ?? null;
    const selectedBill = selectedBillCode ? (bills.find((bill) => bill.code === selectedBillCode) ?? null) : null;

    const subtotal = draft.reduce((sum, line) => {
        const item = menu.find((candidate) => candidate.id === line.menuId);
        const extra = line.modifiers.reduce((total, modifier) => total + modifier.hargaTambahan, 0);

        return item ? sum + (item.harga + extra) * line.quantity : sum;
    }, 0);
    const biaya = hitungBiaya(subtotal, pengaturan);

    function resetFlow(nextMode: Mode) {
        setMode(nextMode);
        setDraft([]);
        setSelectedTableId(null);
        setNamaPelanggan('');
        setMetode('tunai');
        setError(null);
        setNotice(null);
        setSelectedBillCode(null);
        setQris(null);
        setReceipt(null);
        setCustomizer(null);
    }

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

    function addToBill(bill: OpenBill) {
        setSelectedTableId(bill.tableId);
        setSelectedBillCode(bill.code);
        setNotice(`Pilih menu untuk ditambahkan ke ${bill.code} (${bill.tableName}).`);
        document.getElementById('pilih-menu')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function viewBill(bill: OpenBill) {
        setSelectedBillCode(bill.code);
        window.requestAnimationFrame(() =>
            document.getElementById('bill-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
        );
    }

    async function submitOpenBill(
        items: Array<{ menuId: number; jumlah: number; opsiModifierIds: number[]; catatan: string | null }>,
        table: TableOption,
    ): Promise<{ bill: OpenBill; added: boolean }> {
        if (activeBillForTable) {
            const bill = await apiRequest<OpenBill>(`/api/kasir/bill/${table.id}/tambah`, {
                method: 'POST',
                body: JSON.stringify({ items }),
            });

            return { bill, added: true };
        }

        try {
            const bill = await apiRequest<OpenBill>('/api/kasir/bill', {
                method: 'POST',
                body: JSON.stringify({ mejaId: table.id, items }),
            });

            return { bill, added: false };
        } catch (failure) {
            if (!(failure instanceof ApiError) || !failure.message.includes('sudah punya bill')) {
                throw failure;
            }

            const latest = await apiRequest<OpenBill[]>('/api/kasir/bill', { method: 'GET' });
            const existing = latest.find((bill) => bill.tableId === table.id);

            if (!existing) {
                throw failure;
            }

            const bill = await apiRequest<OpenBill>(`/api/kasir/bill/${table.id}/tambah`, {
                method: 'POST',
                body: JSON.stringify({ items }),
            });

            return { bill, added: true };
        }
    }

    async function processOrder() {
        if (draft.length === 0) {
            setError('Pilih menu dulu sebelum memproses pesanan.');
            return;
        }

        if (mode !== 'takeaway' && !selectedTable) {
            setError('Pilih meja pada langkah terakhir.');
            return;
        }

        setProcessing(true);
        setError(null);
        setNotice(null);
        setQris(null);
        setReceipt(null);

        const items = draft.map((line) => ({
            menuId: line.menuId,
            jumlah: line.quantity,
            opsiModifierIds: line.modifiers.map((modifier) => modifier.opsiId),
            catatan: line.catatan || null,
        }));
        const receiptLines = receiptItems(draft, menu);

        try {
            if (mode === 'open_bill' && selectedTable) {
                const { bill, added } = await submitOpenBill(items, selectedTable);

                await load();
                await onChanged();
                setDraft([]);
                setSelectedBillCode(bill.code);
                setNotice(
                    added
                        ? `Pesanan ditambahkan ke ${bill.code} (${bill.tableName}).`
                        : `Bill ${bill.code} dibuat dan diteruskan ke dapur.`,
                );
                return;
            }

            const response = await apiRequest<DirectOrderResponse>('/api/kasir/pesanan-langsung', {
                method: 'POST',
                body: JSON.stringify({
                    tipe: mode === 'takeaway' ? 'takeaway' : 'dine_in',
                    mejaId: mode === 'dine_in' ? (selectedTable?.id ?? null) : null,
                    namaPelanggan: mode === 'takeaway' ? namaPelanggan.trim() || null : null,
                    items,
                    metode,
                }),
            });

            await load();
            await onChanged();
            setDraft([]);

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
            } else if (response.paymentLinkUrl) {
                setQris({
                    code: response.kode,
                    kind: 'order',
                    table: response.table,
                    namaPelanggan: response.namaPelanggan,
                    total: response.total,
                    amountGross: response.amountGross ?? response.total,
                    fee: response.fee ?? null,
                    paymentStatus: response.paymentStatus,
                    paymentLinkUrl: response.paymentLinkUrl,
                    qrSvg: response.qrSvg ?? null,
                });
                setNotice(`QRIS ${response.kode} dibuat. Tunjukkan QR ke pelanggan.`);
            } else {
                setError('QRIS belum mengembalikan tautan pembayaran. Coba lagi.');
            }
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setProcessing(false);
        }
    }

    async function closeBill(bill: OpenBill, closeMethod: PaymentMethod) {
        setProcessing(true);
        setError(null);
        setNotice(null);

        try {
            const response = await apiRequest<BillCloseResponse>(`/api/kasir/bill/${bill.tableId}/tutup`, {
                method: 'POST',
                body: JSON.stringify({ metode: closeMethod }),
            });

            await load();
            await onChanged();

            if (closeMethod === 'qris' && response.paymentLinkUrl) {
                setQris({
                    code: response.billCode,
                    kind: 'bill',
                    table: bill.tableName,
                    namaPelanggan: null,
                    total: response.total,
                    amountGross: response.amountGross ?? response.total,
                    fee: response.fee ?? null,
                    paymentStatus: response.paymentStatus ?? 'pending',
                    paymentLinkUrl: response.paymentLinkUrl,
                    qrSvg: response.qrSvg ?? null,
                });
                setNotice(`QRIS ${response.billCode} dibuat. Bill tetap terbuka sampai pembayaran diterima.`);
            } else {
                setNotice(`Bill ${response.billCode} ditutup dengan ${closeMethod}.`);
                setSelectedBillCode(null);
            }
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setProcessing(false);
        }
    }

    function showBillQris(bill: OpenBill) {
        if (!bill.paymentLinkUrl) {
            return;
        }

        setQris({
            code: bill.code,
            kind: 'bill',
            table: bill.tableName,
            namaPelanggan: null,
            total: bill.total,
            amountGross: bill.paymentAmount ?? bill.total,
            fee: null,
            paymentStatus: bill.paymentStatus ?? 'pending',
            paymentLinkUrl: bill.paymentLinkUrl,
            qrSvg: bill.qrSvg,
        });
    }

    async function checkQrisStatus() {
        if (!qris) {
            return;
        }

        setCheckingQris(true);
        setError(null);

        try {
            if (qris.kind === 'bill') {
                const openBills = await apiRequest<OpenBill[]>('/api/kasir/bill', { method: 'GET' });
                const bill = openBills.find((candidate) => candidate.code === qris.code);

                if (!bill) {
                    setQris((current) => (current ? { ...current, paymentStatus: 'paid' } : current));
                    setNotice('Pembayaran diterima. Bill ditutup dan pesanan dilanjutkan di dapur.');
                    await load();
                    await onChanged();
                } else {
                    setNotice('Pembayaran QRIS belum diterima. Minta pelanggan menyelesaikan pembayaran.');
                }
            } else {
                const orders = await apiRequest<KasirOrderStatus[]>('/api/kasir/pesanan', { method: 'GET' });
                const order = orders.find((candidate) => candidate.code === qris.code);

                if (order?.paymentStatus === 'paid' || order?.status === 'dibayar') {
                    setQris((current) => (current ? { ...current, paymentStatus: 'paid' } : current));
                    setNotice('Pembayaran QRIS diterima. Pesanan diteruskan ke dapur.');
                    await onChanged();
                } else {
                    setNotice('Pembayaran QRIS belum diterima. Minta pelanggan menyelesaikan pembayaran.');
                }
            }
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setCheckingQris(false);
        }
    }

    const modeOptions: ReadonlyArray<{ value: Mode; label: string; description: string; icon: typeof ReceiptText }> = [
        {
            value: 'open_bill',
            label: 'Open Bill',
            description: 'Pesan dulu, bayar di akhir.',
            icon: ReceiptText,
        },
        {
            value: 'takeaway',
            label: 'Take Away',
            description: 'Bungkus, bayar di awal.',
            icon: ShoppingBag,
        },
        {
            value: 'dine_in',
            label: 'Bayar di Tempat',
            description: 'Dine-in, bayar di awal.',
            icon: UtensilsCrossed,
        },
    ];

    const processLabel =
        mode === 'open_bill'
            ? activeBillForTable
                ? 'Tambah ke Bill'
                : 'Buat Bill & Kirim ke Dapur'
            : `${metode === 'tunai' ? 'Proses Tunai' : 'Buat QRIS'} - ${formatRupiah(biaya.total)}`;

    return (
        <section aria-labelledby="kasir-workspace-title" className="space-y-5">
            <Card>
                <CardHeader>
                    <CardTitle id="kasir-workspace-title">Mode transaksi</CardTitle>
                    <CardDescription>Pilih alur transaksi terlebih dahulu, lalu pilih menu.</CardDescription>
                </CardHeader>
                <CardContent>
                    <div role="tablist" aria-label="Mode transaksi kasir" className="grid gap-2 sm:grid-cols-3">
                        {modeOptions.map((option) => {
                            const Icon = option.icon;
                            const selected = mode === option.value;

                            return (
                                <button
                                    key={option.value}
                                    type="button"
                                    role="tab"
                                    aria-selected={selected}
                                    onClick={() => resetFlow(option.value)}
                                    className={cn(
                                        'flex min-h-16 items-start gap-3 rounded-card border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600',
                                        selected
                                            ? 'border-primary-300 bg-primary-50 text-primary-900'
                                            : 'border-line bg-surface text-ink hover:border-primary-300 hover:bg-canvas',
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'grid size-9 shrink-0 place-items-center rounded-button',
                                            selected ? 'bg-primary-600 text-white' : 'bg-canvas text-muted',
                                        )}
                                    >
                                        <Icon className="size-4" aria-hidden />
                                    </span>
                                    <span>
                                        <span className="block font-bold">{option.label}</span>
                                        <span className="block text-xs text-muted">{option.description}</span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </CardContent>
            </Card>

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

            {mode === 'open_bill' && (
                <Card>
                    <CardHeader>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <CardTitle>Bill aktif</CardTitle>
                                <CardDescription>Tambahkan pesanan atau tutup bill yang masih terbuka.</CardDescription>
                            </div>
                            <Button variant="secondary" size="sm" onClick={() => void load()} loading={loading}>
                                Muat ulang
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {bills.length === 0 ? (
                            <p className="rounded-button border border-dashed border-line bg-canvas px-4 py-5 text-center text-sm text-muted">
                                Belum ada bill aktif.
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {bills.map((bill) => (
                                    <div
                                        key={bill.code}
                                        className="flex flex-wrap items-center justify-between gap-3 rounded-button border border-line bg-surface p-3"
                                    >
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="font-bold text-ink">{bill.tableName}</p>
                                                <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-700">
                                                    {bill.orders.length} pesanan
                                                </span>
                                            </div>
                                            <p className="text-xs text-muted">{bill.code}</p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="mr-1 text-sm font-bold text-primary-700">
                                                {formatRupiah(bill.total)}
                                            </p>
                                            <Button size="sm" variant="secondary" onClick={() => addToBill(bill)}>
                                                Tambah
                                            </Button>
                                            <Button size="sm" variant="secondary" onClick={() => viewBill(bill)}>
                                                Lihat
                                            </Button>
                                            <Button size="sm" onClick={() => viewBill(bill)}>
                                                Tutup & Bayar
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            <Card id="pilih-menu">
                <CardHeader>
                    <CardTitle>1. Pilih menu</CardTitle>
                    <CardDescription>Pilih menu lalu atur modifier, catatan, dan jumlah.</CardDescription>
                </CardHeader>
                <CardContent>
                    {loading && menu.length === 0 ? (
                        <p className="text-sm text-muted">Memuat menu...</p>
                    ) : (
                        <OrderPicker
                            menu={menu}
                            onPick={(item) => setCustomizer({ menu: item, initial: null, editingKey: null })}
                        />
                    )}
                </CardContent>
            </Card>

            <OrderSummary
                draft={draft}
                menu={menu}
                biaya={biaya}
                onQuantity={(key, quantity) =>
                    setDraft((current) =>
                        quantity <= 0
                            ? current.filter((line) => line.key !== key)
                            : current.map((line) =>
                                  line.key === key ? { ...line, quantity: Math.min(20, quantity) } : line,
                              ),
                    )
                }
                onEdit={editDraftLine}
                onRemove={(key) => setDraft((current) => current.filter((line) => line.key !== key))}
            />

            <Card>
                <CardHeader>
                    <CardTitle>
                        3. {mode === 'takeaway' ? 'Nama pelanggan & pembayaran' : 'Pilih meja & pembayaran'}
                    </CardTitle>
                    <CardDescription>
                        {mode === 'open_bill'
                            ? 'Pilih meja terakhir. Item akan ditambahkan ke bill aktif atau bill baru.'
                            : 'Pilih meja terakhir dan metode bayar sebelum pesanan diproses.'}
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {mode === 'takeaway' ? (
                        <Input
                            label="Nama pelanggan (opsional)"
                            value={namaPelanggan}
                            onChange={(event) => setNamaPelanggan(event.target.value)}
                            maxLength={100}
                            placeholder="Contoh: Rina"
                        />
                    ) : (
                        <div className="space-y-2">
                            <label htmlFor="meja-kasir" className="block text-sm font-semibold text-ink">
                                Pilih meja
                            </label>
                            <select
                                id="meja-kasir"
                                value={selectedTableId ?? ''}
                                onChange={(event) =>
                                    setSelectedTableId(event.target.value ? Number(event.target.value) : null)
                                }
                                className="min-h-11 w-full rounded-button border border-line bg-surface px-3.5 py-2.5 text-base text-ink transition-colors hover:border-primary-300 focus-visible:border-primary-600 focus-visible:ring-2 focus-visible:ring-primary-600/20 focus-visible:outline-none"
                            >
                                <option value="">Pilih meja</option>
                                {tables.map((table) => {
                                    const bill = bills.find((candidate) => candidate.tableId === table.id);

                                    return (
                                        <option key={table.id} value={table.id}>
                                            {table.nama}
                                            {bill ? ` — Bill aktif ${formatRupiah(bill.total)}` : ''}
                                        </option>
                                    );
                                })}
                            </select>

                            {mode === 'open_bill' && selectedTable && (
                                <p className="rounded-button border border-primary-200 bg-primary-50 px-3 py-2 text-sm font-semibold text-primary-700">
                                    {activeBillForTable
                                        ? `Item akan ditambahkan ke ${activeBillForTable.code} (${activeBillForTable.tableName}).`
                                        : `Bill baru akan dibuat untuk ${selectedTable.nama}.`}
                                </p>
                            )}
                            {mode === 'dine_in' && activeBillForTable && (
                                <p className="rounded-button border border-warning/30 bg-warning/10 px-3 py-2 text-sm font-semibold text-warning-strong">
                                    Meja ini punya bill aktif. Pesanan Bayar di Tempat tetap dibayar di awal dan tidak
                                    digabung ke bill tersebut.
                                </p>
                            )}
                        </div>
                    )}

                    {mode !== 'open_bill' && (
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
                    )}

                    <Button
                        type="button"
                        size="lg"
                        fullWidth
                        loading={processing}
                        disabled={draft.length === 0 || (mode !== 'takeaway' && !selectedTable)}
                        onClick={() => void processOrder()}
                    >
                        {processLabel}
                    </Button>
                </CardContent>
            </Card>

            {selectedBill && (
                <Card id="bill-detail" className="scroll-mt-6 border-primary-200">
                    <CardHeader>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <p className="text-xs font-semibold tracking-wide text-primary-700 uppercase">
                                    {selectedBill.code}
                                </p>
                                <CardTitle className="mt-1">{selectedBill.tableName}</CardTitle>
                            </div>
                            <div className="text-right">
                                <p className="text-xs text-muted">Total bill</p>
                                <p className="text-xl font-bold text-primary-700">{formatRupiah(selectedBill.total)}</p>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            {selectedBill.orders.map((order) => (
                                <div key={order.id} className="rounded-button border border-line bg-canvas p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <ReceiptText className="size-4 text-muted" aria-hidden />
                                            <span className="text-xs font-semibold text-ink">{order.code}</span>
                                        </div>
                                        <StatusBadge status={order.status} />
                                    </div>
                                    <ul className="mt-2 space-y-2 text-sm">
                                        {order.items.map((item, index) => (
                                            <li key={`${order.id}-${index}`} className="space-y-0.5">
                                                <div className="flex justify-between gap-3">
                                                    <span className="text-ink">
                                                        <span className="font-semibold text-primary-700">
                                                            {item.quantity}x
                                                        </span>{' '}
                                                        {item.name}
                                                    </span>
                                                    <span className="text-muted">
                                                        {formatRupiah(item.price * item.quantity)}
                                                    </span>
                                                </div>
                                                {item.modifiers.length > 0 && (
                                                    <p className="pl-5 text-xs font-medium text-primary-700">
                                                        {modifierText(item.modifiers)}
                                                    </p>
                                                )}
                                                {item.catatan && (
                                                    <p className="pl-5 text-xs text-warning-strong">
                                                        Catatan: {item.catatan}
                                                    </p>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                    <p className="mt-2 text-right text-sm font-bold text-ink">
                                        {formatRupiah(order.total)}
                                    </p>
                                </div>
                            ))}
                        </div>

                        {selectedBill.paymentStatus && (
                            <p className="text-sm font-semibold text-warning-strong">
                                {paymentStatusLabel(selectedBill.paymentStatus)}
                            </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                            <Button size="sm" variant="secondary" onClick={() => addToBill(selectedBill)}>
                                <Plus className="size-4" aria-hidden />
                                Tambah Pesanan
                            </Button>
                            {selectedBill.paymentStatus === 'pending' && selectedBill.paymentLinkUrl && (
                                <Button size="sm" variant="secondary" onClick={() => showBillQris(selectedBill)}>
                                    Tampilkan QR
                                </Button>
                            )}
                            <Button
                                size="sm"
                                loading={processing}
                                onClick={() => void closeBill(selectedBill, 'tunai')}
                            >
                                Tutup & Bayar Tunai
                            </Button>
                            {selectedBill.paymentStatus !== 'pending' && (
                                <Button
                                    size="sm"
                                    loading={processing}
                                    onClick={() => void closeBill(selectedBill, 'qris')}
                                >
                                    Tutup & Bayar QRIS
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
            )}

            {qris && (
                <Card className="border-primary-200">
                    <CardHeader>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <CardTitle>QRIS {qris.code}</CardTitle>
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
                                    label={`QRIS ${qris.code}`}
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
                                                {modifierText(item.modifiers)}
                                            </span>
                                        )}
                                        {item.catatan && (
                                            <span className="block text-xs text-warning-strong">
                                                Catatan: {item.catatan}
                                            </span>
                                        )}
                                    </span>
                                    <span className="shrink-0 font-semibold text-ink">
                                        {formatRupiah(item.price * item.quantity)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        <div className="flex flex-wrap gap-2">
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
