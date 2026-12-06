import { AlertTriangle } from 'lucide-react';

interface Props {
    error: {
        status: number;
        message: string;
    };
}

export default function Error({ error }: Props) {
    return (
        <main className="flex min-h-screen items-center justify-center bg-gray-50 px-6">
            <div className="w-full max-w-md rounded-card border border-gray-200 bg-white p-6 text-center shadow-card">
                <span className="mx-auto grid size-12 place-items-center rounded-full bg-error/10 text-error-strong">
                    <AlertTriangle className="size-6" aria-hidden />
                </span>
                <p className="mt-4 text-3xl font-extrabold text-gray-900">{error.status}</p>
                <p className="mt-1 text-sm text-gray-500">{error.message}</p>
                <a
                    href="/"
                    className="mt-5 inline-flex min-h-10 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                >
                    Kembali ke Beranda
                </a>
            </div>
        </main>
    );
}
