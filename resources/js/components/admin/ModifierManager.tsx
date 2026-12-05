import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';

import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { apiErrorMessage, apiRequest } from '../../lib/api';
import { formatRupiah } from '../../lib/format';

export interface AdminModifierOption {
    id: number;
    grupId: number;
    nama: string;
    hargaTambahan: number;
    urutan: number;
}

export interface AdminModifierGroup {
    id: number;
    menuId: number;
    nama: string;
    wajib: boolean;
    maksPilih: number;
    urutan: number;
    opsi: AdminModifierOption[];
}

interface ModifierManagerProps {
    menuId: number;
    groups: AdminModifierGroup[];
    onChange: (groups: AdminModifierGroup[]) => void;
}

interface GroupForm {
    nama: string;
    wajib: boolean;
    maksPilih: string;
}

interface OptionForm {
    nama: string;
    hargaTambahan: string;
}

const emptyGroup: GroupForm = { nama: '', wajib: false, maksPilih: '1' };
const emptyOption: OptionForm = { nama: '', hargaTambahan: '' };

export function ModifierManager({ menuId, groups, onChange }: ModifierManagerProps) {
    const [newGroup, setNewGroup] = useState<GroupForm>(emptyGroup);
    const [groupError, setGroupError] = useState<string | null>(null);
    const [savingGroup, setSavingGroup] = useState(false);
    const [editingGroupId, setEditingGroupId] = useState<number | null>(null);
    const [groupForm, setGroupForm] = useState<GroupForm>(emptyGroup);
    const [optionForms, setOptionForms] = useState<Record<number, OptionForm>>({});
    const [editingOptionId, setEditingOptionId] = useState<number | null>(null);
    const [optionForm, setOptionForm] = useState<OptionForm>(emptyOption);
    const [actionError, setActionError] = useState<string | null>(null);
    const [savingOption, setSavingOption] = useState<number | null>(null);

    function updateGroup(next: AdminModifierGroup) {
        onChange(groups.map((group) => (group.id === next.id ? next : group)));
    }

    async function createGroup(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!newGroup.nama.trim()) {
            setGroupError('Nama grup wajib diisi.');
            return;
        }

        setSavingGroup(true);
        setGroupError(null);
        setActionError(null);

        try {
            const created = await apiRequest<AdminModifierGroup>(`/api/admin/menu/${menuId}/modifier`, {
                method: 'POST',
                body: JSON.stringify({
                    nama: newGroup.nama.trim(),
                    wajib: newGroup.wajib,
                    maksPilih: Number(newGroup.maksPilih) || 1,
                }),
            });

            onChange([...groups, created]);
            setNewGroup(emptyGroup);
        } catch (error) {
            setActionError(apiErrorMessage(error));
        } finally {
            setSavingGroup(false);
        }
    }

    function startEditGroup(group: AdminModifierGroup) {
        setEditingGroupId(group.id);
        setGroupForm({ nama: group.nama, wajib: group.wajib, maksPilih: String(group.maksPilih) });
    }

    async function saveGroup(event: FormEvent<HTMLFormElement>, group: AdminModifierGroup) {
        event.preventDefault();

        if (!groupForm.nama.trim()) {
            setActionError('Nama grup wajib diisi.');
            return;
        }

        setActionError(null);

        try {
            const updated = await apiRequest<AdminModifierGroup>(`/api/admin/modifier/${group.id}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    nama: groupForm.nama.trim(),
                    wajib: groupForm.wajib,
                    maksPilih: Number(groupForm.maksPilih) || 1,
                }),
            });

            updateGroup(updated);
            setEditingGroupId(null);
        } catch (error) {
            setActionError(apiErrorMessage(error));
        }
    }

    async function deleteGroup(group: AdminModifierGroup) {
        setActionError(null);

        try {
            await apiRequest<void>(`/api/admin/modifier/${group.id}`, { method: 'DELETE' });
            onChange(groups.filter((candidate) => candidate.id !== group.id));
        } catch (error) {
            setActionError(apiErrorMessage(error));
        }
    }

    async function createOption(event: FormEvent<HTMLFormElement>, group: AdminModifierGroup) {
        event.preventDefault();
        const draft = optionForms[group.id] ?? emptyOption;

        if (!draft.nama.trim()) {
            setActionError('Nama opsi wajib diisi.');
            return;
        }

        setSavingOption(group.id);
        setActionError(null);

        try {
            const created = await apiRequest<AdminModifierOption>(`/api/admin/modifier/${group.id}/opsi`, {
                method: 'POST',
                body: JSON.stringify({
                    nama: draft.nama.trim(),
                    hargaTambahan: Number(draft.hargaTambahan) || 0,
                }),
            });

            updateGroup({ ...group, opsi: [...group.opsi, created] });
            setOptionForms((current) => ({ ...current, [group.id]: emptyOption }));
        } catch (error) {
            setActionError(apiErrorMessage(error));
        } finally {
            setSavingOption(null);
        }
    }

    function startEditOption(option: AdminModifierOption) {
        setEditingOptionId(option.id);
        setOptionForm({ nama: option.nama, hargaTambahan: String(option.hargaTambahan) });
    }

    async function saveOption(
        event: FormEvent<HTMLFormElement>,
        group: AdminModifierGroup,
        option: AdminModifierOption,
    ) {
        event.preventDefault();

        if (!optionForm.nama.trim()) {
            setActionError('Nama opsi wajib diisi.');
            return;
        }

        setActionError(null);

        try {
            const updated = await apiRequest<AdminModifierOption>(`/api/admin/opsi/${option.id}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    nama: optionForm.nama.trim(),
                    hargaTambahan: Number(optionForm.hargaTambahan) || 0,
                }),
            });

            updateGroup({
                ...group,
                opsi: group.opsi.map((candidate) => (candidate.id === updated.id ? updated : candidate)),
            });
            setEditingOptionId(null);
        } catch (error) {
            setActionError(apiErrorMessage(error));
        }
    }

    async function deleteOption(group: AdminModifierGroup, option: AdminModifierOption) {
        setActionError(null);

        try {
            await apiRequest<void>(`/api/admin/opsi/${option.id}`, { method: 'DELETE' });
            updateGroup({ ...group, opsi: group.opsi.filter((candidate) => candidate.id !== option.id) });
        } catch (error) {
            setActionError(apiErrorMessage(error));
        }
    }

    return (
        <div className="space-y-4 border-t border-line pt-4">
            <div>
                <h3 className="font-bold text-ink">Modifier menu</h3>
                <p className="text-sm text-muted">
                    Grup wajib harus dipilih pelanggan. Maks pilih membatasi jumlah opsi per grup.
                </p>
            </div>

            {actionError && (
                <p
                    role="alert"
                    className="rounded-button border border-error/30 bg-error/10 px-3 py-2 text-sm text-error-strong"
                >
                    {actionError}
                </p>
            )}

            <div className="space-y-3">
                {groups.map((group) => (
                    <div key={group.id} className="rounded-card border border-line bg-canvas p-3">
                        {editingGroupId === group.id ? (
                            <form onSubmit={(event) => void saveGroup(event, group)} className="space-y-3">
                                <Input
                                    label="Nama grup"
                                    value={groupForm.nama}
                                    onChange={(event) =>
                                        setGroupForm((current) => ({ ...current, nama: event.target.value }))
                                    }
                                />
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <label className="flex min-h-11 items-center gap-2 rounded-button border border-line bg-surface px-3 text-sm font-semibold text-ink">
                                        <input
                                            type="checkbox"
                                            checked={groupForm.wajib}
                                            onChange={(event) =>
                                                setGroupForm((current) => ({ ...current, wajib: event.target.checked }))
                                            }
                                            className="size-4 accent-primary-600"
                                        />
                                        Wajib dipilih
                                    </label>
                                    <Input
                                        label="Maks pilih"
                                        type="number"
                                        min={1}
                                        max={20}
                                        value={groupForm.maksPilih}
                                        onChange={(event) =>
                                            setGroupForm((current) => ({ ...current, maksPilih: event.target.value }))
                                        }
                                    />
                                </div>
                                <div className="flex gap-2">
                                    <Button type="submit" size="sm">
                                        Simpan grup
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => setEditingGroupId(null)}
                                    >
                                        Batal
                                    </Button>
                                </div>
                            </form>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <p className="font-semibold text-ink">{group.nama}</p>
                                        <p className="text-xs text-muted">
                                            {group.wajib ? 'Wajib' : 'Opsional'} · maks {group.maksPilih} pilihan
                                        </p>
                                    </div>
                                    <div className="flex gap-1">
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => startEditGroup(group)}
                                            aria-label={`Ubah grup ${group.nama}`}
                                        >
                                            <Pencil className="size-3.5" aria-hidden />
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="danger"
                                            size="sm"
                                            onClick={() => void deleteGroup(group)}
                                            aria-label={`Hapus grup ${group.nama}`}
                                        >
                                            <Trash2 className="size-3.5" aria-hidden />
                                        </Button>
                                    </div>
                                </div>

                                <ul className="mt-2 space-y-1">
                                    {group.opsi.map((option) => (
                                        <li
                                            key={option.id}
                                            className="rounded-button border border-line bg-surface px-3 py-2"
                                        >
                                            {editingOptionId === option.id ? (
                                                <form
                                                    onSubmit={(event) => void saveOption(event, group, option)}
                                                    className="space-y-2"
                                                >
                                                    <Input
                                                        label="Nama opsi"
                                                        value={optionForm.nama}
                                                        onChange={(event) =>
                                                            setOptionForm((current) => ({
                                                                ...current,
                                                                nama: event.target.value,
                                                            }))
                                                        }
                                                    />
                                                    <Input
                                                        label="Harga tambahan"
                                                        type="number"
                                                        min={0}
                                                        value={optionForm.hargaTambahan}
                                                        onChange={(event) =>
                                                            setOptionForm((current) => ({
                                                                ...current,
                                                                hargaTambahan: event.target.value,
                                                            }))
                                                        }
                                                    />
                                                    <div className="flex gap-2">
                                                        <Button type="submit" size="sm">
                                                            Simpan opsi
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="secondary"
                                                            onClick={() => setEditingOptionId(null)}
                                                        >
                                                            Batal
                                                        </Button>
                                                    </div>
                                                </form>
                                            ) : (
                                                <div className="flex items-center justify-between gap-2 text-sm">
                                                    <span className="font-medium text-ink">{option.nama}</span>
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-semibold text-primary-700">
                                                            {option.hargaTambahan > 0
                                                                ? `+${formatRupiah(option.hargaTambahan)}`
                                                                : 'Gratis'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => startEditOption(option)}
                                                            aria-label={`Ubah opsi ${option.nama}`}
                                                            className="grid size-8 place-items-center rounded-button text-muted hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
                                                        >
                                                            <Pencil className="size-3.5" aria-hidden />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => void deleteOption(group, option)}
                                                            aria-label={`Hapus opsi ${option.nama}`}
                                                            className="grid size-8 place-items-center rounded-button text-muted hover:bg-error/10 hover:text-error-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                                                        >
                                                            <Trash2 className="size-3.5" aria-hidden />
                                                        </button>
                                                    </div>
                                                </div>
                                            )}
                                        </li>
                                    ))}
                                </ul>

                                <form
                                    onSubmit={(event) => void createOption(event, group)}
                                    className="mt-2 grid gap-2 sm:grid-cols-[1fr_9rem_auto] sm:items-end"
                                >
                                    <Input
                                        label="Opsi baru"
                                        value={(optionForms[group.id] ?? emptyOption).nama}
                                        onChange={(event) =>
                                            setOptionForms((current) => ({
                                                ...current,
                                                [group.id]: {
                                                    ...(current[group.id] ?? emptyOption),
                                                    nama: event.target.value,
                                                },
                                            }))
                                        }
                                        placeholder="Contoh: Extra Shot"
                                    />
                                    <Input
                                        label="Harga tambahan"
                                        type="number"
                                        min={0}
                                        value={(optionForms[group.id] ?? emptyOption).hargaTambahan}
                                        onChange={(event) =>
                                            setOptionForms((current) => ({
                                                ...current,
                                                [group.id]: {
                                                    ...(current[group.id] ?? emptyOption),
                                                    hargaTambahan: event.target.value,
                                                },
                                            }))
                                        }
                                    />
                                    <Button type="submit" size="sm" loading={savingOption === group.id}>
                                        <Plus className="size-4" aria-hidden />
                                        Opsi
                                    </Button>
                                </form>
                            </>
                        )}
                    </div>
                ))}
            </div>

            <form
                onSubmit={(event) => void createGroup(event)}
                className="space-y-3 rounded-card border border-dashed border-line p-3"
            >
                <p className="font-semibold text-ink">Tambah grup modifier</p>
                <Input
                    label="Nama grup"
                    value={newGroup.nama}
                    onChange={(event) => setNewGroup((current) => ({ ...current, nama: event.target.value }))}
                    error={groupError ?? undefined}
                    placeholder="Contoh: Level Gula"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex min-h-11 items-center gap-2 rounded-button border border-line bg-canvas px-3 text-sm font-semibold text-ink">
                        <input
                            type="checkbox"
                            checked={newGroup.wajib}
                            onChange={(event) =>
                                setNewGroup((current) => ({ ...current, wajib: event.target.checked }))
                            }
                            className="size-4 accent-primary-600"
                        />
                        Wajib dipilih
                    </label>
                    <Input
                        label="Maks pilih"
                        type="number"
                        min={1}
                        max={20}
                        value={newGroup.maksPilih}
                        onChange={(event) => setNewGroup((current) => ({ ...current, maksPilih: event.target.value }))}
                    />
                </div>
                <Button type="submit" size="sm" loading={savingGroup}>
                    <Plus className="size-4" aria-hidden />
                    Tambah grup
                </Button>
            </form>
        </div>
    );
}
