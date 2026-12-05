import { Link } from '@inertiajs/react';
import { Check, Pencil, Plus, Power, PowerOff, QrCode } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { PageHeader } from '../../components/PageHeader';
import { QrImage } from '../../components/QrImage';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { cn } from '../../components/ui/cn';
import { ApiError, apiErrorMessage, apiRequest } from '../../lib/api';

interface TableItem {
    id: number;
    nama: string;
    token: string;
    aktif: boolean;
    qrSvg: string;
}

interface Props {
    tables: TableItem[];
}

function qrHref(table: TableItem) {
    return `/admin/meja/${table.id}/qr`;
}

export default function Index({ tables: initialTables }: Props) {
    const [tables, setTables] = useState(initialTables);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [nama, setNama] = useState('');
    const [namaError, setNamaError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [requestError, setRequestError] = useState<string | null>(null);
    const [pendingToggle, setPendingToggle] = useState<TableItem | null>(null);
    const [saving, setSaving] = useState(false);
    const [togglingId, setTogglingId] = useState<number | null>(null);

    const activeCount = tables.filter((table) => table.aktif).length;

    useEffect(() => {
        if (!pendingToggle) {
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setPendingToggle(null);
            }
        };

        document.addEventListener('keydown', handleKeyDown);

        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [pendingToggle]);

    function resetForm() {
        setEditingId(null);
        setNama('');
        setNamaError(null);
        setRequestError(null);
    }

    function startEdit(table: TableItem) {
        setEditingId(table.id);
        setNama(table.nama);
        setNamaError(null);
        setRequestError(null);
    }

    function validateNama(value: string, currentId: number | null) {
        const trimmed = value.trim();

        if (!trimmed) {
            return 'Nama meja wajib diisi.';
        }

        const duplicate = tables.some(
            (table) => table.id !== currentId && table.nama.toLowerCase() === trimmed.toLowerCase(),
        );

        return duplicate ? 'Nama meja sudah dipakai. Pilih nama lain.' : null;
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const error = validateNama(nama, editingId);

        if (error) {
            setNamaError(error);
            return;
        }

        const name = nama.trim();

        setSaving(true);
        setRequestError(null);

        try {
            if (editingId === null) {
                const created = await apiRequest<TableItem>('/api/admin/meja', {
                    method: 'POST',
                    body: JSON.stringify({ nama: name }),
                });

                setTables((current) => [...current, created]);
                setNotice(`${created.nama} ditambahkan dan siap dipakai.`);
            } else {
                const updated = await apiRequest<TableItem>(`/api/admin/meja/${editingId}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ nama: name }),
                });

                setTables((current) => current.map((table) => (table.id === updated.id ? updated : table)));
                setNotice(`Nama meja diubah menjadi ${updated.nama}.`);
            }

            resetForm();
        } catch (requestFailure) {
            if (requestFailure instanceof ApiError) {
                setNamaError(requestFailure.fieldError('nama') ?? null);
            }

            setRequestError(apiErrorMessage(requestFailure));
        } finally {
            setSaving(false);
        }
    }

    async function updateActive(table: TableItem, aktif: boolean) {
        setTogglingId(table.id);
        setRequestError(null);

        try {
            const updated = await apiRequest<TableItem>(`/api/admin/meja/${table.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ aktif }),
            });

            setTables((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
            setNotice(
                updated.aktif
                    ? `${updated.nama} diaktifkan kembali.`
                    : `${updated.nama} dinonaktifkan. QR meja tidak bisa dipakai memesan.`,
            );
        } catch (requestFailure) {
            setNotice(null);
            setRequestError(apiErrorMessage(requestFailure));
        } finally {
            setTogglingId(null);
        }
    }

    function requestToggle(table: TableItem) {
        if (!table.aktif) {
            void updateActive(table, true);
            return;
        }

        setPendingToggle(table);
    }

    function confirmDeactivate() {
        if (!pendingToggle) {
            return;
        }

        const target = pendingToggle;

        setPendingToggle(null);
        void updateActive(target, false);
    }

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow="Admin"
                title="Kelola Meja"
                description="Tambah meja, atur status aktif, dan cetak QR untuk dipasang di meja."
            >
                <p className="pt-2 text-sm text-muted">
                    {tables.length} meja, {activeCount} aktif.
                </p>
            </PageHeader>

            {notice && (
                <p
                    role="status"
                    aria-live="polite"
                    className="rounded-button border border-success/30 bg-success/10 px-4 py-3 text-sm font-medium text-success-strong"
                >
                    {notice}
                </p>
            )}

            {requestError && (
                <p
                    role="alert"
                    className="rounded-button border border-error/30 bg-error/10 px-4 py-3 text-sm font-medium text-error-strong"
                >
                    {requestError}
                </p>
            )}

            <Card>
                <CardHeader>
                    <CardTitle>{editingId === null ? 'Tambah meja' : 'Ubah nama meja'}</CardTitle>
                    <CardDescription>
                        {editingId === null
                            ? 'Nama meja tampil di halaman pelanggan dan tiket dapur.'
                            : 'Simpan nama baru. Token QR meja tetap sama.'}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end" noValidate>
                        <div className="flex-1">
                            <Input
                                label="Nama meja"
                                value={nama}
                                onChange={(event) => {
                                    setNama(event.target.value);

                                    if (namaError) {
                                        setNamaError(null);
                                    }
                                }}
                                error={namaError ?? undefined}
                                placeholder="Contoh: Meja 13"
                                autoComplete="off"
                            />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button type="submit" loading={saving}>
                                {editingId === null ? (
                                    <Plus className="size-4" aria-hidden />
                                ) : (
                                    <Check className="size-4" aria-hidden />
                                )}
                                {editingId === null ? 'Tambah meja' : 'Simpan nama'}
                            </Button>
                            {editingId !== null && (
                                <Button variant="secondary" onClick={resetForm} disabled={saving}>
                                    Batal
                                </Button>
                            )}
                        </div>
                    </form>
                </CardContent>
            </Card>

            <section aria-labelledby="daftar-meja-title" className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h2 id="daftar-meja-title" className="text-lg font-bold text-ink">
                            Daftar meja
                        </h2>
                        <p className="text-sm text-muted">Setiap meja punya QR dan token sendiri.</p>
                    </div>
                </div>

                {tables.length === 0 ? (
                    <Card>
                        <CardContent className="py-12 text-center">
                            <p className="font-semibold text-ink">Belum ada meja.</p>
                            <p className="mt-1 text-sm text-muted">
                                Tambahkan meja lewat formulir di atas supaya QR bisa dicetak.
                            </p>
                        </CardContent>
                    </Card>
                ) : (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {tables.map((table) => (
                            <Card key={table.id} className={cn('flex flex-col', !table.aktif && 'border-dashed')}>
                                <CardContent className="flex flex-1 gap-4 p-4">
                                    <Link
                                        href={qrHref(table)}
                                        aria-label={`Lihat QR ${table.nama}`}
                                        className="shrink-0 self-start rounded-button focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
                                    >
                                        <QrImage
                                            svg={table.qrSvg}
                                            label={`QR ${table.nama}`}
                                            className="size-24 rounded-button border border-line bg-white p-1"
                                        />
                                    </Link>

                                    <div className="min-w-0 flex-1 space-y-2">
                                        <div>
                                            <h3 className="truncate text-lg font-bold text-ink">{table.nama}</h3>
                                            <p className="truncate font-mono text-xs text-muted">/m/{table.token}</p>
                                        </div>

                                        <span
                                            className={cn(
                                                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold',
                                                table.aktif
                                                    ? 'border-success/30 bg-success/10 text-success-strong'
                                                    : 'border-line bg-surface text-muted',
                                            )}
                                        >
                                            <span
                                                className={cn(
                                                    'size-1.5 rounded-full',
                                                    table.aktif ? 'bg-success' : 'bg-muted',
                                                )}
                                                aria-hidden
                                            />
                                            {table.aktif ? 'Aktif' : 'Nonaktif'}
                                        </span>

                                        <p className="text-xs text-muted">
                                            {table.aktif
                                                ? 'QR bisa dipakai pelanggan untuk memesan.'
                                                : 'QR tidak bisa dipakai sampai meja diaktifkan.'}
                                        </p>
                                    </div>
                                </CardContent>

                                <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
                                    <Link
                                        href={qrHref(table)}
                                        className="inline-flex min-h-11 items-center gap-2 rounded-button border border-primary-200 bg-surface px-3 text-sm font-semibold text-primary-700 transition-colors hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2"
                                    >
                                        <QrCode className="size-4" aria-hidden />
                                        Lihat QR
                                    </Link>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => startEdit(table)}
                                        aria-label={`Ubah nama ${table.nama}`}
                                    >
                                        <Pencil className="size-4" aria-hidden />
                                        Ubah
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => requestToggle(table)}
                                        disabled={togglingId === table.id}
                                        aria-label={
                                            table.aktif ? `Nonaktifkan ${table.nama}` : `Aktifkan ${table.nama}`
                                        }
                                    >
                                        {table.aktif ? (
                                            <PowerOff className="size-4" aria-hidden />
                                        ) : (
                                            <Power className="size-4" aria-hidden />
                                        )}
                                        {table.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                                    </Button>
                                </div>
                            </Card>
                        ))}
                    </div>
                )}
            </section>

            {pendingToggle && (
                <div
                    role="presentation"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            setPendingToggle(null);
                        }
                    }}
                    className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="nonaktifkan-meja-title"
                        aria-describedby="nonaktifkan-meja-description"
                        className="w-full max-w-md rounded-card border border-line bg-surface p-5 shadow-card"
                    >
                        <h2 id="nonaktifkan-meja-title" className="text-lg font-bold text-ink">
                            Nonaktifkan {pendingToggle.nama}?
                        </h2>
                        <p id="nonaktifkan-meja-description" className="mt-2 text-sm text-muted">
                            Pelanggan tidak bisa memesan dari QR meja ini sampai meja diaktifkan lagi.
                        </p>
                        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <Button variant="secondary" onClick={() => setPendingToggle(null)} autoFocus>
                                Batal
                            </Button>
                            <Button variant="danger" onClick={confirmDeactivate}>
                                <PowerOff className="size-4" aria-hidden />
                                Nonaktifkan meja
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
