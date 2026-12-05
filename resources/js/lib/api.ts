export class ApiError extends Error {
    readonly errors: Record<string, string[]>;

    constructor(message: string, errors: Record<string, string[]> = {}) {
        super(message);
        this.name = 'ApiError';
        this.errors = errors;
    }

    fieldError(field: string): string | undefined {
        return this.errors[field]?.[0];
    }
}

function readErrors(value: unknown): Record<string, string[]> {
    if (typeof value !== 'object' || value === null) {
        return {};
    }

    return Object.fromEntries(
        Object.entries(value).flatMap(([field, messages]) => {
            if (!Array.isArray(messages)) {
                return [];
            }

            const text = messages.filter((message): message is string => typeof message === 'string');

            return text.length > 0 ? [[field, text] as const] : [];
        }),
    );
}

function readMessage(value: unknown): string {
    if (typeof value === 'object' && value !== null && 'message' in value && typeof value.message === 'string') {
        return value.message;
    }

    return 'Permintaan gagal diproses. Coba lagi.';
}

function csrfToken(): string | null {
    if (typeof document === 'undefined') {
        return null;
    }

    return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? null;
}

export async function apiRequest<T>(url: string, options: RequestInit): Promise<T> {
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');

    const csrf = csrfToken();

    if (csrf && !headers.has('X-CSRF-TOKEN')) {
        headers.set('X-CSRF-TOKEN', csrf);
    }

    if (options.body !== undefined && !(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
    }

    const response = await fetch(url, { ...options, headers });

    if (response.status === 204) {
        return undefined as T;
    }

    const payload: unknown = await response.json().catch(() => null);

    if (!response.ok) {
        const errors =
            typeof payload === 'object' && payload !== null && 'errors' in payload ? readErrors(payload.errors) : {};

        throw new ApiError(readMessage(payload), errors);
    }

    return payload as T;
}

export function apiErrorMessage(error: unknown): string {
    if (error instanceof ApiError) {
        return error.message;
    }

    return 'Tidak bisa menghubungi server. Periksa koneksi lalu coba lagi.';
}
