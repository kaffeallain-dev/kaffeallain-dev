/**
 * Local calendar date helpers (YYYY-MM-DD in the user's device timezone).
 * Never uses UTC toISOString() slicing so midnight entries (23:59 vs 00:01) stay on their real local day.
 */
export function toLocalDateKey(input: number | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseLocalDateKey(dateKey: string): Date | null {
  if (typeof dateKey !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(year, month, day, 12, 0, 0, 0);
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getFullYear() !== year ||
    dt.getMonth() !== month ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function shiftLocalDateKey(dateKey: string, deltaDays: number): string {
  const base = parseLocalDateKey(dateKey);
  if (!base) return dateKey;
  base.setDate(base.getDate() + deltaDays);
  return toLocalDateKey(base);
}
