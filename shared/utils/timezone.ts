export const MAKASSAR_TZ = 'Asia/Makassar';

// Convert a date to a string in Asia/Makassar timezone
export function toMakassarString(date: Date | string | number, options?: Intl.DateTimeFormatOptions) {
    const d = new Date(date);
    return d.toLocaleString('id-ID', { timeZone: MAKASSAR_TZ, ...(options || {}) });
}

// Get the UTC Date object for the start of the day in Asia/Makassar
export function startOfMakassarDay(date: Date | string | number) {
    const d = new Date(date);
    const makassar = new Date(d.toLocaleString('en-US', { timeZone: MAKASSAR_TZ }));
    makassar.setHours(0, 0, 0, 0);
    const utcString = makassar.toLocaleString('en-US', { timeZone: 'UTC' });
    return new Date(utcString);
}

// Get the UTC Date object for the end of the day in Asia/Makassar
export function endOfMakassarDay(date: Date | string | number) {
    const d = new Date(date);
    const makassar = new Date(d.toLocaleString('en-US', { timeZone: MAKASSAR_TZ }));
    makassar.setHours(23, 59, 59, 999);
    const utcString = makassar.toLocaleString('en-US', { timeZone: 'UTC' });
    return new Date(utcString);
}
