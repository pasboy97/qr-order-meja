import {
    AlertCircle,
    CheckCircle2,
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
    X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

import { QrImage } from '../QrImage';
import { MenuCustomizer } from '../menu/MenuCustomizer';
import type { MenuForOrder, MenuSelection } from '../menu/MenuCustomizer';
import { ShiftPanel } from './ShiftPanel';
import type { CloseShiftInput, CloseShiftResponse, ShiftState } from './ShiftPanel';
import { OrderPicker, draftKey, modifierText } from './OrderPicker';
import type { DraftLine } from './OrderPicker';
import { PrintReceipt } from './PrintReceipt';
import type { ReceiptItem, ReceiptOrder } from './PrintReceipt';
import { Button } from '../ui/Button';
import { StatusBadge } from '../ui/StatusBadge';
import type { OrderStatus } from '../ui/StatusBadge';
import { cn } from '../ui/cn';
import { ApiError, apiErrorMessage, apiRequest } from '../../lib/api';
import { formatTime } from '../../lib/datetime';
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

export interface KasirOrder extends ReceiptOrder {
    id: number;
    status: OrderStatus;
    items: ReceiptItem[];
}

interface KasirWorkspaceProps {
    restaurantName: string;
    stafEmail: string | null;
    pengaturan: StoreSettings;
    orders: KasirOrder[];
    ordersLoading: boolean;
    ordersError: string | null;
    processingId: number | null;
    onConfirmCash: (order: KasirOrder) => void | Promise<void>;
    onPrint: (order: KasirOrder) => void;
    onChanged: () => void | Promise<void>;
}

type StatusFilter = 'semua' | 'menunggu' | 'lunas' | 'kedaluwarsa';

function orderBucket(order: KasirOrder): Exclude<StatusFilter, 'semua'> {
    if (order.status === 'menunggu_pembayaran' || order.status === 'open_bill') {
        return 'menunggu';
    }

    if (order.status === 'kedaluwarsa') {
        return 'kedaluwarsa';
    }

    return 'lunas';
}

function methodLabel(order: KasirOrder): string {
    if (order.billId) {
        return 'Open Bill';
    }

    if (order.paymentStatus === 'tunai') {
        return 'Tunai';
    }

    if (order.paymentStatus === 'paid' || order.paymentStatus === 'pending') {
        return 'QRIS';
    }

    return '—';
}

function customerLabel(order: KasirOrder): string {
    if (order.tipe === 'takeaway') {
        return order.namaPelanggan ? `${order.namaPelanggan} (Take Away)` : 'Take Away';
    }

    return order.namaPelanggan ? `${order.namaPelanggan} (${order.table})` : order.table;
}

function orderStatusPill(order: KasirOrder): { label: string; className: string } {
    const bucket = orderBucket(order);

    if (bucket === 'menunggu') {
        return { label: 'Menunggu Bayar', className: 'bg-amber-50 text-amber-700' };
    }

    if (bucket === 'kedaluwarsa') {
        return { label: 'Kedaluwarsa', className: 'bg-slate-100 text-slate-500' };
    }

    return { label: 'Lunas', className: 'bg-primary-50 text-primary-700' };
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
    onClear: () => void;
}

function OrderSummary({ draft, menu, biaya, onQuantity, onEdit, onRemove, onClear }: OrderSummaryProps) {
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h2 className="text-sm font-semibold text-slate-700">2. Ringkasan Pesanan</h2>
                {draft.length > 0 && (
                    <button
                        type="button"
                        onClick={onClear}
                        className="text-xs font-medium text-rose-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                    >
                        Kosongkan
                    </button>
                )}
            </div>

            <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {draft.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                        Belum ada menu dipilih. Klik <b>+</b> untuk tambah cepat.
                    </p>
                ) : (
                    draft.map((line) => {
                        const item = menu.find((candidate) => candidate.id === line.menuId);
                        const extra = line.modifiers.reduce((total, modifier) => total + modifier.hargaTambahan, 0);
                        const unit = (item?.harga ?? 0) + extra;

                        return (
                            <div
                                key={line.key}
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2"
                            >
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-slate-800">
                                        {item?.nama ?? 'Menu'}
                                    </p>
                                    {line.modifiers.length > 0 && (
                                        <p className="truncate text-[11px] text-primary-700">
                                            {modifierText(line.modifiers)}
                                        </p>
                                    )}
                                    {line.catatan && (
                                        <p className="truncate text-[11px] text-amber-600">Catatan: {line.catatan}</p>
                                    )}
                                    <p className="text-xs text-slate-500">{formatRupiah(unit * line.quantity)}</p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => onQuantity(line.key, line.quantity - 1)}
                                        aria-label={`Kurangi ${item?.nama ?? 'menu'}`}
                                        className="grid size-10 place-items-center lg:size-6 rounded border border-slate-300 bg-white text-xs font-bold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                                    >
                                        -
                                    </button>
                                    <span className="w-5 text-center text-xs font-semibold text-slate-800">
                                        {line.quantity}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => onQuantity(line.key, line.quantity + 1)}
                                        disabled={line.quantity >= 20}
                                        aria-label={`Tambah ${item?.nama ?? 'menu'}`}
                                        className="grid size-10 place-items-center lg:size-6 rounded border border-slate-300 bg-white text-xs font-bold text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        +
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onEdit(line)}
                                        aria-label={`Ubah ${item?.nama ?? 'menu'}`}
                                        className="grid size-10 place-items-center lg:size-6 rounded text-slate-400 hover:bg-slate-200 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                                    >
                                        <Pencil className="size-3" aria-hidden />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onRemove(line.key)}
                                        aria-label={`Hapus ${item?.nama ?? 'menu'}`}
                                        className="grid size-10 place-items-center lg:size-6 rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                                    >
                                        <Trash2 className="size-3" aria-hidden />
                                    </button>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            <div className="space-y-1 border-t border-slate-200 pt-3 text-sm">
                <div className="flex justify-between text-xs text-slate-500">
                    <span>Subtotal</span>
                    <span>{formatRupiah(biaya.subtotal)}</span>
                </div>
                {biaya.pajak > 0 && (
                    <div className="flex justify-between text-xs text-slate-500">
                        <span>
                            Pajak PB1 ({biaya.pajakPersen}%){biaya.modePajak === 'termasuk' && ' termasuk'}
                        </span>
                        <span>{formatRupiah(biaya.pajak)}</span>
                    </div>
                )}
                {biaya.service > 0 && (
                    <div className="flex justify-between text-xs text-slate-500">
                        <span>
                            Service ({biaya.servicePersen}%){biaya.modePajak === 'termasuk' && ' termasuk'}
                        </span>
                        <span>{formatRupiah(biaya.service)}</span>
                    </div>
                )}
                <div className="flex justify-between pt-1 text-base font-bold text-slate-900">
                    <span>Total</span>
                    <span className="text-primary-600">{formatRupiah(biaya.total)}</span>
                </div>
            </div>
        </div>
    );
}

