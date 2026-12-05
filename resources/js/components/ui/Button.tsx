import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';

import { cn } from './cn';

type ButtonVariant =
    | 'primary'
    | 'secondary'
    | 'ghost'
    | 'danger'
    | 'cashier'
    | 'neutral'
    | 'customer'
    | 'customerOutline';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
    fullWidth?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
    primary:
        'bg-primary-600 text-white hover:bg-primary-700 active:bg-primary-800 disabled:bg-primary-300 disabled:text-white',
    secondary:
        'border border-primary-200 bg-surface text-primary-700 hover:bg-primary-50 active:bg-primary-100 disabled:border-line disabled:text-muted/50',
    ghost: 'bg-transparent text-primary-700 hover:bg-primary-50 active:bg-primary-100 disabled:text-muted/50',
    danger: 'bg-error text-white hover:bg-error-strong active:bg-error-strong/90 disabled:bg-error/40 disabled:text-white',
    cashier:
        'bg-primary-600 text-white hover:bg-primary-700 active:bg-primary-800 disabled:bg-primary-300 disabled:text-white',
    neutral:
        'border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 active:bg-slate-100 disabled:text-slate-300',
    customer:
        'bg-primary-600 text-white hover:bg-primary-700 active:bg-primary-800 disabled:bg-primary-300 disabled:text-white',
    customerOutline:
        'border border-primary-600 bg-white text-primary-600 hover:bg-primary-600 hover:text-white active:bg-primary-700 disabled:border-gray-300 disabled:text-gray-400',
};

const sizeStyles: Record<ButtonSize, string> = {
    sm: 'px-3 py-2 text-sm',
    md: 'px-4 py-2.5 text-sm',
    lg: 'px-5 py-3 text-base',
};

export function Button({
    variant = 'primary',
    size = 'md',
    loading = false,
    fullWidth = false,
    className,
    disabled,
    children,
    type = 'button',
    ...props
}: ButtonProps) {
    return (
        <button
            type={type}
            className={cn(
                'inline-flex min-h-11 items-center justify-center gap-2 rounded-button font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed',
                variantStyles[variant],
                sizeStyles[size],
                fullWidth && 'w-full',
                className,
            )}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            {...props}
        >
            {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {children}
        </button>
    );
}
