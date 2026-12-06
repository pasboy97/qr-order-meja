import { Clock3, HandCoins, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { cn } from '../ui/cn';
import { formatTime } from '../../lib/datetime';
import { formatRupiah } from '../../lib/format';

export interface ShiftActive {
    id: number;
    mulaiPada: number;
    uangAwal: number;
    totalTunai: number;
    uangSeharusnya: number;
}

export interface ShiftRecipient {
    id: number;
    nama: string;
    peran: string;
}

export interface ShiftState {
    active: ShiftActive | null;
    previousUangDiserahkan: number | null;
    penerima: ShiftRecipient[];
}

export interface ClosedShift {
    id: number;
    mulaiPada: number;
    selesaiPada: number;
    uangAwal: number;
    totalTunaiSistem: number;
    uangDiserahkan: number;
    uangSeharusnya: number;
    selisih: number;
    penerimaId: number | null;
    catatan: string | null;
}

export interface CloseShiftResponse {
    closed: ClosedShift;
    status: ShiftState;
}

export interface CloseShiftInput {
    uangDiserahkan: number;
    penerimaId: number | null;
    catatan: string;
}

interface ShiftPanelProps {
    shift: ShiftState | null;
    loading: boolean;
    saving: boolean;
    error: string | null;
    onStart: (uangAwal: number) => Promise<void>;
    onCloseShift: (input: CloseShiftInput) => Promise<void>;
}

interface ShiftModalProps {
    title: string;
    description: string;
    children: ReactNode;
    onClose: () => void;
}

function ShiftModal({ title, description, children, onClose }: ShiftModalProps) {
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
                aria-labelledby="shift-modal-title"
                className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-gray-200 bg-white p-5 shadow-2xl sm:rounded-2xl"
            >
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                        <h2 id="shift-modal-title" className="text-lg font-bold text-slate-900">
                            {title}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">{description}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup dialog shift"
                        className="grid size-10 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    >
                        <X className="size-5" aria-hidden />
                    </button>
                </div>

                {children}
            </div>
        </div>,
        document.body,
    );
}

function formatSelisih(value: number): string {
    return value < 0 ? `-${formatRupiah(Math.abs(value))}` : formatRupiah(value);
}

