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
        'bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-300 disabled:text-white disabled:shadow-none',
    secondary:
        'border border-brand-200 bg-white text-brand-700 shadow-sm hover:bg-brand-50 active:bg-brand-100 disabled:border-gray-200 disabled:text-gray-400',
    ghost: 'bg-transparent text-brand-700 hover:bg-brand-50 active:bg-brand-100 disabled:text-gray-400',
    danger: 'bg-error text-white shadow-sm hover:bg-error-strong active:bg-error-strong/90 disabled:bg-error/40 disabled:text-white disabled:shadow-none',
    cashier:
        'bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-300 disabled:text-white disabled:shadow-none',
    neutral:
        'border border-gray-300 bg-white text-gray-700 shadow-sm hover:bg-gray-50 active:bg-gray-100 disabled:text-gray-300',
    customer:
        'bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-300 disabled:text-white disabled:shadow-none',
    customerOutline:
        'border border-brand-600 bg-white text-brand-600 shadow-sm hover:bg-brand-600 hover:text-white active:bg-brand-700 disabled:border-gray-300 disabled:text-gray-400',
};

const sizeStyles: Record<ButtonSize, string> = {
    sm: 'min-h-10 px-3 py-1.5 text-xs',
    md: 'min-h-10 px-4 py-2 text-sm',
    lg: 'min-h-11 px-5 py-3 text-sm',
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
                'inline-flex items-center justify-center gap-2 rounded-button font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed',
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
