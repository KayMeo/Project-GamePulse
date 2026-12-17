export interface Money {
  amount: number;
  currency: string;
}

/** Tiền theo quy ước API: { amount, currency } hoặc null. */
export function money(amount: number | null | undefined, currency: string | null | undefined): Money | null {
  if (amount === null || amount === undefined || !currency) return null;
  return { amount: Number(amount), currency: currency.trim() };
}

export function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** date của Postgres → "YYYY-MM-DD" (pg trả chuỗi; Date thì lấy phần UTC). */
export function isoDate(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

/** timestamptz → ISO 8601 UTC. */
export function isoTime(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Chỉ số cần N ngày dữ liệu: null → insufficientData: true. */
export function metric(value: number | null): { value: number | null; insufficientData: boolean } {
  return { value, insufficientData: value === null };
}

export const PRICE_ATTRIBUTION = {
  text: "Price data by IsThereAnyDeal",
  url: "https://isthereanydeal.com",
} as const;
