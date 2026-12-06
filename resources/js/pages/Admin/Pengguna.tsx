import { KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserCheck, UserX, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { cn } from '../../components/ui/cn';
import { ApiError, apiErrorMessage, apiRequest } from '../../lib/api';

type Role = 'admin' | 'kasir' | 'pramusaji';

interface UserItem {
    id: number;
    nama: string;
    email: string;
    peran: Role;
    aktif: boolean;
    dibuatPada: number;
}

interface Props {
    users: UserItem[];
    currentUserId: number;
}

interface FormValues {
    nama: string;
    email: string;
    peran: Role;
    aktif: boolean;
    password: string;
    passwordConfirmation: string;
}

type FormErrors = Partial<Record<'nama' | 'email' | 'peran' | 'password' | 'passwordConfirmation', string>>;

const roleLabels: Record<Role, string> = {
    admin: 'Admin',
    kasir: 'Kasir',
    pramusaji: 'Pramusaji',
};

const emptyForm: FormValues = {
    nama: '',
    email: '',
    peran: 'kasir',
    aktif: true,
    password: '',
    passwordConfirmation: '',
};

function validateForm(values: FormValues, creating: boolean): FormErrors {
    const errors: FormErrors = {};

    if (!values.nama.trim()) {
        errors.nama = 'Nama pengguna wajib diisi.';
    }

    if (!values.email.trim()) {
        errors.email = 'Email wajib diisi.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
        errors.email = 'Format email belum benar.';
    }

    if (!values.peran) {
        errors.peran = 'Pilih peran pengguna.';
    }

    if (creating) {
        if (values.password.length < 8) {
            errors.password = 'Kata sandi minimal 8 karakter.';
        }

        if (values.password !== values.passwordConfirmation) {
            errors.passwordConfirmation = 'Konfirmasi kata sandi belum sama.';
        }
    }

    return errors;
}

interface DialogProps {
    title: string;
    description?: string;
    children: ReactNode;
    onClose: () => void;
}

function Dialog({ title, description, children, onClose }: DialogProps) {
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
                aria-labelledby="pengguna-dialog-title"
                className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-gray-200 bg-white p-5 shadow-2xl sm:rounded-2xl"
            >
                <div className="mb-4 flex items-start justify-between gap-3">
                    <div>
                        <h2 id="pengguna-dialog-title" className="text-lg font-bold text-ink">
                            {title}
                        </h2>
                        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup dialog"
                        className="grid size-10 shrink-0 place-items-center rounded-button text-muted hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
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

function RoleBadge({ role }: { role: Role }) {
    const styles: Record<Role, string> = {
        admin: 'bg-primary-50 text-primary-700',
        kasir: 'bg-emerald-50 text-emerald-700',
        pramusaji: 'bg-amber-50 text-amber-700',
    };

    return (
        <span className={cn('inline-flex rounded-full px-2.5 py-1 text-xs font-semibold', styles[role])}>
            {roleLabels[role]}
        </span>
    );
}

function ToggleAktif({
    checked,
    disabled,
    onChange,
    label,
}: {
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
    label: string;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className="inline-flex min-h-10 items-center gap-2 rounded-button text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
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
            <span className={checked ? 'text-success-strong' : 'text-error-strong'}>
                {checked ? 'Aktif' : 'Nonaktif'}
            </span>
        </button>
    );
}

export default function Index({ users: initialUsers, currentUserId }: Props) {
    const [users, setUsers] = useState(initialUsers);
    const [formOpen, setFormOpen] = useState(false);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [values, setValues] = useState<FormValues>(emptyForm);
    const [errors, setErrors] = useState<FormErrors>({});
    const [notice, setNotice] = useState<string | null>(null);
    const [requestError, setRequestError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [togglingId, setTogglingId] = useState<number | null>(null);
    const [resetTarget, setResetTarget] = useState<UserItem | null>(null);
    const [resetValues, setResetValues] = useState({ password: '', confirmation: '' });
    const [resetErrors, setResetErrors] = useState<Partial<Record<'password' | 'confirmation', string>>>({});
    const [resetting, setResetting] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<UserItem | null>(null);
    const [deleting, setDeleting] = useState(false);

    const activeCount = users.filter((user) => user.aktif).length;
    const adminCount = users.filter((user) => user.peran === 'admin' && user.aktif).length;
    const editingSelf = editingId === currentUserId;

    function closeForm() {
        setFormOpen(false);
        setEditingId(null);
        setValues(emptyForm);
        setErrors({});
    }

    function openCreate() {
        setEditingId(null);
        setValues(emptyForm);
        setErrors({});
        setRequestError(null);
        setFormOpen(true);
    }

    function openEdit(user: UserItem) {
        setEditingId(user.id);
        setValues({
            nama: user.nama,
            email: user.email,
            peran: user.peran,
            aktif: user.aktif,
            password: '',
            passwordConfirmation: '',
        });
        setErrors({});
        setRequestError(null);
        setFormOpen(true);
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        const nextErrors = validateForm(values, editingId === null);
        setErrors(nextErrors);
        setRequestError(null);

        if (Object.keys(nextErrors).length > 0) {
            return;
        }

        setSaving(true);

        try {
            if (editingId === null) {
                const created = await apiRequest<UserItem>('/api/admin/pengguna', {
                    method: 'POST',
                    body: JSON.stringify({
                        nama: values.nama.trim(),
                        email: values.email.trim(),
                        peran: values.peran,
                        aktif: values.aktif,
                        password: values.password,
                    }),
                });

                setUsers((current) => [...current, created]);
                setNotice(`${created.nama} ditambahkan sebagai ${roleLabels[created.peran]}.`);
            } else {
                const updated = await apiRequest<UserItem>(`/api/admin/pengguna/${editingId}`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                        nama: values.nama.trim(),
                        email: values.email.trim(),
                        peran: values.peran,
                        aktif: values.aktif,
                    }),
                });

                setUsers((current) => current.map((user) => (user.id === updated.id ? updated : user)));
                setNotice(`Data ${updated.nama} disimpan.`);
            }

            closeForm();
        } catch (failure) {
            if (failure instanceof ApiError) {
                setErrors({
                    nama: failure.fieldError('nama'),
                    email: failure.fieldError('email'),
                    peran: failure.fieldError('peran'),
                    password: failure.fieldError('password'),
                    passwordConfirmation: failure.fieldError('password_confirmation'),
                });
            }

            setRequestError(apiErrorMessage(failure));
        } finally {
            setSaving(false);
        }
    }

    async function toggleActive(user: UserItem, aktif: boolean) {
        if (user.id === currentUserId && !aktif) {
            setRequestError('Tidak bisa menonaktifkan akun sendiri.');
            return;
        }

        setTogglingId(user.id);
        setRequestError(null);

        try {
            const updated = await apiRequest<UserItem>(`/api/admin/pengguna/${user.id}`, {
                method: 'PATCH',
                body: JSON.stringify({ aktif }),
            });

            setUsers((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
            setNotice(`${updated.nama} ${updated.aktif ? 'diaktifkan' : 'dinonaktifkan'}.`);
        } catch (failure) {
            setNotice(null);
            setRequestError(apiErrorMessage(failure));
        } finally {
            setTogglingId(null);
        }
    }

    function openReset(user: UserItem) {
        setResetTarget(user);
        setResetValues({ password: '', confirmation: '' });
        setResetErrors({});
        setRequestError(null);
    }

    async function submitReset(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!resetTarget) {
            return;
        }

        const nextErrors: Partial<Record<'password' | 'confirmation', string>> = {};

        if (resetValues.password.length < 8) {
            nextErrors.password = 'Kata sandi minimal 8 karakter.';
        }

        if (resetValues.password !== resetValues.confirmation) {
            nextErrors.confirmation = 'Konfirmasi kata sandi belum sama.';
        }

        setResetErrors(nextErrors);

        if (Object.keys(nextErrors).length > 0) {
            return;
        }

        setResetting(true);
        setRequestError(null);

        try {
            await apiRequest(`/api/admin/pengguna/${resetTarget.id}/password`, {
                method: 'POST',
                body: JSON.stringify({
                    password: resetValues.password,
                    password_confirmation: resetValues.confirmation,
                }),
            });

            setNotice(`Kata sandi ${resetTarget.nama} diperbarui.`);
            setResetTarget(null);
        } catch (failure) {
            if (failure instanceof ApiError) {
                setResetErrors({
                    password: failure.fieldError('password'),
                    confirmation: failure.fieldError('password_confirmation'),
                });
            }

            setRequestError(apiErrorMessage(failure));
        } finally {
            setResetting(false);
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
            await apiRequest<void>(`/api/admin/pengguna/${target.id}`, { method: 'DELETE' });

            setUsers((current) => current.filter((user) => user.id !== target.id));

            if (editingId === target.id) {
                closeForm();
            }

            setNotice(`${target.nama} dihapus.`);
            setDeleteTarget(null);
        } catch (failure) {
            setDeleteTarget(null);
            setNotice(null);
            setRequestError(apiErrorMessage(failure));
        } finally {
            setDeleting(false);
        }
    }

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow="Admin"
                title="Kelola Pengguna"
                description="Tambah akun staf, atur peran dan status, serta reset kata sandi."
            >
                <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Button onClick={openCreate}>
                        <Plus className="size-4" aria-hidden />
                        Tambah pengguna
                    </Button>
                    <p className="text-sm text-muted">
                        {users.length} pengguna, {activeCount} aktif, {adminCount} admin aktif.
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
                            <CardTitle>Daftar pengguna</CardTitle>
                            <CardDescription>Akun staf yang bisa masuk ke area kerja.</CardDescription>
                        </div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700">
                            <Users className="size-3.5" aria-hidden />
                            {users.length}
                        </span>
                    </CardHeader>

                    <CardContent className="p-0 pt-4">
                        {users.length === 0 ? (
                            <div className="px-5 py-12 text-center">
                                <p className="font-semibold text-ink">Belum ada pengguna.</p>
                                <Button className="mt-4" onClick={openCreate}>
                                    <Plus className="size-4" aria-hidden />
                                    Tambah pengguna
                                </Button>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
                                    <thead>
                                        <tr className="border-y border-line bg-canvas text-xs tracking-wide text-muted uppercase">
                                            <th scope="col" className="px-5 py-3 font-semibold">
                                                Pengguna
                                            </th>
                                            <th scope="col" className="px-3 py-3 font-semibold">
                                                Peran
                                            </th>
                                            <th scope="col" className="px-3 py-3 font-semibold">
                                                Status
                                            </th>
                                            <th scope="col" className="px-5 py-3 text-right font-semibold">
                                                Aksi
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-line">
                                        {users.map((user) => {
                                            const isSelf = user.id === currentUserId;
                                            const lastAdmin = user.peran === 'admin' && user.aktif && adminCount <= 1;

                                            return (
                                                <tr key={user.id}>
                                                    <td className="px-5 py-3">
                                                        <div className="flex items-center gap-3">
                                                            <span className="grid size-9 shrink-0 place-items-center rounded-button bg-primary-50 text-primary-700">
                                                                {user.peran === 'admin' ? (
                                                                    <ShieldCheck className="size-4" aria-hidden />
                                                                ) : (
                                                                    <Users className="size-4" aria-hidden />
                                                                )}
                                                            </span>
                                                            <div className="min-w-0">
                                                                <div className="flex items-center gap-2">
                                                                    <p className="truncate font-semibold text-ink">
                                                                        {user.nama}
                                                                    </p>
                                                                    {isSelf && (
                                                                        <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                                                            Anda
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <p className="truncate text-xs text-muted">
                                                                    {user.email}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <RoleBadge role={user.peran} />
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <ToggleAktif
                                                            checked={user.aktif}
                                                            disabled={togglingId === user.id || (isSelf && user.aktif)}
                                                            onChange={(aktif) => void toggleActive(user, aktif)}
                                                            label={`Ubah status ${user.nama}`}
                                                        />
                                                    </td>
                                                    <td className="px-5 py-3">
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            <Button
                                                                variant="secondary"
                                                                size="sm"
                                                                onClick={() => openEdit(user)}
                                                                aria-label={`Ubah ${user.nama}`}
                                                            >
                                                                <Pencil className="size-4" aria-hidden />
                                                                <span className="hidden sm:inline">Ubah</span>
                                                            </Button>
                                                            <Button
                                                                variant="neutral"
                                                                size="sm"
                                                                onClick={() => openReset(user)}
                                                                aria-label={`Reset kata sandi ${user.nama}`}
                                                            >
                                                                <KeyRound className="size-4" aria-hidden />
                                                                <span className="hidden sm:inline">Reset</span>
                                                            </Button>
                                                            <Button
                                                                variant="danger"
                                                                size="sm"
                                                                disabled={isSelf || lastAdmin}
                                                                title={
                                                                    isSelf
                                                                        ? 'Tidak bisa menghapus akun sendiri.'
                                                                        : lastAdmin
                                                                          ? 'Minimal harus ada satu admin aktif.'
                                                                          : undefined
                                                                }
                                                                onClick={() => setDeleteTarget(user)}
                                                                aria-label={`Hapus ${user.nama}`}
                                                            >
                                                                <Trash2 className="size-4" aria-hidden />
                                                                <span className="hidden sm:inline">Hapus</span>
                                                            </Button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {formOpen && (
                    <Card id="form-pengguna" className="order-1 scroll-mt-6 lg:order-2 lg:sticky lg:top-6">
                        <CardHeader>
                            <CardTitle>{editingId === null ? 'Tambah pengguna' : 'Ubah pengguna'}</CardTitle>
                            <CardDescription>
                                {editingId === null
                                    ? 'Buat akun staf baru dengan peran dan kata sandi awal.'
                                    : 'Perbarui identitas, peran, dan status akun.'}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                                <Input
                                    label="Nama"
                                    value={values.nama}
                                    onChange={(event) =>
                                        setValues((current) => ({ ...current, nama: event.target.value }))
                                    }
                                    error={errors.nama}
                                    maxLength={100}
                                    placeholder="Contoh: Siti Rahma"
                                    autoComplete="off"
                                />

                                <Input
                                    label="Email"
                                    type="email"
                                    value={values.email}
                                    onChange={(event) =>
                                        setValues((current) => ({ ...current, email: event.target.value }))
                                    }
                                    error={errors.email}
                                    maxLength={255}
                                    placeholder="nama@restoranku.test"
                                    autoComplete="off"
                                />

                                <div className="space-y-1.5">
                                    <label htmlFor="peran-pengguna" className="block text-sm font-semibold text-ink">
                                        Peran
                                    </label>
                                    <select
                                        id="peran-pengguna"
                                        value={values.peran}
                                        onChange={(event) =>
                                            setValues((current) => ({
                                                ...current,
                                                peran: event.target.value as Role,
                                            }))
                                        }
                                        className="min-h-11 w-full rounded-button border border-line bg-surface px-3.5 py-2.5 text-base text-ink focus:border-primary-600 focus:ring-2 focus:ring-primary-600/20 focus:outline-none"
                                    >
                                        <option value="admin">Admin</option>
                                        <option value="kasir">Kasir</option>
                                        <option value="pramusaji">Pramusaji</option>
                                    </select>
                                    {errors.peran && <p className="text-sm text-error">{errors.peran}</p>}
                                </div>

                                <div className="space-y-1.5">
                                    <p className="text-sm font-semibold text-ink">Status akun</p>
                                    <ToggleAktif
                                        checked={values.aktif}
                                        disabled={editingSelf}
                                        onChange={(aktif) => setValues((current) => ({ ...current, aktif }))}
                                        label="Status akun pengguna"
                                    />
                                    {editingSelf && (
                                        <p className="text-xs text-muted">Akun sendiri tidak bisa dinonaktifkan.</p>
                                    )}
                                </div>

                                {editingId === null && (
                                    <>
                                        <Input
                                            label="Kata sandi awal"
                                            type="password"
                                            value={values.password}
                                            onChange={(event) =>
                                                setValues((current) => ({
                                                    ...current,
                                                    password: event.target.value,
                                                }))
                                            }
                                            error={errors.password}
                                            autoComplete="new-password"
                                            hint="Minimal 8 karakter. Disimpan sebagai hash bcrypt."
                                        />
                                        <Input
                                            label="Konfirmasi kata sandi"
                                            type="password"
                                            value={values.passwordConfirmation}
                                            onChange={(event) =>
                                                setValues((current) => ({
                                                    ...current,
                                                    passwordConfirmation: event.target.value,
                                                }))
                                            }
                                            error={errors.passwordConfirmation}
                                            autoComplete="new-password"
                                        />
                                    </>
                                )}

                                <div className="flex gap-2 pt-1">
                                    <Button type="button" variant="neutral" fullWidth onClick={closeForm}>
                                        Batal
                                    </Button>
                                    <Button type="submit" fullWidth loading={saving}>
                                        <UserCheck className="size-4" aria-hidden />
                                        {editingId === null ? 'Tambah pengguna' : 'Simpan perubahan'}
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>
                )}
            </div>

            {resetTarget && (
                <Dialog
                    title={`Reset kata sandi ${resetTarget.nama}`}
                    description="Kata sandi baru akan langsung berlaku. Sesi lama pengguna tidak otomatis keluar."
                    onClose={() => setResetTarget(null)}
                >
                    <form onSubmit={submitReset} className="space-y-4" noValidate>
                        <Input
                            label="Kata sandi baru"
                            type="password"
                            value={resetValues.password}
                            onChange={(event) =>
                                setResetValues((current) => ({ ...current, password: event.target.value }))
                            }
                            error={resetErrors.password}
                            autoComplete="new-password"
                            hint="Minimal 8 karakter."
                        />
                        <Input
                            label="Konfirmasi kata sandi baru"
                            type="password"
                            value={resetValues.confirmation}
                            onChange={(event) =>
                                setResetValues((current) => ({ ...current, confirmation: event.target.value }))
                            }
                            error={resetErrors.confirmation}
                            autoComplete="new-password"
                        />
                        <div className="flex gap-2">
                            <Button type="button" variant="neutral" fullWidth onClick={() => setResetTarget(null)}>
                                Batal
                            </Button>
                            <Button type="submit" fullWidth loading={resetting}>
                                <KeyRound className="size-4" aria-hidden />
                                Simpan kata sandi
                            </Button>
                        </div>
                    </form>
                </Dialog>
            )}

            {deleteTarget && (
                <Dialog
                    title={`Hapus ${deleteTarget.nama}?`}
                    description="Akun yang memiliki riwayat shift atau pembayaran tidak bisa dihapus. Nonaktifkan saja."
                    onClose={() => setDeleteTarget(null)}
                >
                    <div className="space-y-4">
                        <div className="rounded-button border border-error/30 bg-error/10 px-3 py-2 text-sm text-error-strong">
                            <p className="font-semibold">{deleteTarget.email}</p>
                            <p>Peran {roleLabels[deleteTarget.peran]}</p>
                        </div>
                        <div className="flex gap-2">
                            <Button type="button" variant="neutral" fullWidth onClick={() => setDeleteTarget(null)}>
                                Batal
                            </Button>
                            <Button
                                type="button"
                                variant="danger"
                                fullWidth
                                loading={deleting}
                                onClick={() => void confirmDelete()}
                            >
                                <UserX className="size-4" aria-hidden />
                                Hapus pengguna
                            </Button>
                        </div>
                    </div>
                </Dialog>
            )}
        </div>
    );
}
