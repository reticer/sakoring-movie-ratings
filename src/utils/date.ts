const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
];

const THAI_WEEKDAYS = [
  'อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์',
];

const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const EN_MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const EN_WEEKDAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
];

const pad2 = (n: number): string => String(n).padStart(2, '0');

/**
 * Returns local calendar date formatted as YYYY-MM-DD (timezone-safe, never shifts by UTC).
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into a local Date object at midnight.
 */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/**
 * Returns a stable month key like "2026-12" (monthIndex is 0-based).
 */
export function getMonthKey(year: number, monthIndex: number): string {
  return `${year}-${pad2(monthIndex + 1)}`;
}

/**
 * Returns start/end YYYY-MM-DD strings, days count, and first weekday (0=Sun..6=Sat) for a month.
 */
export function getMonthBounds(year: number, monthIndex: number): {
  start: string;
  end: string;
  daysInMonth: number;
  firstWeekday: number;
} {
  const firstDay = new Date(year, monthIndex, 1);
  const lastDay = new Date(year, monthIndex + 1, 0);
  const daysInMonth = lastDay.getDate();
  return {
    start: getLocalDateString(firstDay),
    end: getLocalDateString(lastDay),
    daysInMonth,
    firstWeekday: firstDay.getDay(),
  };
}

/**
 * Shifts (year, monthIndex) by offset months cleanly across year boundaries.
 */
export function addMonths(year: number, monthIndex: number, offset: number): { year: number; monthIndex: number } {
  const total = year * 12 + monthIndex + offset;
  return {
    year: Math.floor(total / 12),
    monthIndex: ((total % 12) + 12) % 12,
  };
}

/**
 * Formats a YYYY-MM-DD date string for display in Thai or English.
 */
export function formatDisplayDate(
  dateStr: string,
  lang: 'th' | 'en',
  options?: { includeWeekday?: boolean; short?: boolean }
): string {
  const date = parseLocalDate(dateStr);
  const d = date.getDate();
  const m = date.getMonth();
  const y = date.getFullYear();
  const w = date.getDay();

  if (lang === 'th') {
    const buddhistYear = y + 543;
    const monthLabel = options?.short ? THAI_MONTHS_SHORT[m] : THAI_MONTHS[m];
    const base = options?.short
      ? `${d} ${monthLabel} ${buddhistYear}`
      : `${d} ${monthLabel} ${buddhistYear}`;
    return options?.includeWeekday ? `วัน${THAI_WEEKDAYS[w]}ที่ ${base}` : base;
  }

  const monthLabel = options?.short ? EN_MONTHS_SHORT[m] : EN_MONTHS[m];
  const base = `${monthLabel} ${d}, ${y}`;
  return options?.includeWeekday ? `${EN_WEEKDAYS[w]}, ${base}` : base;
}

/**
 * Formats a month header (e.g., "ธันวาคม 2569" / "December 2026").
 */
export function formatMonthTitle(year: number, monthIndex: number, lang: 'th' | 'en'): string {
  if (lang === 'th') {
    return `${THAI_MONTHS[monthIndex]} ${year + 543}`;
  }
  return `${EN_MONTHS[monthIndex]} ${year}`;
}

/**
 * Returns true if dateStr is strictly before todayStr.
 */
export function isPastDate(dateStr: string, todayStr: string = getLocalDateString()): boolean {
  return dateStr < todayStr;
}

/**
 * Returns signed integer number of calendar days from todayStr to dateStr.
 * Positive = future, 0 = today, negative = past.
 */
export function daysUntil(dateStr: string, todayStr: string = getLocalDateString()): number {
  const target = parseLocalDate(dateStr);
  const today = parseLocalDate(todayStr);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Extracts a local YYYY-MM-DD from an ISO timestamp string.
 */
export function isoToLocalDateString(isoStr: string): string {
  return getLocalDateString(new Date(isoStr));
}
