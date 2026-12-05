import { ImageOff, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { ModifierManager } from '../../components/admin/ModifierManager';
import type { AdminModifierGroup } from '../../components/admin/ModifierManager';
import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { cn } from '../../components/ui/cn';
import { ApiError, apiErrorMessage, apiRequest } from '../../lib/api';
import { formatRupiah } from '../../lib/format';

interface MenuItem {
    id: number;
    nama: string;
    deskripsi: string | null;
    kategori: string;
    harga: number;
    foto: string | null;
    fotoUrl: string | null;
    gambarUrl: string | null;
    tersedia: boolean;
}

interface Props {
    menu: MenuItem[];
    modifierGroups: AdminModifierGroup[];
}

interface FormValues {
    nama: string;
    kategori: string;
    harga: string;
    deskripsi: string;
    tersedia: boolean;
}

type FormErrors = Partial<Record<'nama' | 'kategori' | 'harga', string>>;

const kategoriOptions = ['Makanan', 'Camilan', 'Minuman'];

const emptyForm: FormValues = {
    nama: '',
    kategori: kategoriOptions[0] ?? 'Makanan',
    harga: '',
    deskripsi: '',
    tersedia: true,
};

function validate(values: FormValues): FormErrors {
    const errors: FormErrors = {};
    const harga = Number(values.harga);

    if (!values.nama.trim()) {
        errors.nama = 'Nama menu wajib diisi.';
    }

    if (!values.kategori) {
        errors.kategori = 'Pilih kategori menu.';
    }

    if (!values.harga.trim() || !Number.isInteger(harga) || harga <= 0) {
        errors.harga = 'Harga harus bilangan bulat lebih dari 0.';
    }

    return errors;
}

interface ToggleTersediaProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
    showLabel?: boolean;
    disabled?: boolean;
}

function ToggleTersedia({ checked, onChange, label, showLabel = true, disabled = false }: ToggleTersediaProps) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className="inline-flex min-h-11 items-center gap-2 rounded-button pr-1 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
            <span
                aria-hidden
                className={cn(
                    'relative h-6 w-11 shrink-0 rounded-full transition-colors',
                    checked ? 'bg-success' : 'bg-line',
                )}
            >
                <span
                    className={cn(
                        'absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-card transition-transform',
                        checked && 'translate-x-5',
                    )}
                />
            </span>
            {showLabel && (
                <span className={checked ? 'text-success-strong' : 'text-error-strong'}>
                    {checked ? 'Tersedia' : 'Habis'}
                </span>
            )}
        </button>
    );
}

