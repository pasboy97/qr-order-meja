import { formatTime } from '../../lib/datetime';
import { formatRupiah } from '../../lib/format';

export interface ReceiptModifier {
    namaGrup: string;
    namaOpsi: string;
    hargaTambahan: number;
}

export interface ReceiptItem {
    name: string;
    price: number;
    quantity: number;
    catatan: string | null;
    modifiers: ReceiptModifier[];
}

export interface ReceiptOrder {
    code: string;
    table: string;
    tipe: 'dine_in' | 'takeaway';
    namaPelanggan: string | null;
    billId?: number | null;
    createdAt: number;
    status: string;
    total: number;
    paymentStatus: string | null;
    items: ReceiptItem[];
}

export function paymentLabel(order: Pick<ReceiptOrder, 'paymentStatus' | 'status' | 'billId'>): string {
    switch (order.paymentStatus) {
        case 'paid':
            return 'Lunas QRIS';
        case 'tunai':
            return 'Tunai';
        case 'pending':
            return 'Menunggu pembayaran';
        case 'gagal':
            return 'Belum dibayar';
        case 'expired':
            return 'Kedaluwarsa';
        default:
            if (order.status === 'open_bill') {
                return 'Open Bill';
            }

            return order.status === 'menunggu_pembayaran' ? 'Belum dibayar' : 'Belum tercatat';
    }
}

export function modifierLabel(modifier: ReceiptModifier): string {
    return modifier.hargaTambahan > 0
        ? `${modifier.namaOpsi} (+${formatRupiah(modifier.hargaTambahan)})`
        : modifier.namaOpsi;
}

export function PrintReceipt({ order, restaurantName }: { order: ReceiptOrder; restaurantName: string }) {
    return (
        <article className="print-ticket" aria-hidden="true">
            <header className="print-ticket-header">
                <p className="print-ticket-restaurant">{restaurantName}</p>
                <p className="print-ticket-label">STRUK PESANAN</p>
            </header>

            <div className="print-ticket-meta">
                <p>
                    <span>Kode</span>
                    <span>{order.code}</span>
                </p>
                <p>
                    <span>Tipe</span>
                    <span>{order.billId ? 'Open Bill' : order.tipe === 'takeaway' ? 'Take Away' : 'Di Tempat'}</span>
                </p>
                <p>
                    <span>{order.tipe === 'takeaway' ? 'Lokasi' : 'Meja'}</span>
                    <span>{order.table}</span>
                </p>
                {order.namaPelanggan && (
                    <p>
                        <span>Pelanggan</span>
                        <span>{order.namaPelanggan}</span>
                    </p>
                )}
                <p>
                    <span>Jam pesan</span>
                    <span>{formatTime(order.createdAt)}</span>
                </p>
                <p>
                    <span>Pembayaran</span>
                    <span>{paymentLabel(order)}</span>
                </p>
            </div>

            <ul className="print-ticket-items">
                {order.items.map((item, index) => (
                    <li key={`${item.name}-${index}`}>
                        <span>
                            {item.quantity}x {item.name}
                            {item.modifiers.length > 0 && (
                                <span className="print-ticket-modifier">
                                    {item.modifiers.map(modifierLabel).join(', ')}
                                </span>
                            )}
                            {item.catatan && <span className="print-ticket-modifier">Catatan: {item.catatan}</span>}
                        </span>
                        <span>{formatRupiah(item.price * item.quantity)}</span>
                    </li>
                ))}
            </ul>

            <p className="print-ticket-total">
                <span>Total</span>
                <span>{formatRupiah(order.total)}</span>
            </p>
            <p className="print-ticket-footer">Terima kasih.</p>
        </article>
    );
}
