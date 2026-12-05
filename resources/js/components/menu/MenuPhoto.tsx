import { Utensils } from 'lucide-react';
import { useEffect, useState } from 'react';

import { cn } from '../ui/cn';

interface MenuPhotoProps {
    src: string | null;
    alt: string;
    className?: string;
    iconClassName?: string;
    loading?: 'lazy' | 'eager';
}

export function MenuPhoto({ src, alt, className, iconClassName, loading = 'lazy' }: MenuPhotoProps) {
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        setFailed(false);
    }, [src]);

    if (!src || failed) {
        return (
            <div className={cn('flex items-center justify-center bg-gray-200 text-gray-400', className)}>
                <Utensils className={cn('size-7', iconClassName)} aria-hidden />
                <span className="sr-only">Foto menu belum tersedia</span>
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={alt}
            loading={loading}
            onError={() => setFailed(true)}
            className={cn('object-cover', className)}
        />
    );
}
