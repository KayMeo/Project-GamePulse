export const dateTime = (value: string | null) =>
  value ? `${new Date(value).toISOString().slice(0, 16).replace('T', ' ')} UTC` : '—';

export const num = (value: number | null) => (value === null ? '—' : value.toLocaleString('en-US'));
