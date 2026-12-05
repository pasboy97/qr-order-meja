interface QrImageProps {
    svg: string;
    label: string;
    className?: string;
}

export function QrImage({ svg, label, className }: QrImageProps) {
    return (
        <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
            alt={label}
            className={className}
            draggable={false}
        />
    );
}
