import { cn } from './cn';

export type OrderStatus =
    | 'menunggu_pembayaran'
    | 'open_bill'
    | 'dibayar'
    | 'diproses'
    | 'siap'
    | 'diantar'
    | 'kedaluwarsa';

const statusStyles: Record<OrderStatus, { label: string; className: string; dotClassName: string }> = {
    menunggu_pembayaran: {
        label: 'Menunggu pembayaran',
        className: 'border-warning/30 bg-warning/10 text-warning-strong',
        dotClassName: 'bg-warning',
    },
    open_bill: {
        label: 'Open Bill',
        className: 'border-warning/30 bg-warning/10 text-warning-strong',
        dotClassName: 'bg-warning',
    },
    dibayar: {
        label: 'Dibayar',
        className: 'border-success/30 bg-success/10 text-success-strong',
        dotClassName: 'bg-success',
    },
    diproses: {
        label: 'Diproses',
        className: 'border-primary-200 bg-primary-50 text-primary-700',
        dotClassName: 'bg-primary-600',
    },
    siap: {
        label: 'Siap',
        className: 'border-success/30 bg-success/10 text-success-strong',
        dotClassName: 'bg-success',
    },
    diantar: {
        label: 'Sudah diantar',
        className: 'border-primary-200 bg-primary-50 text-primary-700',
        dotClassName: 'bg-primary-600',
    },
    kedaluwarsa: {
        label: 'Kedaluwarsa',
        className: 'border-error/30 bg-error/10 text-error-strong',
        dotClassName: 'bg-error',
    },
};

interface StatusBadgeProps {
    status: OrderStatus;
    className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
    const style = statusStyles[status];

    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold',
                style.className,
                className,
            )}
        >
            <span className={cn('size-1.5 rounded-full', style.dotClassName)} aria-hidden />
            {style.label}
        </span>
    );
}
