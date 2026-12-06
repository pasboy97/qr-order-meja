import { useForm } from '@inertiajs/react';
import { Check, UtensilsCrossed } from 'lucide-react';
import type { FormEvent } from 'react';

import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';

interface Props {
    restaurantName: string;
}

export default function Masuk({ restaurantName }: Props) {
    const form = useForm({
        email: '',
        password: '',
    });

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        form.post('/api/masuk', {
            onFinish: () => form.reset('password'),
        });
    }

    return (
        <main className="min-h-screen bg-gray-50">
            <div className="grid min-h-screen lg:grid-cols-2">
                <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 p-10 text-white lg:flex lg:flex-col lg:justify-between">
                    <div className="absolute -right-16 -top-20 size-72 rounded-full bg-white/10" />
                    <div className="absolute -bottom-24 -left-16 size-72 rounded-full bg-white/10" />

                    <div className="relative flex items-center gap-3">
                        <span className="grid size-11 place-items-center rounded-xl bg-white/15 ring-1 ring-white/20">
                            <UtensilsCrossed className="size-5" aria-hidden />
                        </span>
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-100">
                                QR Order Meja
                            </p>
                            <p className="text-lg font-extrabold">{restaurantName}</p>
                        </div>
                    </div>

                    <div className="relative max-w-md">
                        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-100">Area Staf</p>
                        <h1 className="mt-3 text-3xl font-extrabold leading-tight">
                            Satu tempat untuk pesanan, dapur, kasir, dan laporan.
                        </h1>
                        <p className="mt-4 text-sm leading-6 text-brand-100">
                            Masuk untuk membuka layar dapur, memproses pembayaran, mengelola menu, dan memantau
                            operasional restoran.
                        </p>
                        <ul className="mt-6 space-y-2.5 text-sm font-semibold text-white/90">
                            {[
                                'Pesanan QR langsung masuk ke dapur',
                                'Kasir, shift, dan serah terima tunai',
                                'Admin menu, meja, pengguna, dan pengaturan',
                            ].map((item) => (
                                <li key={item} className="flex items-center gap-2.5">
                                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-white/15">
                                        <Check className="size-3" aria-hidden />
                                    </span>
                                    {item}
                                </li>
                            ))}
                        </ul>
                    </div>

                    <p className="relative text-xs text-brand-100">
                        &copy; {new Date().getFullYear()} {restaurantName}. Area terbatas untuk staf.
                    </p>
                </aside>

                <section className="flex items-center justify-center px-4 py-10 sm:px-6">
                    <div className="w-full max-w-md space-y-6">
                        <div className="flex items-center gap-3 lg:hidden">
                            <span className="grid size-10 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
                                <UtensilsCrossed className="size-5" aria-hidden />
                            </span>
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">
                                    QR Order Meja
                                </p>
                                <p className="text-sm font-extrabold text-gray-900">{restaurantName}</p>
                            </div>
                        </div>

                        <div className="rounded-card border border-gray-200 bg-white p-6 shadow-card sm:p-8">
                            <PageHeader
                                eyebrow="Area Staf"
                                title="Masuk Staf"
                                description="Gunakan akun staf untuk membuka layar dapur dan mengelola menu serta meja."
                            />

                            <form noValidate onSubmit={handleSubmit} className="mt-6 space-y-4">
                                <Input
                                    label="Email"
                                    type="email"
                                    name="email"
                                    autoComplete="email"
                                    placeholder="nama@restoranku.test"
                                    value={form.data.email}
                                    error={form.errors.email}
                                    disabled={form.processing}
                                    onChange={(event) => {
                                        form.setData('email', event.target.value);
                                        form.clearErrors('email');
                                    }}
                                />

                                <Input
                                    label="Kata sandi"
                                    type="password"
                                    name="password"
                                    autoComplete="current-password"
                                    placeholder="Masukkan kata sandi"
                                    value={form.data.password}
                                    error={form.errors.password}
                                    disabled={form.processing}
                                    onChange={(event) => {
                                        form.setData('password', event.target.value);
                                        form.clearErrors('password');
                                    }}
                                />

                                <Button type="submit" size="lg" fullWidth loading={form.processing}>
                                    {form.processing ? 'Memeriksa akun' : 'Masuk'}
                                </Button>
                            </form>
                        </div>

                        <p className="text-center text-xs text-gray-500">
                            Hanya staf restoran yang dapat membuka layar dapur dan halaman admin.
                        </p>
                    </div>
                </section>
            </div>
        </main>
    );
}
