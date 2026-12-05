export function formatTime(timestampSeconds: number): string {
    const date = new Date(timestampSeconds * 1000);

    return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
}
