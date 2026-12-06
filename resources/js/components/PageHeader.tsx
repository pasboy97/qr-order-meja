import type { ReactNode } from 'react';

interface PageHeaderProps {
    eyebrow?: string;
    title: string;
    description?: string;
    children?: ReactNode;
}

export function PageHeader({ eyebrow, title, description, children }: PageHeaderProps) {
    return (
        <header className="space-y-1.5">
            {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-600">{eyebrow}</p>}
            <h1 className="text-2xl font-extrabold leading-tight text-gray-900 md:text-3xl">{title}</h1>
            {description && <p className="max-w-2xl text-sm text-gray-500">{description}</p>}
            {children}
        </header>
    );
}
