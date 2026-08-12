const IST_OFFSET = '+05:30';

export function istToUtc(
    date: string,
    time: string,
): string {
    return new Date(
        `${date}T${time}:00${IST_OFFSET}`,
    ).toISOString();
}

export function formatIstHour(timestamp: string): string {
    return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).format(new Date(timestamp));
}