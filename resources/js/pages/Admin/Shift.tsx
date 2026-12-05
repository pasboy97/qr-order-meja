import { AlertTriangle, Clock3, HandCoins } from 'lucide-react';

import { PageHeader } from '../../components/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { cn } from '../../components/ui/cn';
import { formatDateTime } from '../../lib/datetime';
import { formatRupiah } from '../../lib/format';

interface ShiftItem {
    id: number;
    kasirNama: string;
    mulaiPada: number;
    selesaiPada: number | null;
    uangAwal: number;
    totalTunaiSistem: number;
    uangDiserahkan: number;
    selisih: number;
    penerimaNama: string | null;
    catatan: string | null;
    status: string;
}

interface Props {
    shifts: ShiftItem[];
}

function formatSelisih(value: number): string {
    return value < 0 ? `-${formatRupiah(Math.abs(value))}` : formatRupiah(value);
}

export default function Index({ shifts }: Props) {
    const totalSelisih = shifts.reduce((sum, shift) => sum + shift.selisih, 0);
    const denganSelisih = shifts.filter((shift) => shift.selisih !== 0).length;
    const aktif = shifts.filter((shift) => shift.status === 'aktif').length;

    return (
        <div className="space-y-6">
            <PageHeader
                eyebrow="Admin"
                title="Riwayat Shift"
                description="Rekap serah terima uang tunai kasir beserta selisih dan penerima."
            >
                <div className="flex flex-wrap gap-3 pt-2 text-sm">
                    <span className="rounded-full bg-primary-50 px-3 py-1 font-semibold text-primary-700">
                        {shifts.length} shift
                    </span>
                    <span className="rounded-full bg-amber-50 px-3 py-1 font-semibold text-amber-700">
                        {aktif} aktif
                    </span>
                    <span
                        className={cn(
                            'rounded-full px-3 py-1 font-semibold',
                            totalSelisih === 0 ? 'bg-success/10 text-success-strong' : 'bg-error/10 text-error-strong',
                        )}
                    >
                        Total selisih {formatSelisih(totalSelisih)}
                    </span>
                </div>
            </PageHeader>

            {denganSelisih > 0 && (
                <div className="flex items-start gap-2 rounded-button border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning-strong">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <p>{denganSelisih} shift memiliki selisih uang. Periksa catatan dan penerima serah terima.</p>
                </div>
            )}

            <Card className="overflow-hidden">
                <CardHeader className="flex flex-row items-start justify-between gap-4">
                    <div>
                        <CardTitle>Daftar shift</CardTitle>
                        <CardDescription>Diurutkan dari shift terbaru.</CardDescription>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700">
                        <HandCoins className="size-3.5" aria-hidden />
                        Tunai
                    </span>
                </CardHeader>

                <CardContent className="p-0 pt-4">
                    {shifts.length === 0 ? (
                        <div className="px-5 py-12 text-center">
                            <Clock3 className="mx-auto size-6 text-muted/60" aria-hidden />
                            <p className="mt-2 font-semibold text-ink">Belum ada shift.</p>
                            <p className="text-sm text-muted">
                                Shift muncul setelah kasir memulai shift di halaman Kasir.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[64rem] border-collapse text-left text-sm">
                                <thead>
                                    <tr className="border-y border-line bg-canvas text-xs tracking-wide text-muted uppercase">
                                        <th scope="col" className="px-5 py-3 font-semibold">
                                            Kasir
                                        </th>
                                        <th scope="col" className="px-3 py-3 font-semibold">
                                            Mulai – Selesai
                                        </th>
                                        <th scope="col" className="px-3 py-3 text-right font-semibold">
                                            Uang awal
                                        </th>
                                        <th scope="col" className="px-3 py-3 text-right font-semibold">
                                            Tunai sistem
                                        </th>
                                        <th scope="col" className="px-3 py-3 text-right font-semibold">
                                            Diserahkan
                                        </th>
                                        <th scope="col" className="px-3 py-3 text-right font-semibold">
                                            Selisih
                                        </th>
                                        <th scope="col" className="px-3 py-3 font-semibold">
                                            Penerima
                                        </th>
                                        <th scope="col" className="px-5 py-3 font-semibold">
                                            Catatan
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {shifts.map((shift) => (
                                        <tr key={shift.id}>
                                            <td className="px-5 py-3">
                                                <p className="font-semibold text-ink">{shift.kasirNama}</p>
                                                <p
                                                    className={cn(
                                                        'mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold',
                                                        shift.status === 'aktif'
                                                            ? 'bg-primary-50 text-primary-700'
                                                            : 'bg-slate-100 text-slate-600',
                                                    )}
                                                >
                                                    {shift.status === 'aktif' ? 'Aktif' : 'Selesai'}
                                                </p>
                                            </td>
                                            <td className="px-3 py-3 text-xs text-muted">
                                                <p>{formatDateTime(shift.mulaiPada)}</p>
                                                <p>{shift.selesaiPada ? formatDateTime(shift.selesaiPada) : '—'}</p>
                                            </td>
                                            <td className="px-3 py-3 text-right whitespace-nowrap text-ink tabular-nums">
                                                {formatRupiah(shift.uangAwal)}
                                            </td>
                                            <td className="px-3 py-3 text-right whitespace-nowrap text-ink tabular-nums">
                                                {formatRupiah(shift.totalTunaiSistem)}
                                            </td>
                                            <td className="px-3 py-3 text-right whitespace-nowrap text-ink tabular-nums">
                                                {formatRupiah(shift.uangDiserahkan)}
                                            </td>
                                            <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">
                                                <span
                                                    className={cn(
                                                        'font-semibold',
                                                        shift.selisih === 0
                                                            ? 'text-success-strong'
                                                            : 'text-error-strong',
                                                    )}
                                                >
                                                    {shift.selisih === 0 ? 'Sesuai' : formatSelisih(shift.selisih)}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3 text-slate-700">{shift.penerimaNama ?? '—'}</td>
                                            <td className="max-w-48 px-5 py-3 text-xs text-muted">
                                                {shift.catatan || '—'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
