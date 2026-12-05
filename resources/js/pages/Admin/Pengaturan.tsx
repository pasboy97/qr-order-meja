import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { apiErrorMessage, apiRequest } from '../../lib/api';
import type { StoreSettings } from '../../lib/pricing';

interface Props {
    pengaturan: StoreSettings;
}

export default function Pengaturan({ pengaturan }: Props) {
    const [values, setValues] = useState({
        namaToko: pengaturan.namaToko,
        jamBuka: pengaturan.jamBuka,
        pajakPersen: String(pengaturan.pajakPersen),
        servicePersen: String(pengaturan.servicePersen),
        modePajak: pengaturan.modePajak,
    });
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setValues({
            namaToko: pengaturan.namaToko,
            jamBuka: pengaturan.jamBuka,
            pajakPersen: String(pengaturan.pajakPersen),
            servicePersen: String(pengaturan.servicePersen),
            modePajak: pengaturan.modePajak,
        });
    }, [pengaturan]);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSaving(true);
        setNotice(null);
        setError(null);

        try {
            const updated = await apiRequest<StoreSettings>('/api/admin/pengaturan', {
                method: 'PATCH',
                body: JSON.stringify({
                    namaToko: values.namaToko.trim(),
                    jamBuka: values.jamBuka.trim(),
                    pajakPersen: Number(values.pajakPersen) || 0,
                    servicePersen: Number(values.servicePersen) || 0,
                    modePajak: values.modePajak,
                }),
            });

            setValues({
                namaToko: updated.namaToko,
                jamBuka: updated.jamBuka,
                pajakPersen: String(updated.pajakPersen),
                servicePersen: String(updated.servicePersen),
                modePajak: updated.modePajak,
            });
            setNotice('Pengaturan toko disimpan. Halaman pelanggan memakai data terbaru.');
        } catch (failure) {
            setError(apiErrorMessage(failure));
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow="Admin"
                title="Pengaturan Toko"
                description="Atur identitas toko dan komponen biaya yang tampil di halaman pelanggan."
            />

            {notice && (
                <p
                    role="status"
                    className="rounded-button border border-success/30 bg-success/10 px-4 py-3 text-sm font-semibold text-success-strong"
                >
                    {notice}
                </p>
            )}

            {error && (
                <p
                    role="alert"
                    className="rounded-button border border-error/30 bg-error/10 px-4 py-3 text-sm font-semibold text-error-strong"
                >
                    {error}
                </p>
            )}

            <Card className="max-w-2xl">
                <CardHeader>
                    <CardTitle>Identitas dan biaya</CardTitle>
                    <CardDescription>
                        Pajak dan service charge default 0. Pilih mode ditambah bila biaya ditambahkan ke total, atau
                        termasuk bila harga menu sudah mencakup keduanya.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={save} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input
                                label="Nama toko"
                                value={values.namaToko}
                                onChange={(event) =>
                                    setValues((current) => ({ ...current, namaToko: event.target.value }))
                                }
                                placeholder="Contoh: Kopi Senja"
                                autoComplete="organization"
                            />
                            <Input
                                label="Jam buka"
                                value={values.jamBuka}
                                onChange={(event) =>
                                    setValues((current) => ({ ...current, jamBuka: event.target.value }))
                                }
                                placeholder="Contoh: 10.00 - 22.00"
                            />
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input
                                label="Pajak PB1 (%)"
                                type="number"
                                min={0}
                                max={100}
                                step={1}
                                inputMode="numeric"
                                value={values.pajakPersen}
                                onChange={(event) =>
                                    setValues((current) => ({ ...current, pajakPersen: event.target.value }))
                                }
                                hint="Isi 0 bila tidak ada pajak."
                            />
                            <Input
                                label="Service charge (%)"
                                type="number"
                                min={0}
                                max={100}
                                step={1}
                                inputMode="numeric"
                                value={values.servicePersen}
                                onChange={(event) =>
                                    setValues((current) => ({ ...current, servicePersen: event.target.value }))
                                }
                                hint="Isi 0 bila tidak ada service charge."
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="mode-pajak" className="block text-sm font-semibold text-ink">
                                Mode pajak dan service
                            </label>
                            <select
                                id="mode-pajak"
                                value={values.modePajak}
                                onChange={(event) =>
                                    setValues((current) => ({
                                        ...current,
                                        modePajak: event.target.value as StoreSettings['modePajak'],
                                    }))
                                }
                                className="min-h-11 w-full rounded-button border border-line bg-surface px-3.5 py-2.5 text-base text-ink transition-colors hover:border-primary-300 focus-visible:border-primary-600 focus-visible:ring-2 focus-visible:ring-primary-600/20 focus-visible:outline-none"
                            >
                                <option value="ditambah">Ditambahkan ke total</option>
                                <option value="termasuk">Sudah termasuk harga menu</option>
                            </select>
                        </div>

                        <Button type="submit" loading={saving}>
                            Simpan pengaturan
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
