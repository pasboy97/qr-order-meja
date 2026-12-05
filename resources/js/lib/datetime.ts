export function formatTime(timestampSeconds: number): string {
    const date = new Date(timestampSeconds * 1000);

    return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}

export function formatDateTime(timestampSeconds: number): string {
    const date = new Date(timestampSeconds * 1000);
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();

    return `${day}/${month}/${year} ${formatTime(timestampSeconds)}`;
}