export default function Index({ menu, modifierGroups: initialModifierGroups }: Props) {
    const [items, setItems] = useState(menu);
    const [modifierGroups, setModifierGroups] = useState(initialModifierGroups);
    const [formOpen, setFormOpen] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [values, setValues] = useState<FormValues>(emptyForm);
    const [errors, setErrors] = useState<FormErrors>({});
    const [notice, setNotice] = useState<string | null>(null);
    const [requestError, setRequestError] = useState<string | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [togglingId, setTogglingId] = useState<number | null>(null);
    const [photoFile, setPhotoFile] = useState<File | null>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [existingPhotoUrl, setExistingPhotoUrl] = useState<string | null>(null);

    const availableCount = items.filter((item) => item.tersedia).length;
    const previewUrl = photoPreview ?? existingPhotoUrl;
    const editingGroups = editingId === null ? [] : modifierGroups.filter((group) => group.menuId === editingId);

    useEffect(() => {
        if (!photoFile) {
            setPhotoPreview(null);
            return;
        }

        const url = URL.createObjectURL(photoFile);
        setPhotoPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [photoFile]);

    useEffect(() => {
        if (!deleteTarget) {
            return;
        }

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setDeleteTarget(null);
            }
        };

        document.addEventListener('keydown', handleKeyDown);

        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [deleteTarget]);

    function revealForm() {
        window.requestAnimationFrame(() => document.getElementById('form-menu')?.scrollIntoView({ block: 'start' }));
    }

    function closeForm() {
        setFormOpen(false);
        setEditingId(null);
        setValues(emptyForm);
        setErrors({});
        setRequestError(null);
        setPhotoFile(null);
        setExistingPhotoUrl(null);
    }

    function openCreate() {
        setEditingId(null);
        setValues(emptyForm);
        setErrors({});
        setRequestError(null);
        setPhotoFile(null);
        setExistingPhotoUrl(null);
        setFormOpen(true);
        revealForm();
    }

    function openEdit(item: MenuItem) {
        setEditingId(item.id);
        setValues({
            nama: item.nama,
            kategori: item.kategori,
            harga: String(item.harga),
            deskripsi: item.deskripsi ?? '',
            tersedia: item.tersedia,
        });
        setErrors({});
        setRequestError(null);
        setPhotoFile(null);
        setExistingPhotoUrl(item.fotoUrl ?? item.gambarUrl);
        setFormOpen(true);
        revealForm();
    }

    async function toggleAvailability(item: MenuItem) {
        const nextTersedia = !item.tersedia;

        setTogglingId(item.id);
        setRequestError(null);

        try {
            const updated = await apiRequest<MenuItem>(`/api/admin/menu/${item.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ tersedia: nextTersedia }),
            });

            setItems((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));

            if (editingId === updated.id) {
                setValues((current) => ({ ...current, tersedia: updated.tersedia }));
            }

            setNotice(`${updated.nama} ditandai ${updated.tersedia ? 'tersedia' : 'habis'}.`);
        } catch (error) {
            setNotice(null);
            setRequestError(apiErrorMessage(error));
        } finally {
            setTogglingId(null);
        }
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const nextErrors = validate(values);
        setErrors(nextErrors);
        setRequestError(null);

        if (Object.keys(nextErrors).length > 0) {
            return;
        }

        const nama = values.nama.trim();
        const harga = Number(values.harga);
        const deskripsi = values.deskripsi.trim();
        const payload = {
            nama,
            kategori: values.kategori,
            harga,
            deskripsi: deskripsi || null,
            tersedia: values.tersedia,
        };

        setSaving(true);

        try {
            let saved: MenuItem;

            if (editingId === null) {
                saved = await apiRequest<MenuItem>('/api/admin/menu', {
                    method: 'POST',
                    body: JSON.stringify(payload),
                });
                setNotice(`${saved.nama} ditambahkan ke daftar menu.`);
            } else {
                saved = await apiRequest<MenuItem>(`/api/admin/menu/${editingId}`, {
                    method: 'PATCH',
                    body: JSON.stringify(payload),
                });
                setNotice(`Perubahan ${saved.nama} disimpan.`);
            }

            setItems((current) => {
                const exists = current.some((item) => item.id === saved.id);

                return exists ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved];
            });

            if (photoFile) {
                const form = new FormData();
                form.append('foto', photoFile);
                saved = await apiRequest<MenuItem>(`/api/admin/menu/${saved.id}/foto`, {
                    method: 'POST',
                    body: form,
                });
                setItems((current) => current.map((item) => (item.id === saved.id ? saved : item)));
                setNotice(`Foto ${saved.nama} disimpan.`);
            }

            closeForm();
        } catch (error) {
            if (error instanceof ApiError) {
                setErrors({
                    nama: error.fieldError('nama'),
                    kategori: error.fieldError('kategori'),
                    harga: error.fieldError('harga'),
                });
            }

            setRequestError(apiErrorMessage(error));
        } finally {
            setSaving(false);
        }
    }

    async function confirmDelete() {
        if (!deleteTarget) {
            return;
        }

        const target = deleteTarget;

        setDeleting(true);
        setRequestError(null);

        try {
            await apiRequest<void>(`/api/admin/menu/${target.id}`, { method: 'DELETE' });

            setItems((current) => current.filter((item) => item.id !== target.id));
            setModifierGroups((current) => current.filter((group) => group.menuId !== target.id));

            if (editingId === target.id) {
                closeForm();
            }

            setNotice(`${target.nama} dihapus dari daftar menu.`);
            setDeleteTarget(null);
        } catch (error) {
            setDeleteTarget(null);
            setNotice(null);
            setRequestError(apiErrorMessage(error));
        } finally {
            setDeleting(false);
        }
    }

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow="Admin"
                title="Kelola Menu"
                description="Atur nama, harga, kategori, dan ketersediaan menu restoran."
            >
                <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Button onClick={openCreate}>
                        <Plus className="size-4" aria-hidden />
                        Tambah menu
                    </Button>
                    <p className="text-sm text-muted">
                        {items.length} menu, {availableCount} tersedia.
                    </p>
                </div>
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

            <div
                className={cn(
                    'grid gap-6',
                    formOpen && 'lg:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] lg:items-start',
                )}
            >
                <Card className={cn('overflow-hidden', formOpen && 'order-2 lg:order-1')}>
                    <CardHeader className="flex flex-row items-start justify-between gap-4">
                        <div>
                            <CardTitle>Daftar menu</CardTitle>
                            <CardDescription>Menu yang tampil di halaman pelanggan.</CardDescription>
                        </div>
                        <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700">
                            {items.length} menu
                        </span>
                    </CardHeader>

                    <CardContent className="p-0 pt-4">
                        {items.length === 0 ? (
                            <div className="px-5 py-12 text-center">
                                <p className="font-semibold text-ink">Belum ada menu.</p>
                                <p className="mt-1 text-sm text-muted">
                                    Tambahkan menu pertama supaya pelanggan bisa memesan.
                                </p>
                                <Button className="mt-4" onClick={openCreate}>
                                    <Plus className="size-4" aria-hidden />
                                    Tambah menu
                                </Button>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
                                    <thead>
                                        <tr className="border-y border-line bg-canvas text-xs uppercase tracking-wide text-muted">
                                            <th scope="col" className="px-5 py-3 font-semibold">
                                                Menu
                                            </th>
                                            <th scope="col" className="px-3 py-3 font-semibold">
                                                Kategori
                                            </th>
                                            <th scope="col" className="px-3 py-3 text-right font-semibold">
                                                Harga
                                            </th>
                                            <th scope="col" className="px-3 py-3 font-semibold">
                                                Ketersediaan
                                            </th>
                                            <th scope="col" className="px-5 py-3 text-right font-semibold">
                                                Aksi
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-line">
                                        {items.map((item) => (
                                            <tr key={item.id}>
                                                <td className="px-5 py-3">
                                                    <div className="flex items-center gap-3">
                                                        {(item.fotoUrl ?? item.gambarUrl) ? (
                                                            <img
                                                                src={item.fotoUrl ?? item.gambarUrl ?? ''}
                                                                alt={item.nama}
                                                                loading="lazy"
                                                                className="size-11 shrink-0 rounded-button object-cover"
                                                            />
                                                        ) : (
                                                            <span
                                                                title="Foto belum tersedia"
                                                                className="grid size-11 shrink-0 place-items-center rounded-button bg-canvas text-muted"
                                                            >
                                                                <ImageOff className="size-5" aria-hidden />
                                                                <span className="sr-only">Foto belum tersedia</span>
                                                            </span>
                                                        )}
                                                        <div className="min-w-0">
                                                            <p className="font-semibold text-ink">{item.nama}</p>
                                                            <p className="max-w-xs truncate text-xs text-muted">
                                                                {item.deskripsi || 'Tanpa deskripsi'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3">
                                                    <span className="inline-flex rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700">
                                                        {item.kategori}
                                                    </span>
                                                </td>
                                                <td className="px-3 py-3 text-right font-semibold whitespace-nowrap text-ink tabular-nums">
                                                    {formatRupiah(item.harga)}
                                                </td>
                                                <td className="px-3 py-3">
                                                    <ToggleTersedia
                                                        checked={item.tersedia}
                                                        onChange={() => void toggleAvailability(item)}
                                                        label={`Ubah ketersediaan ${item.nama}`}
                                                        disabled={togglingId === item.id}
                                                    />
                                                </td>
                                                <td className="px-5 py-3">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <Button
                                                            variant="secondary"
                                                            size="sm"
                                                            onClick={() => openEdit(item)}
                                                            aria-label={`Ubah ${item.nama}`}
                                                        >
                                                            <Pencil className="size-4" aria-hidden />
                                                            <span className="hidden sm:inline">Ubah</span>
                                                        </Button>
                                                        <Button
                                                            variant="danger"
                                                            size="sm"
                                                            onClick={() => setDeleteTarget(item)}
                                                            aria-label={`Hapus ${item.nama}`}
                                                        >
                                                            <Trash2 className="size-4" aria-hidden />
                                                            <span className="hidden sm:inline">Hapus</span>
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {formOpen && (
                    <Card id="form-menu" className="order-1 scroll-mt-6 lg:order-2 lg:sticky lg:top-6">
                        <CardHeader>
                            <CardTitle>{editingId === null ? 'Tambah menu' : 'Ubah menu'}</CardTitle>
                            <CardDescription>
                                {editingId === null
                                    ? 'Isi data menu baru. Deskripsi dan foto opsional.'
                                    : 'Perbarui data menu yang dipilih.'}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                                <Input
                                    label="Nama menu"
                                    value={values.nama}
                                    onChange={(event) =>
                                        setValues((current) => ({ ...current, nama: event.target.value }))
                                    }
                                    error={errors.nama}
                                    placeholder="Contoh: Nasi Goreng Kampung"
                                    autoComplete="off"
                                />

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <label htmlFor="kategori-menu" className="block text-sm font-semibold text-ink">
                                            Kategori
                                        </label>
                                        <select
                                            id="kategori-menu"
                                            value={values.kategori}
                                            onChange={(event) =>
                                                setValues((current) => ({ ...current, kategori: event.target.value }))
                                            }
                                            aria-invalid={errors.kategori ? true : undefined}
                                            aria-describedby={errors.kategori ? 'kategori-menu-error' : undefined}
                                            className={cn(
                                                'min-h-11 w-full rounded-button border bg-surface px-3.5 py-2.5 text-base text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted',
                                                errors.kategori
                                                    ? 'border-error focus-visible:border-error focus-visible:ring-error/20'
                                                    : 'border-line hover:border-primary-300 focus-visible:border-primary-600 focus-visible:ring-primary-600/20',
                                            )}
                                        >
                                            {kategoriOptions.map((kategori) => (
                                                <option key={kategori} value={kategori}>
                                                    {kategori}
                                                </option>
                                            ))}
                                        </select>
                                        {errors.kategori && (
                                            <p id="kategori-menu-error" className="text-sm text-error">
                                                {errors.kategori}
                                            </p>
                                        )}
                                    </div>

                                    <Input
                                        label="Harga (Rp)"
                                        type="number"
                                        min={1}
                                        step={1}
                                        inputMode="numeric"
                                        value={values.harga}
                                        onChange={(event) =>
                                            setValues((current) => ({ ...current, harga: event.target.value }))
                                        }
                                        error={errors.harga}
                                        hint="Bilangan bulat, contoh 28000."
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="deskripsi-menu" className="block text-sm font-semibold text-ink">
                                        Deskripsi
                                    </label>
                                    <textarea
                                        id="deskripsi-menu"
                                        rows={3}
                                        value={values.deskripsi}
                                        onChange={(event) =>
                                            setValues((current) => ({ ...current, deskripsi: event.target.value }))
                                        }
                                        aria-describedby="deskripsi-menu-hint"
                                        className="w-full rounded-button border border-line bg-surface px-3.5 py-2.5 text-base text-ink transition-colors placeholder:text-muted/60 hover:border-primary-300 focus-visible:border-primary-600 focus-visible:ring-2 focus-visible:ring-primary-600/20 focus-visible:outline-none"
                                        placeholder="Bahan utama atau catatan singkat menu."
                                    />
                                    <p id="deskripsi-menu-hint" className="text-sm text-muted">
                                        Opsional.
                                    </p>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="foto-menu" className="block text-sm font-semibold text-ink">
                                        Foto menu
                                    </label>
                                    <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-button border border-line bg-surface px-3.5 py-2.5 text-sm font-semibold text-primary-700 transition-colors hover:border-primary-300 hover:bg-primary-50 focus-within:ring-2 focus-within:ring-primary-600/20">
                                        <Upload className="size-4" aria-hidden />
                                        Pilih gambar
                                        <input
                                            id="foto-menu"
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp,image/gif,image/bmp"
                                            onChange={(event) => setPhotoFile(event.target.files?.[0] ?? null)}
                                            className="sr-only"
                                        />
                                    </label>
                                    <p className="text-sm text-muted">JPG, PNG, WebP, GIF, atau BMP. Maksimal 4 MB.</p>
                                </div>

                                <div className="overflow-hidden rounded-button border border-line bg-canvas">
                                    {previewUrl ? (
                                        <img
                                            src={previewUrl}
                                            alt={`Pratinjau ${values.nama || 'menu'}`}
                                            loading="lazy"
                                            className="h-32 w-full object-cover"
                                        />
                                    ) : (
                                        <div className="flex items-center gap-3 px-3.5 py-3 text-sm text-muted">
                                            <ImageOff className="size-5 shrink-0" aria-hidden />
                                            Foto belum tersedia
                                        </div>
                                    )}
                                </div>

                                <div className="flex items-center justify-between gap-4 rounded-button border border-line bg-canvas px-3.5 py-2.5">
                                    <div>
                                        <p className="text-sm font-semibold text-ink">Tersedia dijual</p>
                                        <p className="text-sm text-muted">Matikan bila menu sedang habis.</p>
                                    </div>
                                    <ToggleTersedia
                                        checked={values.tersedia}
                                        onChange={(checked) =>
                                            setValues((current) => ({ ...current, tersedia: checked }))
                                        }
                                        label="Ubah ketersediaan menu"
                                    />
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    <Button type="submit" loading={saving}>
                                        {editingId === null ? 'Tambah menu' : 'Simpan perubahan'}
                                    </Button>
                                    <Button variant="secondary" onClick={closeForm} disabled={saving}>
                                        Batal
                                    </Button>
                                </div>
                            </form>

                            {editingId !== null && (
                                <ModifierManager
                                    menuId={editingId}
                                    groups={editingGroups}
                                    onChange={(next) =>
                                        setModifierGroups((current) => [
                                            ...current.filter((group) => group.menuId !== editingId),
                                            ...next,
                                        ])
                                    }
                                />
                            )}
                        </CardContent>
                    </Card>
                )}
            </div>

            {deleteTarget && (
                <div
                    role="presentation"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) {
                            setDeleteTarget(null);
                        }
                    }}
                    className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="hapus-menu-title"
                        aria-describedby="hapus-menu-description"
                        className="w-full max-w-md rounded-card border border-line bg-surface p-5 shadow-card"
                    >
                        <h2 id="hapus-menu-title" className="text-lg font-bold text-ink">
                            Hapus {deleteTarget.nama}?
                        </h2>
                        <p id="hapus-menu-description" className="mt-2 text-sm text-muted">
                            Menu akan dihapus dari daftar. Untuk menu yang pernah dipesan, matikan saklar Tersedia
                            supaya riwayat pesanan tetap utuh.
                        </p>
                        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                            <Button
                                variant="secondary"
                                onClick={() => setDeleteTarget(null)}
                                disabled={deleting}
                                autoFocus
                            >
                                Batal
                            </Button>
                            <Button variant="danger" onClick={() => void confirmDelete()} loading={deleting}>
                                <Trash2 className="size-4" aria-hidden />
                                Hapus menu
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
