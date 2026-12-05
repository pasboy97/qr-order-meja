import { useForm } from '@inertiajs/react';
import { UtensilsCrossed } from 'lucide-react';
import type { FormEvent } from 'react';

import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui/Button';
import { Card, CardContent } from '../components/ui/Card';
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
        <main className="flex min-h-screen items-start justify-center bg-canvas px-4 py-10 sm:items-center sm:py-16">
            <div className="w-full max-w-md space-y-6">
                <div className="flex items-center gap-2.5">
                    <span className="grid size-10 place-items-center rounded-button bg-primary-600 text-white">
                        <UtensilsCrossed className="size-5" aria-hidden />
                    </span>
                    <span className="font-bold text-ink">{restaurantName}</span>
                </div>

                <Card>
                    <CardContent className="space-y-5 p-6 sm:p-7">
                        <PageHeader
                            eyebrow="Area Staf"
                            title="Masuk Staf"
                            description="Gunakan akun staf untuk membuka layar dapur dan mengelola menu serta meja."
                        />

                        <form noValidate onSubmit={handleSubmit} className="space-y-4">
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
                    </CardContent>
                </Card>

                <p className="text-center text-sm text-muted">
                    Hanya staf restoran yang dapat membuka layar dapur dan halaman admin.
                </p>
            </div>
        </main>
    );
}
