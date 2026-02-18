export const getSafeDate = (timestamp: any) => {
    if (!timestamp) return new Date();
    if (typeof timestamp.toDate === 'function') {
        return timestamp.toDate();
    }
    if (typeof timestamp.seconds === 'number') {
        return new Date(timestamp.seconds * 1000);
    }
    return new Date(timestamp);
};
