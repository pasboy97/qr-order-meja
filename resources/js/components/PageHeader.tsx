import type { ReactNode } from 'react';

interface PageHeaderProps {
    eyebrow?: string;
    title: string;
    description?: string;
    children?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, children }: PageHeaderProps) {
    return (
        <header className="space-y-2">
            {eyebrow && <p className="text-sm font-semibold uppercase tracking-[0.14em] text-primary-700">{eyebrow}</p>}
            <h1 className="max-w-3xl text-[1.75rem] leading-tight md:text-h1">{title}</h1>
            {description && <p className="max-w-2xl text-muted">{description}</p>}
            {children}
        </header>
    );
}
