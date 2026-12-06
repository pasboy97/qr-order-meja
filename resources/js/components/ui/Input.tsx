import { Loader2 } from 'lucide-react';
import { useId } from 'react';
import type { InputHTMLAttributes } from 'react';

import { cn } from './cn';

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
    label: string;
    error?: string;
    hint?: string;
    loading?: boolean;
    id?: string;
}

export function Input({ label, error, hint, loading = false, id, className, disabled, ...props }: InputProps) {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const messageId = `${inputId}-message`;
    const message = error ?? hint;

    return (
        <div className="space-y-1.5">
            <label htmlFor={inputId} className="block text-sm font-semibold text-gray-700">
                {label}
            </label>
            <div className="relative">
                <input
                    id={inputId}
                    className={cn(
                        'min-h-11 w-full rounded-button border bg-white px-3.5 py-2.5 text-sm text-gray-900 shadow-sm transition-colors placeholder:text-gray-400 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400',
                        error
                            ? 'border-error focus-visible:border-error focus-visible:ring-error/15'
                            : 'border-gray-200 hover:border-gray-300 focus-visible:border-brand-500 focus-visible:ring-brand-500/15',
                        loading && 'pr-10',
                        className,
                    )}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={message ? messageId : undefined}
                    aria-busy={loading || undefined}
                    disabled={disabled || loading}
                    {...props}
                />
                {loading && (
                    <Loader2
                        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-gray-400"
                        aria-hidden
                    />
                )}
            </div>
            {message && (
                <p id={messageId} className={cn('text-xs', error ? 'text-error' : 'text-gray-500')}>
                    {message}
                </p>
            )}
        </div>
    );
}
