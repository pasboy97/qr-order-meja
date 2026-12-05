interface Props {
    error: {
        status: number;
        message: string;
    };
}

export default function Error({ error }: Props) {
    return (
        <main className="flex min-h-screen items-center justify-center bg-canvas px-6">
            <div className="flex items-center gap-4 text-muted">
                <span className="border-r border-line pr-4 text-lg font-bold text-ink">{error.status}</span>
                <p className="text-sm">{error.message}</p>
            </div>
        </main>
    );
}
