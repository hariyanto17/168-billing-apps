const MAX_TIMEOUT_MS = 2_147_483_647;

export const getDeadlineDelay = (
  deadlineMs: number,
  nowMs: number
): number =>
  Math.min(MAX_TIMEOUT_MS, Math.max(0, deadlineMs - nowMs));

export const scheduleAtDeadline = (
  deadlineMs: number,
  callback: () => void
): NodeJS.Timeout => {
  return setTimeout(callback, getDeadlineDelay(deadlineMs, Date.now()));
};
