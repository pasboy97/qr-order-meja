import { ImageOff, Minus, Pencil, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { QrImage } from '../QrImage';
import { MenuCustomizer } from '../menu/MenuCustomizer';
import type { MenuForOrder, MenuSelection } from '../menu/MenuCustomizer';
import { Button } from '../ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/Card';
import { StatusBadge } from '../ui/StatusBadge';
import type { OrderStatus } from '../ui/StatusBadge';
import { cn } from '../ui/cn';
import { apiErrorMessage, apiRequest } from '../../lib/api';
import { formatTime } from '../../lib/datetime';
import { formatRupiah } from '../../lib/format';
import type { CartModifier } from '../../contexts/CartContext';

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

interface QrisInfo {
    billCode: string;
    total: number;
    amountGross: number;
    fee: number | null;
    paymentStatus: string;
    paymentLinkUrl: string;
    qrSvg: string | null;
}

export interface DraftLine {
    key: string;
    menuId: number;
    quantity: number;
    modifiers: CartModifier[];
    catatan: string;
}

interface CustomizerState {
    menu: MenuForOrder;
    initial: MenuSelection | null;
    editingKey: string | null;
}

type BillMode = 'create' | 'view' | 'add';

interface OpenBillPanelProps {
    onChanged: () => void | Promise<void>;
}

function draftKey(): string {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function modifierText(modifiers: CartModifier[] | BillModifier[]): string {
    return modifiers
        .map((modifier) =>
            modifier.hargaTambahan > 0
                ? `${modifier.namaOpsi} (+${formatRupiah(modifier.hargaTambahan)})`
                : modifier.namaOpsi,
        )
        .join(', ');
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

export interface BillMenuPickerProps {
    menu: MenuForOrder[];
    draft: DraftLine[];
    onPick: (menu: MenuForOrder) => void;
    onEdit: (line: DraftLine) => void;
    onQuantity: (key: string, quantity: number) => void;
    onRemove: (key: string) => void;
    onSubmit: () => void;
    submitLabel: string;
    processing: boolean;
    error: string | null;
    draftTitle?: string;
    showSubmit?: boolean;
}

export function BillMenuPicker({
    menu,
    draft,
    onPick,
    onEdit,
    onQuantity,
    onRemove,
    onSubmit,
    submitLabel,
    processing,
    error,
    draftTitle = 'Pilihan pesanan',
    showSubmit = true,
}: BillMenuPickerProps) {
    const subtotal = draft.reduce((sum, line) => {
        const item = menu.find((candidate) => candidate.id === line.menuId);
        const extra = line.modifiers.reduce((total, modifier) => total + modifier.hargaTambahan, 0);

        return item ? sum + (item.harga + extra) * line.quantity : sum;
    }, 0);

    return (
        <div className="space-y-4">
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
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

            {draft.length > 0 && (
                <div className="space-y-2 rounded-button border border-line bg-canvas p-3">
                    <p className="text-sm font-bold text-ink">{draftTitle}</p>
                    {draft.map((line) => {
                        const item = menu.find((candidate) => candidate.id === line.menuId);
                        const extra = line.modifiers.reduce((total, modifier) => total + modifier.hargaTambahan, 0);
                        const unit = (item?.harga ?? 0) + extra;

                        return (
                            <div
                                key={line.key}
                                className="space-y-1 border-b border-line py-2 last:border-b-0 last:pb-0"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="font-semibold text-ink">{item?.nama ?? 'Menu'}</p>
                                        {line.modifiers.length > 0 && (
                                            <p className="text-xs text-primary-700">{modifierText(line.modifiers)}</p>
                                        )}
                                        {line.catatan && (
                                            <p className="text-xs text-warning-strong">Catatan: {line.catatan}</p>
                                        )}
                                    </div>
                                    <p className="shrink-0 text-sm font-bold text-ink">
                                        {formatRupiah(unit * line.quantity)}
                                    </p>
                                </div>
                                <div className="flex items-center justify-between gap-2">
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

            {error && (
                <p
                    role="alert"
                    className="rounded-button border border-error/30 bg-error/10 px-3 py-2 text-sm text-error-strong"
                >
                    {error}
                </p>
            )}

            {showSubmit && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                    <div>
                        <p className="text-xs text-muted">Subtotal item</p>
                        <p className="text-lg font-bold text-primary-700">{formatRupiah(subtotal)}</p>
                    </div>
                    <Button type="button" loading={processing} disabled={draft.length === 0} onClick={onSubmit}>
                        {submitLabel}
                    </Button>
                </div>
            )}
        </div>
    );
}

export function OpenBillPanel({ onChanged }: OpenBillPanelProps) {
    const [tables, setTables] = useState<TableOption[]>([]);
    const [menu, setMenu] = useState<MenuForOrder[]>([]);
    const [bills, setBills] = useState<OpenBill[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
    const [mode, setMode] = useState<BillMode | null>(null);
    const [draft, setDraft] = useState<DraftLine[]>([]);
    const [customizer, setCustomizer] = useState<CustomizerState | null>(null);
    const [processing, setProcessing] = useState(false);
    const [qris, setQris] = useState<QrisInfo | null>(null);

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
    const selectedBill = bills.find((bill) => bill.tableId === selectedTableId) ?? null;
    const selectedMenu = customizer?.menu ?? null;

    function chooseTable(table: TableOption) {
        const bill = bills.find((candidate) => candidate.tableId === table.id) ?? null;

        setSelectedTableId(table.id);
        setMode(bill ? 'view' : 'create');
        setDraft([]);
        setActionError(null);
        setNotice(null);
        setQris(null);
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

    function setDraftQuantity(key: string, quantity: number) {
        setDraft((current) =>
            quantity <= 0
                ? current.filter((line) => line.key !== key)
                : current.map((line) => (line.key === key ? { ...line, quantity: Math.min(20, quantity) } : line)),
        );
    }

    async function submitItems() {
        if (!selectedTable || draft.length === 0) {
            return;
        }

        setProcessing(true);
        setActionError(null);
        setNotice(null);

        const items = draft.map((line) => ({
            menuId: line.menuId,
            jumlah: line.quantity,
            opsiModifierIds: line.modifiers.map((modifier) => modifier.opsiId),
            catatan: line.catatan || null,
        }));

        try {
            const url = mode === 'add' ? `/api/kasir/bill/${selectedTable.id}/tambah` : '/api/kasir/bill';
            const body = mode === 'add' ? { items } : { mejaId: selectedTable.id, items };

            await apiRequest<OpenBill>(url, { method: 'POST', body: JSON.stringify(body) });
            await load();
            await onChanged();

            setMode('view');
            setDraft([]);
            setQris(null);
            setNotice(
                mode === 'add'
                    ? 'Pesanan ditambahkan ke bill.'
                    : `Bill ${selectedTable.nama} dibuka. Pesanan diteruskan ke dapur.`,
            );
        } catch (failure) {
            setActionError(apiErrorMessage(failure));
        } finally {
            setProcessing(false);
        }
    }

    async function closeBill(metode: 'tunai' | 'qris') {
        if (!selectedTable) {
            return;
        }

        setProcessing(true);
        setActionError(null);
        setNotice(null);

        try {
            const response = await apiRequest<BillCloseResponse>(`/api/kasir/bill/${selectedTable.id}/tutup`, {
                method: 'POST',
                body: JSON.stringify({ metode }),
            });

            await load();
            await onChanged();

            if (metode === 'qris' && response.paymentLinkUrl) {
                setQris({
                    billCode: response.billCode,
                    total: response.total,
                    amountGross: response.amountGross ?? response.total,
                    fee: response.fee ?? null,
                    paymentStatus: response.paymentStatus ?? 'pending',
                    paymentLinkUrl: response.paymentLinkUrl,
                    qrSvg: response.qrSvg ?? null,
                });
                setMode('view');
                setNotice('QRIS dibuat. Tunjukkan QR atau tautan ke pelanggan.');
            } else {
                setNotice(`Bill ${response.billCode} ditutup dengan ${metode}.`);
                setSelectedTableId(null);
                setMode(null);
                setQris(null);
                setDraft([]);
            }
        } catch (failure) {
            setActionError(apiErrorMessage(failure));
        } finally {
            setProcessing(false);
        }
    }

    function showBillQris(bill: OpenBill) {
        if (!bill.paymentLinkUrl) {
            return;
        }

        setQris({
            billCode: bill.code,
            total: bill.total,
            amountGross: bill.paymentAmount ?? bill.total,
            fee: null,
            paymentStatus: bill.paymentStatus ?? 'pending',
            paymentLinkUrl: bill.paymentLinkUrl,
            qrSvg: bill.qrSvg,
        });
    }

    return (
        <section aria-labelledby="open-bill-title" className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 id="open-bill-title" className="text-xl font-bold">
                        Open Bill
                    </h2>
                    <p className="text-sm text-muted">
                        Buka bill per meja, tambah pesanan dengan modifier, lalu tutup dengan tunai atau QRIS.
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
                    className="rounded-button border border-success/30 bg-success/10 px-4 py-3 text-sm text-success-strong"
                >
                    {notice}
                </div>
            )}

            {loading && tables.length === 0 ? (
                <p className="text-sm text-muted">Memuat meja...</p>
            ) : tables.length === 0 ? (
                <Card>
                    <CardContent>
                        <p className="text-muted">Belum ada meja aktif.</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {tables.map((table) => {
                        const bill = bills.find((candidate) => candidate.tableId === table.id) ?? null;

                        return (
                            <button
                                key={table.id}
                                type="button"
                                onClick={() => chooseTable(table)}
                                className={cn(
                                    'rounded-card border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2',
                                    bill
                                        ? 'border-primary-200 bg-primary-50'
                                        : 'border-line bg-surface hover:border-primary-300 hover:bg-canvas',
                                )}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <span className="font-bold text-ink">{table.nama}</span>
                                    <span
                                        className={cn(
                                            'rounded-full px-2 py-0.5 text-xs font-semibold',
                                            bill ? 'bg-primary-100 text-primary-700' : 'bg-canvas text-muted',
                                        )}
                                    >
                                        {bill ? 'Bill terbuka' : 'Kosong'}
                                    </span>
                                </div>
                                {bill ? (
                                    <>
                                        <p className="mt-2 text-xs font-semibold tracking-wide text-primary-700 uppercase">
                                            {bill.code}
                                        </p>
                                        <p className="mt-1 text-lg font-bold text-ink">{formatRupiah(bill.total)}</p>
                                        <p className="mt-1 text-xs text-muted">Klik untuk lihat bill</p>
                                    </>
                                ) : (
                                    <p className="mt-2 text-sm text-muted">Klik untuk membuka bill.</p>
                                )}
                            </button>
                        );
                    })}
                </div>
            )}

            {selectedTable && mode === 'create' && (
                <Card>
                    <CardHeader>
                        <CardTitle>Buka Bill {selectedTable.nama}</CardTitle>
                        <CardDescription>
                            Pilih menu dan modifier. Pesanan langsung diteruskan ke dapur.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <BillMenuPicker
                            menu={menu}
                            draft={draft}
                            onPick={(item) => setCustomizer({ menu: item, initial: null, editingKey: null })}
                            onEdit={(line) => {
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
                            }}
                            onQuantity={setDraftQuantity}
                            onRemove={(key) => setDraft((current) => current.filter((line) => line.key !== key))}
                            onSubmit={() => void submitItems()}
                            submitLabel="Buat Bill"
                            processing={processing}
                            error={actionError}
                        />
                    </CardContent>
                </Card>
            )}

            {selectedTable && selectedBill && (mode === 'view' || mode === 'add') && (
                <Card>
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
                                            <span className="text-xs text-muted">{formatTime(order.createdAt)}</span>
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

                        {mode === 'view' && actionError && (
                            <p
                                role="alert"
                                className="rounded-button border border-error/30 bg-error/10 px-3 py-2 text-sm text-error-strong"
                            >
                                {actionError}
                            </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                            {selectedBill.paymentStatus !== 'pending' && mode === 'view' && (
                                <Button variant="secondary" size="sm" onClick={() => setMode('add')}>
                                    <Plus className="size-4" aria-hidden />
                                    Tambah Pesanan
                                </Button>
                            )}
                            {mode === 'add' && (
                                <Button variant="ghost" size="sm" onClick={() => setMode('view')}>
                                    Batal tambah
                                </Button>
                            )}
                            {selectedBill.paymentStatus === 'pending' && selectedBill.paymentLinkUrl && (
                                <Button variant="secondary" size="sm" onClick={() => showBillQris(selectedBill)}>
                                    Tampilkan QR
                                </Button>
                            )}
                            <Button size="sm" loading={processing} onClick={() => void closeBill('tunai')}>
                                Tutup & Bayar Tunai
                            </Button>
                            {selectedBill.paymentStatus !== 'pending' && (
                                <Button size="sm" loading={processing} onClick={() => void closeBill('qris')}>
                                    Tutup & Bayar QRIS
                                </Button>
                            )}
                        </div>

                        {mode === 'add' && (
                            <div className="border-t border-line pt-4">
                                <p className="mb-2 font-semibold text-ink">Tambah pesanan</p>
                                <BillMenuPicker
                                    menu={menu}
                                    draft={draft}
                                    onPick={(item) => setCustomizer({ menu: item, initial: null, editingKey: null })}
                                    onEdit={(line) => {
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
                                    }}
                                    onQuantity={setDraftQuantity}
                                    onRemove={(key) =>
                                        setDraft((current) => current.filter((line) => line.key !== key))
                                    }
                                    onSubmit={() => void submitItems()}
                                    submitLabel="Tambah ke Bill"
                                    processing={processing}
                                    error={actionError}
                                />
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {selectedTable && !selectedBill && mode === 'view' && (
                <Card>
                    <CardContent>
                        <p className="text-muted">Bill meja ini sudah ditutup.</p>
                    </CardContent>
                </Card>
            )}

            {qris && (
                <Card className="border-primary-200">
                    <CardHeader>
                        <CardTitle>QRIS Bill {qris.billCode}</CardTitle>
                        <CardDescription>Tunjukkan QR atau tautan ini ke pelanggan.</CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_1fr] sm:items-center">
                        {qris.qrSvg ? (
                            <div className="mx-auto aspect-square w-full max-w-56 rounded-card border border-line bg-surface p-4">
                                <QrImage
                                    svg={qris.qrSvg}
                                    label={`QRIS bill ${qris.billCode}`}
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
                            <div>
                                <Button variant="secondary" size="sm" onClick={() => setQris(null)}>
                                    Tutup tampilan
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            )}

            {selectedMenu && customizer && (
                <MenuCustomizer
                    menu={selectedMenu}
                    initial={customizer.initial}
                    onClose={() => setCustomizer(null)}
                    onSubmit={addDraftLine}
                />
            )}
        </section>
    );
}