export function KasirWorkspace({
    restaurantName,
    stafEmail,
    pengaturan,
    orders,
    ordersLoading,
    ordersError,
    processingId,
    onConfirmCash,
    onPrint,
    onChanged,
}: KasirWorkspaceProps) {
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
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('semua');
    const [shift, setShift] = useState<ShiftState | null>(null);
    const [shiftLoading, setShiftLoading] = useState(true);
    const [shiftSaving, setShiftSaving] = useState(false);
    const [shiftError, setShiftError] = useState<string | null>(null);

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

    const loadShift = useCallback(async () => {
        try {
            const data = await apiRequest<ShiftState>('/api/kasir/shift', { method: 'GET' });

            setShift(data);
            setShiftError(null);
        } catch (failure) {
            setShiftError(apiErrorMessage(failure));
        } finally {
            setShiftLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadShift();
    }, [loadShift]);

    const activeShiftId = shift?.active?.id ?? null;

    useEffect(() => {
        if (!activeShiftId) {
            return;
        }

        const timer = window.setInterval(() => {
            void loadShift();
        }, 30_000);

        return () => window.clearInterval(timer);
    }, [activeShiftId, loadShift]);

    useEffect(() => {
        if (!notice) {
            return;
        }

        const timer = window.setTimeout(() => setNotice(null), 5000);

        return () => window.clearTimeout(timer);
    }, [notice]);

    const selectedTable = tables.find((table) => table.id === selectedTableId) ?? null;
    const activeBillForTable = bills.find((bill) => bill.tableId === selectedTableId) ?? null;
    const selectedBill = selectedBillCode ? (bills.find((bill) => bill.code === selectedBillCode) ?? null) : null;

    const subtotal = draft.reduce((sum, line) => {
        const item = menu.find((candidate) => candidate.id === line.menuId);
        const extra = line.modifiers.reduce((total, modifier) => total + modifier.hargaTambahan, 0);

        return item ? sum + (item.harga + extra) * line.quantity : sum;
    }, 0);
    const biaya = hitungBiaya(subtotal, pengaturan);
    const filteredOrders = useMemo(
        () => orders.filter((order) => statusFilter === 'semua' || orderBucket(order) === statusFilter),
        [orders, statusFilter],
    );
    const paidOrders = orders.filter((order) => orderBucket(order) === 'lunas');
    const paidTotal = paidOrders.reduce((sum, order) => sum + order.total, 0);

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

    function scrollToShift() {
        document.getElementById('shift-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function requireActiveShift(): boolean {
        if (!shift?.active) {
            setError('Mulai shift dulu untuk menerima tunai.');
            scrollToShift();
            return false;
        }

        return true;
    }

    async function startShift(uangAwal: number) {
        setShiftSaving(true);
        setShiftError(null);
        setError(null);

        try {
            const data = await apiRequest<ShiftState>('/api/kasir/shift', {
                method: 'POST',
                body: JSON.stringify({ uangAwal }),
            });

            setShift(data);
            setNotice(`Shift dimulai. Uang awal ${formatRupiah(uangAwal)}.`);
        } catch (failure) {
            const message = apiErrorMessage(failure);
            setShiftError(message);
            setError(message);
            throw failure;
        } finally {
            setShiftSaving(false);
        }
    }

    async function closeShift(input: CloseShiftInput) {
        setShiftSaving(true);
        setShiftError(null);
        setError(null);

        try {
            const result = await apiRequest<CloseShiftResponse>('/api/kasir/shift/tutup', {
                method: 'POST',
                body: JSON.stringify(input),
            });

            setShift(result.status);
            setNotice(
                result.closed.selisih === 0
                    ? 'Shift ditutup. Uang fisik sesuai dengan sistem.'
                    : `Shift ditutup. Selisih ${formatRupiah(result.closed.selisih)}.`,
            );
        } catch (failure) {
            const message = apiErrorMessage(failure);
            setShiftError(message);
            setError(message);
            throw failure;
        } finally {
            setShiftSaving(false);
        }
    }

    async function confirmCashOrder(order: KasirOrder) {
        if (!requireActiveShift()) {
            return;
        }

        await onConfirmCash(order);
        await loadShift();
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
        if (mode !== 'open_bill') {
            setMode('open_bill');
            setDraft([]);
            setQris(null);
            setReceipt(null);
        }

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
                body: JSON.stringify({ items, namaPelanggan: namaPelanggan.trim() || null }),
            });

            return { bill, added: true };
        }

        try {
            const bill = await apiRequest<OpenBill>('/api/kasir/bill', {
                method: 'POST',
                body: JSON.stringify({
                    mejaId: table.id,
                    items,
                    namaPelanggan: namaPelanggan.trim() || null,
                }),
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
                body: JSON.stringify({ items, namaPelanggan: namaPelanggan.trim() || null }),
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

        if (mode !== 'open_bill' && metode === 'tunai' && !requireActiveShift()) {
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
                setNamaPelanggan('');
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
                    namaPelanggan: namaPelanggan.trim() || null,
                    items,
                    metode,
                }),
            });

            await load();
            await onChanged();
            setDraft([]);
            setNamaPelanggan('');

            if (metode === 'tunai') {
                await loadShift();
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
        if (closeMethod === 'tunai' && !requireActiveShift()) {
            return;
        }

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

            if (closeMethod === 'tunai') {
                await loadShift();
            }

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

    function quickAdd(item: MenuForOrder) {
        setDraft((current) => {
            const existing = current.find(
                (line) => line.menuId === item.id && line.modifiers.length === 0 && !line.catatan,
            );

            if (existing) {
                return current.map((line) =>
                    line.key === existing.key ? { ...line, quantity: Math.min(20, line.quantity + 1) } : line,
                );
            }

            return [...current, { key: draftKey(), menuId: item.id, quantity: 1, modifiers: [], catatan: '' }];
        });
    }

    const modeOptions: ReadonlyArray<{ value: Mode; label: string; description: string; icon: typeof ReceiptText }> = [
        {
            value: 'open_bill',
            label: 'Open Bill',
            description: 'Pesan dulu, bayar di akhir.',
            icon: ReceiptText,
        },
        {
            value: 'dine_in',
            label: 'Bayar di Tempat',
            description: 'Dine-in, bayar di awal.',
            icon: UtensilsCrossed,
        },
        {
            value: 'takeaway',
            label: 'Take Away',
            description: 'Bungkus, bayar di awal.',
            icon: ShoppingBag,
        },
    ];

    const processLabel =
        mode === 'open_bill'
            ? activeBillForTable
                ? `Tambah ke Bill ${selectedTable?.nama ?? ''}`.trim()
                : 'Simpan ke Bill'
            : 'Proses Bayar';

    return (
        <div className="min-h-full bg-gray-100 p-4 sm:p-6">
            <div className="mx-auto max-w-7xl space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-600">POS</p>
                        <h1 className="text-2xl font-extrabold text-gray-900">Kasir</h1>
                        <p className="text-sm text-gray-500">
                            Mode cepat, minim scroll, dan shift kasir dalam satu layar.
                        </p>
                    </div>
                    <span className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 shadow-sm">
                        {restaurantName}
                    </span>
                </div>

                <ShiftPanel
                    shift={shift}
                    loading={shiftLoading}
                    saving={shiftSaving}
                    error={shiftError}
                    onStart={startShift}
                    onCloseShift={closeShift}
                />

                <div className="rounded-card border border-gray-200 bg-white p-2 shadow-card">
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
                                    title={option.description}
                                    onClick={() => resetFlow(option.value)}
                                    className={cn(
                                        'flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                                        selected
                                            ? 'bg-primary-600 text-white'
                                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                                    )}
                                >
                                    <Icon className="size-4" aria-hidden />
                                    {option.label}
                                </button>
                            );
                        })}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-1 pt-2">
                        <p className="text-xs text-slate-500">Mode Cepat • Minim Scroll</p>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700">
                                <span className="size-1.5 rounded-full bg-brand-500" aria-hidden />
                                {shift?.active ? 'Shift Aktif' : 'Shift Belum Dimulai'}
                            </span>
                            {stafEmail && <span className="text-[11px] text-slate-500">{stafEmail}</span>}
                        </div>
                    </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-12">
                    <section
                        id="pilih-menu"
                        className="flex scroll-mt-6 flex-col gap-3 rounded-card border border-gray-200 bg-white p-4 shadow-card lg:col-span-7"
                    >
                        {loading && menu.length === 0 ? (
                            <p className="py-6 text-center text-sm text-slate-400">Memuat menu...</p>
                        ) : (
                            <OrderPicker
                                menu={menu}
                                onPick={(item) => setCustomizer({ menu: item, initial: null, editingKey: null })}
                                onQuickAdd={quickAdd}
                            />
                        )}
                    </section>

                    <aside className="flex flex-col justify-between gap-4 rounded-card border border-gray-200 bg-white p-4 shadow-card lg:col-span-5">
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
                            onClear={() => setDraft([])}
                        />

                        <div className="space-y-3 border-t border-slate-200 pt-3">
                            <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                                3. Pelanggan & Pembayaran
                            </h3>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                <input
                                    type="text"
                                    value={namaPelanggan}
                                    onChange={(event) => setNamaPelanggan(event.target.value)}
                                    maxLength={100}
                                    placeholder="Nama pelanggan (opsional)"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
                                />

                                {mode !== 'takeaway' ? (
                                    <select
                                        value={selectedTableId ?? ''}
                                        onChange={(event) =>
                                            setSelectedTableId(event.target.value ? Number(event.target.value) : null)
                                        }
                                        aria-label="Pilih meja"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none"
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
                                ) : (
                                    <div className="flex min-h-10 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-500">
                                        Take away tanpa meja
                                    </div>
                                )}
                            </div>

                            {mode === 'open_bill' && selectedTable && (
                                <p className="rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-xs font-semibold text-primary-700">
                                    {activeBillForTable
                                        ? `Item masuk ke ${activeBillForTable.code} (${activeBillForTable.tableName}).`
                                        : `Bill baru akan dibuat untuk ${selectedTable.nama}.`}
                                </p>
                            )}

                            {mode === 'dine_in' && activeBillForTable && (
                                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
                                    Meja punya bill aktif. Pesanan Bayar di Tempat tetap dibayar di awal dan tidak
                                    digabung ke bill.
                                </p>
                            )}

                            {mode !== 'open_bill' && (
                                <div className="grid grid-cols-2 gap-2">
                                    <Button
                                        type="button"
                                        variant={metode === 'tunai' ? 'cashier' : 'neutral'}
                                        onClick={() => setMetode('tunai')}
                                    >
                                        <Wallet className="size-4" aria-hidden />
                                        Tunai
                                    </Button>
                                    <Button
                                        type="button"
                                        variant={metode === 'qris' ? 'cashier' : 'neutral'}
                                        onClick={() => setMetode('qris')}
                                    >
                                        <QrCode className="size-4" aria-hidden />
                                        QRIS
                                    </Button>
                                </div>
                            )}

                            {mode !== 'open_bill' && metode === 'tunai' && !shiftLoading && !shift?.active && (
                                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                                    <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                                    <p className="flex-1">Shift belum dimulai. Tunai tidak bisa diproses.</p>
                                    <button
                                        type="button"
                                        onClick={scrollToShift}
                                        className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                                    >
                                        Mulai Shift
                                    </button>
                                </div>
                            )}

                            <Button
                                type="button"
                                variant="cashier"
                                size="lg"
                                fullWidth
                                loading={processing}
                                disabled={draft.length === 0 || (mode !== 'takeaway' && !selectedTable)}
                                onClick={() => void processOrder()}
                            >
                                {processLabel}
                            </Button>
                        </div>
                    </aside>
                </div>

                {selectedBill && (
                    <section
                        id="bill-detail"
                        className="scroll-mt-6 space-y-3 rounded-xl border border-primary-200 bg-white p-4"
                    >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <p className="text-xs font-semibold tracking-wide text-primary-700 uppercase">
                                    {selectedBill.code}
                                </p>
                                <h2 className="text-lg font-bold text-slate-800">{selectedBill.tableName}</h2>
                            </div>
                            <div className="text-right">
                                <p className="text-xs text-slate-500">Total bill</p>
                                <p className="text-xl font-bold text-primary-600">{formatRupiah(selectedBill.total)}</p>
                            </div>
                        </div>

                        <div className="space-y-2">
                            {selectedBill.orders.map((order) => (
                                <div key={order.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <ReceiptText className="size-4 text-slate-400" aria-hidden />
                                            <span className="text-xs font-semibold text-slate-700">{order.code}</span>
                                        </div>
                                        <StatusBadge status={order.status} />
                                    </div>
                                    <ul className="mt-2 space-y-2 text-sm">
                                        {order.items.map((item, index) => (
                                            <li key={`${order.id}-${index}`} className="space-y-0.5">
                                                <div className="flex justify-between gap-3">
                                                    <span className="text-slate-700">
                                                        <span className="font-semibold text-primary-700">
                                                            {item.quantity}x
                                                        </span>{' '}
                                                        {item.name}
                                                    </span>
                                                    <span className="text-slate-500">
                                                        {formatRupiah(item.price * item.quantity)}
                                                    </span>
                                                </div>
                                                {item.modifiers.length > 0 && (
                                                    <p className="pl-5 text-xs font-medium text-primary-700">
                                                        {modifierText(item.modifiers)}
                                                    </p>
                                                )}
                                                {item.catatan && (
                                                    <p className="pl-5 text-xs text-amber-600">
                                                        Catatan: {item.catatan}
                                                    </p>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                    <p className="mt-2 text-right text-sm font-bold text-slate-800">
                                        {formatRupiah(order.total)}
                                    </p>
                                </div>
                            ))}
                        </div>

                        {selectedBill.paymentStatus && (
                            <p className="text-sm font-semibold text-amber-700">
                                {paymentStatusLabel(selectedBill.paymentStatus)}
                            </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                            <Button size="sm" variant="neutral" onClick={() => addToBill(selectedBill)}>
                                <Plus className="size-4" aria-hidden />
                                Tambah Pesanan
                            </Button>
                            {selectedBill.paymentStatus === 'pending' && selectedBill.paymentLinkUrl && (
                                <Button size="sm" variant="neutral" onClick={() => showBillQris(selectedBill)}>
                                    Tampilkan QR
                                </Button>
                            )}
                            <Button
                                size="sm"
                                variant="cashier"
                                loading={processing}
                                onClick={() => void closeBill(selectedBill, 'tunai')}
                            >
                                Tutup & Bayar Tunai
                            </Button>
                            {selectedBill.paymentStatus !== 'pending' && (
                                <Button
                                    size="sm"
                                    variant="cashier"
                                    loading={processing}
                                    onClick={() => void closeBill(selectedBill, 'qris')}
                                >
                                    Tutup & Bayar QRIS
                                </Button>
                            )}
                        </div>
                    </section>
                )}

                {qris && (
                    <div className="grid gap-4 rounded-xl border border-primary-200 bg-white p-4 sm:grid-cols-[minmax(0,14rem)_1fr] sm:items-center">
                        <div className="flex items-center justify-between gap-3 sm:col-span-2">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-700">QRIS {qris.code}</h2>
                                <p className="text-xs text-slate-500">
                                    {qris.table}
                                    {qris.namaPelanggan ? ` · ${qris.namaPelanggan}` : ''}
                                </p>
                            </div>
                            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                                {qris.paymentStatus === 'paid' ? 'Lunas' : 'Menunggu pembayaran'}
                            </span>
                        </div>
                        {qris.qrSvg ? (
                            <div className="mx-auto aspect-square w-full max-w-56 rounded-xl border border-slate-200 bg-white p-4">
                                <QrImage
                                    svg={qris.qrSvg}
                                    label={`QRIS ${qris.code}`}
                                    className="size-full object-contain"
                                />
                            </div>
                        ) : (
                            <p className="text-sm text-slate-500">
                                QR belum tersedia. Gunakan tautan pembayaran di samping.
                            </p>
                        )}
                        <div className="space-y-3">
                            <div>
                                <p className="text-sm text-slate-500">Nominal pembayaran</p>
                                <p className="text-2xl font-bold text-slate-800">{formatRupiah(qris.amountGross)}</p>
                                {qris.fee !== null && qris.fee > 0 && (
                                    <p className="text-xs text-slate-500">
                                        Termasuk biaya layanan {formatRupiah(qris.fee)}.
                                    </p>
                                )}
                            </div>
                            <a
                                href={qris.paymentLinkUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                            >
                                Bayar sekarang
                            </a>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    variant="neutral"
                                    size="sm"
                                    loading={checkingQris}
                                    onClick={() => void checkQrisStatus()}
                                >
                                    <RefreshCw className="size-4" aria-hidden />
                                    Cek status
                                </Button>
                                <Button type="button" variant="neutral" size="sm" onClick={() => setQris(null)}>
                                    Tutup tampilan
                                </Button>
                            </div>
                        </div>
                    </div>
                )}

                {receipt && (
                    <div className="space-y-3 rounded-xl border border-primary-200 bg-white p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-700">Pesanan tunai selesai</h2>
                                <p className="text-xs text-slate-500">
                                    {receipt.code} · {receipt.table}
                                    {receipt.namaPelanggan ? ` · ${receipt.namaPelanggan}` : ''}
                                </p>
                            </div>
                            <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700">
                                Lunas tunai
                            </span>
                        </div>
                        <p className="text-2xl font-bold text-primary-600">{formatRupiah(receipt.total)}</p>
                        <ul className="space-y-1 text-sm">
                            {receipt.items.map((item, index) => (
                                <li key={`${item.name}-${index}`} className="flex justify-between gap-3">
                                    <span className="text-slate-700">
                                        {item.quantity}x {item.name}
                                        {item.modifiers.length > 0 && (
                                            <span className="block text-xs text-primary-700">
                                                {modifierText(item.modifiers)}
                                            </span>
                                        )}
                                        {item.catatan && (
                                            <span className="block text-xs text-amber-600">
                                                Catatan: {item.catatan}
                                            </span>
                                        )}
                                    </span>
                                    <span className="shrink-0 font-semibold text-slate-800">
                                        {formatRupiah(item.price * item.quantity)}
                                    </span>
                                </li>
                            ))}
                        </ul>
                        <div className="flex flex-wrap gap-2">
                            <Button type="button" variant="cashier" size="sm" onClick={() => window.print()}>
                                <Printer className="size-4" aria-hidden />
                                Cetak struk 80mm
                            </Button>
                            <Button type="button" variant="neutral" size="sm" onClick={() => setReceipt(null)}>
                                Tutup ringkasan
                            </Button>
                        </div>
                    </div>
                )}

                <section className="space-y-3 rounded-card border border-gray-200 bg-white p-4 shadow-card">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h2 className="text-sm font-semibold text-slate-700">Pesanan Hari Ini</h2>
                            <p className="text-xs text-slate-500">
                                {paidOrders.length} lunas • {formatRupiah(paidTotal)}
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {(
                                [
                                    { value: 'semua', label: 'Semua' },
                                    { value: 'menunggu', label: 'Menunggu Bayar' },
                                    { value: 'lunas', label: 'Lunas' },
                                    { value: 'kedaluwarsa', label: 'Kedaluwarsa' },
                                ] as const
                            ).map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    onClick={() => setStatusFilter(option.value)}
                                    className={cn(
                                        'min-h-10 rounded-full px-3 py-1 text-xs font-bold transition-colors lg:min-h-0',
                                        statusFilter === option.value
                                            ? 'bg-slate-800 text-white'
                                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
                                    )}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {bills.length > 0 && (
                        <div className="rounded-lg border border-primary-200 bg-primary-50 p-2.5">
                            <div className="mb-2 flex items-center justify-between">
                                <p className="text-xs font-semibold tracking-wide text-primary-700 uppercase">
                                    Bill aktif
                                </p>
                                <span className="text-xs font-semibold text-primary-700">{bills.length}</span>
                            </div>
                            <div className="space-y-1.5">
                                {bills.map((bill) => (
                                    <div
                                        key={bill.code}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2"
                                    >
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-slate-800">{bill.tableName}</p>
                                            <p className="text-xs text-slate-500">
                                                {bill.code} · {bill.orders.length} pesanan
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-bold text-primary-700">
                                                {formatRupiah(bill.total)}
                                            </span>
                                            <Button size="sm" variant="neutral" onClick={() => addToBill(bill)}>
                                                Tambah
                                            </Button>
                                            <Button size="sm" variant="cashier" onClick={() => viewBill(bill)}>
                                                Tutup
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {ordersError && (
                        <p
                            role="alert"
                            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                        >
                            {ordersError}
                        </p>
                    )}

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
                            <thead>
                                <tr className="border-b border-slate-200 text-xs text-slate-500">
                                    <th className="py-2 pr-3 font-medium">Kode</th>
                                    <th className="px-3 py-2 font-medium">Pelanggan / Meja</th>
                                    <th className="px-3 py-2 font-medium">Waktu</th>
                                    <th className="px-3 py-2 font-medium">Metode</th>
                                    <th className="px-3 py-2 font-medium">Status</th>
                                    <th className="px-3 py-2 text-right font-medium">Total</th>
                                    <th className="py-2 pl-3 text-right font-medium">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {ordersLoading ? (
                                    <tr>
                                        <td colSpan={7} className="py-6 text-center text-xs text-slate-400">
                                            Memuat pesanan...
                                        </td>
                                    </tr>
                                ) : filteredOrders.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="py-6 text-center text-xs text-slate-400">
                                            Belum ada pesanan pada filter ini.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredOrders.map((order) => {
                                        const pill = orderStatusPill(order);

                                        return (
                                            <tr key={order.id} className="hover:bg-slate-50">
                                                <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-slate-700">
                                                    {order.code}
                                                </td>
                                                <td className="px-3 py-2.5 text-slate-700">{customerLabel(order)}</td>
                                                <td className="px-3 py-2.5 text-xs text-slate-500">
                                                    {formatTime(order.createdAt)}
                                                </td>
                                                <td className="px-3 py-2.5 text-xs text-slate-600">
                                                    {methodLabel(order)}
                                                </td>
                                                <td className="px-3 py-2.5">
                                                    <span
                                                        className={cn(
                                                            'rounded-full px-2 py-0.5 text-xs font-medium',
                                                            pill.className,
                                                        )}
                                                    >
                                                        {pill.label}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-2.5 text-right font-semibold text-slate-800">
                                                    {formatRupiah(order.total)}
                                                </td>
                                                <td className="py-2.5 pl-3 text-right">
                                                    <div className="flex justify-end gap-1">
                                                        {order.status === 'menunggu_pembayaran' && (
                                                            <Button
                                                                variant="cashier"
                                                                size="sm"
                                                                loading={processingId === order.id}
                                                                onClick={() => void confirmCashOrder(order)}
                                                            >
                                                                Tandai Lunas
                                                            </Button>
                                                        )}
                                                        <Button
                                                            variant="neutral"
                                                            size="sm"
                                                            onClick={() => onPrint(order)}
                                                        >
                                                            Cetak
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>
            </div>

            {(error || notice) && (
                <div className="pointer-events-none fixed inset-x-4 top-4 z-[70] mx-auto max-w-xl">
                    <div
                        role={error ? 'alert' : 'status'}
                        aria-live={error ? 'assertive' : 'polite'}
                        className={cn(
                            'pointer-events-auto flex items-start gap-3 rounded-card border bg-white px-4 py-3 shadow-2xl',
                            error ? 'border-error/20' : 'border-brand-200',
                        )}
                    >
                        <span
                            className={cn(
                                'grid size-8 shrink-0 place-items-center rounded-lg',
                                error ? 'bg-error/10 text-error-strong' : 'bg-brand-50 text-brand-700',
                            )}
                        >
                            {error ? (
                                <AlertCircle className="size-4" aria-hidden />
                            ) : (
                                <CheckCircle2 className="size-4" aria-hidden />
                            )}
                        </span>
                        <p
                            className={cn(
                                'min-w-0 flex-1 text-sm font-semibold',
                                error ? 'text-error-strong' : 'text-brand-700',
                            )}
                        >
                            {error ?? notice}
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setError(null);
                                setNotice(null);
                            }}
                            aria-label="Tutup notifikasi"
                            className="grid size-8 shrink-0 place-items-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        >
                            <X className="size-4" aria-hidden />
                        </button>
                    </div>
                </div>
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
        </div>
    );
}
