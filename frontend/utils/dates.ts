export const pad2 = (n: number) => String(n).padStart(2, "0");

/** Date -> "2026-12-30" in local time */
export const toIsoDate = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const isValidYear = (year: number) => year >= 2000 && year <= 2100;