export function ShiftPanel({ shift, loading, saving, error, onStart, onCloseShift }: ShiftPanelProps) {
    const [startOpen, setStartOpen] = useState(false);
    const [closeOpen, setCloseOpen] = useState(false);
    const [uangAwal, setUangAwal] = useState('0');
    const [uangFisik, setUangFisik] = useState('0');
    const [penerimaId, setPenerimaId] = useState('');
    const [catatan, setCatatan] = useState('');

    const active = shift?.active ?? null;
    const parsedUangAwal = uangAwal.trim() === '' ? Number.NaN : Number(uangAwal);
    const parsedUangFisik = uangFisik.trim() === '' ? Number.NaN : Number(uangFisik);
    const selisih = active ? (Number.isFinite(parsedUangFisik) ? parsedUangFisik : 0) - active.uangSeharusnya : 0;

    function openStart() {
        setUangAwal(String(shift?.previousUangDiserahkan ?? 0));
        setStartOpen(true);
    }

    function openClose() {
        setUangFisik(String(active?.uangSeharusnya ?? 0));
        setPenerimaId('');
        setCatatan('');
        setCloseOpen(true);
    }

    async function submitStart() {
        const value = parsedUangAwal;

        if (!Number.isInteger(value) || value < 0) {
            return;
        }

        try {
            await onStart(value);
            setStartOpen(false);
        } catch {
            // Pesan kesalahan ditampilkan oleh panel induk.
        }
    }

    async function submitClose() {
        const value = parsedUangFisik;

        if (!Number.isInteger(value) || value < 0) {
            return;
        }

        try {
            await onCloseShift({
                uangDiserahkan: value,
                penerimaId: penerimaId ? Number(penerimaId) : null,
                catatan: catatan.trim(),
            });
            setCloseOpen(false);
        } catch {
            // Pesan kesalahan ditampilkan oleh panel induk.
        }
    }

    return (
        <>
            <section
                id="shift-panel"
                aria-labelledby="shift-title"
                className={cn(
                    'scroll-mt-24 rounded-card border p-4 shadow-card',
                    active ? 'border-gray-200 bg-white' : 'border-amber-200 bg-amber-50/60',
                )}
            >
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                        <span
                            className={cn(
                                'grid size-10 shrink-0 place-items-center rounded-lg',
                                active ? 'bg-primary-50 text-primary-600' : 'bg-amber-50 text-amber-600',
                            )}
                        >
                            <HandCoins className="size-5" aria-hidden />
                        </span>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 id="shift-title" className="text-sm font-semibold text-slate-800">
                                    Shift Kasir
                                </h2>
                                <span
                                    className={cn(
                                        'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                                        active ? 'bg-primary-50 text-primary-700' : 'bg-amber-50 text-amber-700',
                                    )}
                                >
                                    {loading ? 'Memuat...' : active ? 'Aktif' : 'Belum dimulai'}
                                </span>
                            </div>
                            {active ? (
                                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                                    <Clock3 className="size-3.5" aria-hidden />
                                    Shift aktif sejak {formatTime(active.mulaiPada)}
                                </p>
                            ) : (
                                <p className="mt-0.5 text-xs font-medium text-amber-700">
                                    Transaksi tunai diblokir sampai shift dimulai.
                                </p>
                            )}
                        </div>
                    </div>

                    {active ? (
                        <Button type="button" variant="neutral" size="sm" onClick={openClose} disabled={saving}>
                            Serah Terima / Tutup Shift
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            variant="cashier"
                            size="sm"
                            onClick={openStart}
                            loading={saving}
                            disabled={loading}
                        >
                            Mulai Shift
                        </Button>
                    )}
                </div>

                {active && (
                    <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-100 bg-slate-50 p-3 sm:grid-cols-4">
                        <div>
                            <dt className="text-[11px] font-medium text-slate-500">Uang awal</dt>
                            <dd className="mt-0.5 text-sm font-bold text-slate-800">{formatRupiah(active.uangAwal)}</dd>
                        </div>
                        <div>
                            <dt className="text-[11px] font-medium text-slate-500">Total tunai</dt>
                            <dd className="mt-0.5 text-sm font-bold text-primary-600">
                                {formatRupiah(active.totalTunai)}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[11px] font-medium text-slate-500">Uang seharusnya</dt>
                            <dd className="mt-0.5 text-sm font-bold text-slate-800">
                                {formatRupiah(active.uangSeharusnya)}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-[11px] font-medium text-slate-500">Status</dt>
                            <dd className="mt-0.5 text-sm font-bold text-primary-700">Berjalan</dd>
                        </div>
                    </dl>
                )}

                {!active && shift?.previousUangDiserahkan !== null && shift?.previousUangDiserahkan !== undefined && (
                    <p className="mt-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                        Uang awal shift berikutnya disarankan{' '}
                        <span className="font-semibold text-slate-700">
                            {formatRupiah(shift.previousUangDiserahkan)}
                        </span>{' '}
                        dari serah terima sebelumnya.
                    </p>
                )}

                {error && (
                    <p
                        role="alert"
                        className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                    >
                        {error}
                    </p>
                )}
            </section>

            {startOpen && (
                <ShiftModal
                    title="Mulai Shift"
                    description="Isi modal awal kas di drawer sebelum menerima tunai."
                    onClose={() => setStartOpen(false)}
                >
                    <div className="space-y-4">
                        <Input
                            label="Uang awal / modal"
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={uangAwal}
                            onChange={(event) => setUangAwal(event.target.value)}
                            hint="Default diambil dari uang yang diserahkan pada shift sebelumnya."
                        />

                        {error && (
                            <p
                                role="alert"
                                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                            >
                                {error}
                            </p>
                        )}

                        <div className="flex gap-2">
                            <Button type="button" variant="neutral" fullWidth onClick={() => setStartOpen(false)}>
                                Batal
                            </Button>
                            <Button
                                type="button"
                                variant="cashier"
                                fullWidth
                                loading={saving}
                                disabled={!Number.isInteger(parsedUangAwal) || parsedUangAwal < 0}
                                onClick={() => void submitStart()}
                            >
                                Mulai Shift
                            </Button>
                        </div>
                    </div>
                </ShiftModal>
            )}

            {closeOpen && active && (
                <ShiftModal
                    title="Serah Terima / Tutup Shift"
                    description="Hitung uang fisik di drawer lalu catat serah terima."
                    onClose={() => setCloseOpen(false)}
                >
                    <div className="space-y-4">
                        <dl className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                            <div className="flex justify-between gap-3">
                                <dt className="text-slate-500">Uang awal</dt>
                                <dd className="font-semibold text-slate-800">{formatRupiah(active.uangAwal)}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                                <dt className="text-slate-500">Total tunai sistem</dt>
                                <dd className="font-semibold text-slate-800">{formatRupiah(active.totalTunai)}</dd>
                            </div>
                            <div className="flex justify-between gap-3 border-t border-slate-200 pt-1.5">
                                <dt className="font-semibold text-slate-700">Uang seharusnya</dt>
                                <dd className="font-bold text-primary-700">{formatRupiah(active.uangSeharusnya)}</dd>
                            </div>
                        </dl>

                        <Input
                            label="Uang fisik yang diserahkan"
                            type="number"
                            min={0}
                            inputMode="numeric"
                            value={uangFisik}
                            onChange={(event) => setUangFisik(event.target.value)}
                        />

                        <div
                            className={cn(
                                'flex items-center justify-between rounded-lg border px-3 py-2 text-sm font-semibold',
                                selisih < 0
                                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                                    : 'border-slate-200 bg-slate-50 text-slate-700',
                            )}
                        >
                            <span>Selisih</span>
                            <span>{formatSelisih(selisih)}</span>
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="penerima-shift" className="block text-sm font-semibold text-ink">
                                Penerima serah terima
                            </label>
                            <select
                                id="penerima-shift"
                                value={penerimaId}
                                onChange={(event) => setPenerimaId(event.target.value)}
                                className="min-h-11 w-full rounded-button border border-line bg-surface px-3.5 py-2.5 text-base text-ink focus:border-primary-600 focus:ring-2 focus:ring-primary-600/20 focus:outline-none"
                            >
                                <option value="">Tanpa penerima</option>
                                {(shift?.penerima ?? []).map((recipient) => (
                                    <option key={recipient.id} value={recipient.id}>
                                        {recipient.nama} ({recipient.peran})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="catatan-shift" className="block text-sm font-semibold text-ink">
                                Catatan (opsional)
                            </label>
                            <textarea
                                id="catatan-shift"
                                rows={2}
                                maxLength={1000}
                                value={catatan}
                                onChange={(event) => setCatatan(event.target.value)}
                                placeholder="Contoh: serah terima ke supervisor."
                                className="w-full rounded-button border border-line bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted/60 focus:border-primary-600 focus:ring-2 focus:ring-primary-600/20 focus:outline-none"
                            />
                        </div>

                        {error && (
                            <p
                                role="alert"
                                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
                            >
                                {error}
                            </p>
                        )}

                        <div className="flex gap-2">
                            <Button type="button" variant="neutral" fullWidth onClick={() => setCloseOpen(false)}>
                                Batal
                            </Button>
                            <Button
                                type="button"
                                variant="cashier"
                                fullWidth
                                loading={saving}
                                disabled={!Number.isInteger(parsedUangFisik) || parsedUangFisik < 0}
                                onClick={() => void submitClose()}
                            >
                                Simpan & Tutup Shift
                            </Button>
                        </div>
                    </div>
                </ShiftModal>
            )}
        </>
    );
}
