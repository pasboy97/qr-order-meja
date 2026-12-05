import { Copy, Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { PageHeader } from '../../components/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { apiErrorMessage, apiRequest } from '../../lib/api';
import type { StoreSettings } from '../../lib/pricing';

interface AdminSettings extends StoreSettings {
    sumopodMode: 'sandbox' | 'live';
    sumopodBaseUrl: string;
    sumopodWebhookUrl: string;
    sumopodApiKeyMasked: string | null;
    sumopodWebhookSecretMasked: string | null;
    sumopodWebhookTokenMasked: string | null;
}

interface Props {
    pengaturan: AdminSettings;
}

const SANDBOX_BASE_URL = 'https://api-pay-sandbox.sumopod.com';
const LIVE_BASE_URL = 'https://api-pay.sumopod.com';

const emptySecrets = { apiKey: '', webhookSecret: '', webhookToken: '' };
const emptyEditing = { apiKey: false, webhookSecret: false, webhookToken: false };

function shopValues(settings: AdminSettings) {
    return {
        namaToko: settings.namaToko,
        jamBuka: settings.jamBuka,
        pajakPersen: String(settings.pajakPersen),
        servicePersen: String(settings.servicePersen),
        modePajak: settings.modePajak,
    };
}

function sumopodValues(settings: AdminSettings) {
    return {
        mode: settings.sumopodMode,
        baseUrl: settings.sumopodBaseUrl,
        webhookUrl: settings.sumopodWebhookUrl,
        apiKeyMasked: settings.sumopodApiKeyMasked,
        webhookSecretMasked: settings.sumopodWebhookSecretMasked,
        webhookTokenMasked: settings.sumopodWebhookTokenMasked,
    };
}

export default function Pengaturan({ pengaturan }: Props) {
    const [baseline, setBaseline] = useState(pengaturan);
    const [values, setValues] = useState(() => shopValues(pengaturan));
    const [sumopod, setSumopod] = useState(() => sumopodValues(pengaturan));
    const [secrets, setSecrets] = useState(emptySecrets);
    const [editing, setEditing] = useState(emptyEditing);
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setBaseline(pengaturan);
        setValues(shopValues(pengaturan));
        setSumopod(sumopodValues(pengaturan));
        setSecrets(emptySecrets);
        setEditing(emptyEditing);
    }, [pengaturan]);

    function resetForm() {
        setValues(shopValues(baseline));
        setSumopod(sumopodValues(baseline));
        setSecrets(emptySecrets);
        setEditing(emptyEditing);
        setNotice(null);
        setError(null);
    }

    function changeMode(mode: 'sandbox' | 'live') {
        setSumopod((current) => ({
            ...current,
            mode,
            baseUrl: mode === 'live' ? LIVE_BASE_URL : SANDBOX_BASE_URL,
        }));
    }

    async function copyValue(value: string, label: string) {
        try {
            await navigator.clipboard.writeText(value);
            setNotice(`${label} disalin.`);
            setError(null);
        } catch (failure) {
            setNotice(null);
            setError(`Gagal menyalin ${label.toLowerCase()}. Salin manual dari kolom yang tersedia.`);
            console.error(failure);
        }
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSaving(true);
        setNotice(null);
        setError(null);

        try {
            const updated = await apiRequest<AdminSettings>('/api/admin/pengaturan', {
                method: 'PATCH',
                body: JSON.stringify({
                    namaToko: values.namaToko.trim(),
                    jamBuka: values.jamBuka.trim(),
                    pajakPersen: Number(values.pajakPersen) || 0,
                    servicePersen: Number(values.servicePersen) || 0,
                    modePajak: values.modePajak,
                    sumopodMode: sumopod.mode,
                    sumopodBaseUrl: sumopod.baseUrl.trim() || null,
                    sumopodApiKey: editing.apiKey ? secrets.apiKey.trim() || null : null,
                    sumopodWebhookSecret: editing.webhookSecret ? secrets.webhookSecret.trim() || null : null,
                    sumopodWebhookToken: editing.webhookToken ? secrets.webhookToken.trim() || null : null,
                }),
            });

            setBaseline(updated);
            setValues(shopValues(updated));
            setSumopod(sumopodValues(updated));
            setSecrets(emptySecrets);
            setEditing(emptyEditing);
            setNotice('Pengaturan toko dan Payment Gateway SumoPod disimpan.');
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
                description="Atur identitas toko, komponen biaya, dan koneksi Payment Gateway SumoPod."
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

            <form onSubmit={save} className="max-w-2xl space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle>Identitas dan biaya</CardTitle>
                        <CardDescription>
                            Pajak dan service charge default 0. Pilih mode ditambah bila biaya ditambahkan ke total,
                            atau termasuk bila harga menu sudah mencakup keduanya.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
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
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Payment Gateway SumoPod</CardTitle>
                        <CardDescription>
                            Kredensial dipakai server untuk membuat QRIS dan memverifikasi webhook. Nilai secret tidak
                            pernah ditampilkan penuh.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="space-y-2">
                            <p className="text-sm font-semibold text-ink">Mode</p>
                            <div className="grid grid-cols-2 gap-2">
                                <Button
                                    type="button"
                                    variant={sumopod.mode === 'sandbox' ? 'primary' : 'secondary'}
                                    onClick={() => changeMode('sandbox')}
                                >
                                    Sandbox
                                </Button>
                                <Button
                                    type="button"
                                    variant={sumopod.mode === 'live' ? 'primary' : 'secondary'}
                                    onClick={() => changeMode('live')}
                                >
                                    Live
                                </Button>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="sumopod-base-url" className="block text-sm font-semibold text-ink">
                                Base URL API
                            </label>
                            <div className="flex gap-2">
                                <input
                                    id="sumopod-base-url"
                                    value={sumopod.baseUrl}
                                    onChange={(event) =>
                                        setSumopod((current) => ({ ...current, baseUrl: event.target.value }))
                                    }
                                    className="min-h-11 w-full rounded-button border border-line bg-surface px-3.5 py-2.5 text-base text-ink transition-colors hover:border-primary-300 focus-visible:border-primary-600 focus-visible:ring-2 focus-visible:ring-primary-600/20 focus-visible:outline-none"
                                />
                                <Button
                                    type="button"
                                    variant="secondary"
                                    aria-label="Salin Base URL"
                                    onClick={() => void copyValue(sumopod.baseUrl, 'Base URL')}
                                    disabled={!sumopod.baseUrl}
                                >
                                    <Copy className="size-4" aria-hidden />
                                    Salin
                                </Button>
                            </div>
                            <p className="text-sm text-muted">
                                Sandbox: {SANDBOX_BASE_URL}. Live: {LIVE_BASE_URL}. Ganti mode akan mengisi URL default;
                                URL tetap bisa diedit manual.
                            </p>
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="sumopod-webhook-url" className="block text-sm font-semibold text-ink">
                                URL webhook
                            </label>
                            <div className="flex gap-2">
                                <input
                                    id="sumopod-webhook-url"
                                    readOnly
                                    value={sumopod.webhookUrl}
                                    className="min-h-11 w-full rounded-button border border-line bg-canvas px-3.5 py-2.5 font-mono text-sm text-ink"
                                />
                                <Button
                                    type="button"
                                    variant="secondary"
                                    aria-label="Salin URL webhook"
                                    onClick={() => void copyValue(sumopod.webhookUrl, 'URL webhook')}
                                >
                                    <Copy className="size-4" aria-hidden />
                                    Salin
                                </Button>
                            </div>
                            <p className="text-sm text-muted">
                                Masukkan URL ini di Managed Payment → Settings → Webhook.
                            </p>
                        </div>

                        <SecretField
                            label="API key"
                            masked={sumopod.apiKeyMasked}
                            editing={editing.apiKey}
                            value={secrets.apiKey}
                            hint="Dari Managed Payment → Quick Start, dikirim sebagai header X-Api-Key."
                            onChange={(value) => setSecrets((current) => ({ ...current, apiKey: value }))}
                            onEdit={() => setEditing((current) => ({ ...current, apiKey: true }))}
                        />

                        <SecretField
                            label="Webhook Signing Secret"
                            masked={sumopod.webhookSecretMasked}
                            editing={editing.webhookSecret}
                            value={secrets.webhookSecret}
                            hint="Sumopod → Managed Payment → Settings → Webhook Signing Secret. Diawali whsec_."
                            onChange={(value) => setSecrets((current) => ({ ...current, webhookSecret: value }))}
                            onEdit={() => setEditing((current) => ({ ...current, webhookSecret: true }))}
                        />

                        <SecretField
                            label="Webhook Token"
                            masked={sumopod.webhookTokenMasked}
                            editing={editing.webhookToken}
                            value={secrets.webhookToken}
                            hint="Token verifikasi webhook dari SumoPod. Diawali whtok_."
                            onChange={(value) => setSecrets((current) => ({ ...current, webhookToken: value }))}
                            onEdit={() => setEditing((current) => ({ ...current, webhookToken: true }))}
                        />
                    </CardContent>
                </Card>

                <div className="flex flex-wrap gap-2">
                    <Button type="submit" loading={saving}>
                        Simpan perubahan
                    </Button>
                    <Button type="button" variant="secondary" onClick={resetForm} disabled={saving}>
                        Batal
                    </Button>
                </div>
            </form>
        </div>
    );
}

interface SecretFieldProps {
    label: string;
    masked: string | null;
    editing: boolean;
    value: string;
    hint: string;
    onChange: (value: string) => void;
    onEdit: () => void;
}

function SecretField({ label, masked, editing, value, hint, onChange, onEdit }: SecretFieldProps) {
    return (
        <div className="space-y-1.5">
            <p className="text-sm font-semibold text-ink">{label}</p>
            {editing ? (
                <input
                    type="password"
                    autoComplete="new-password"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    placeholder="Kosongkan bila tidak ingin mengubah"
                    className="min-h-11 w-full rounded-button border border-line bg-surface px-3.5 py-2.5 text-base text-ink transition-colors hover:border-primary-300 focus-visible:border-primary-600 focus-visible:ring-2 focus-visible:ring-primary-600/20 focus-visible:outline-none"
                />
            ) : (
                <div className="flex gap-2">
                    <div className="flex min-h-11 w-full items-center rounded-button border border-line bg-canvas px-3.5 font-mono text-sm text-muted">
                        {masked ?? 'Belum diisi'}
                    </div>
                    <Button type="button" variant="secondary" onClick={onEdit}>
                        <Pencil className="size-4" aria-hidden />
                        Edit
                    </Button>
                </div>
            )}
            <p className="text-sm text-muted">{hint}</p>
        </div>
    );
}
