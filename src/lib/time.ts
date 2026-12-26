/** Fuso orario fisso della cassa: i server (Cloudflare) lavorano in UTC. */
export const TIMEZONE = "Europe/Rome";
export const LOCALE = "it-IT";

const dateFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIMEZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const timeFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
});
const isoDateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "30/11/2026" */
export const formatDate = (d: Date): string => dateFmt.format(d);
/** "14:05" */
export const formatTime = (d: Date): string => timeFmt.format(d);
/** "30/11/2026 14:05" */
export const formatDateTime = (d: Date): string => `${formatDate(d)} ${formatTime(d)}`;
/** Data del giorno in Italia in formato ISO "2026-11-30" (per gli eventi). */
export const isoDateInRome = (d: Date = new Date()): string => isoDateFmt.format(d);

/**
 * WooCommerce restituisce `date_created_gmt` senza indicazione del fuso ("2026-11-30T13:05:00"):
 * va interpretata come UTC.
 */
export const parseWooGmt = (value: string): Date =>
  new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);

const longDateFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** Data ISO di un evento ("2026-12-08") → "martedì 8 dicembre 2026" (senza spostamenti di fuso). */
export const formatEventDate = (isoDate: string): string =>
  longDateFmt.format(new Date(`${isoDate}T12:00:00Z`));

const shortEventDateFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

/** Data ISO di un evento ("2026-12-08") → "8 dic" (per i pulsanti). */
export const formatEventDateShort = (isoDate: string): string =>
  shortEventDateFmt.format(new Date(`${isoDate}T12:00:00Z`));

/** "27 apr", "7–8 dic" (stesso mese) o "30 set – 1 ott": giorni di un mercatino. */
export function formatDateRangeShort(start: string, end: string | null): string {
  if (!end || end === start) return formatEventDateShort(start);
  if (start.slice(0, 7) === end.slice(0, 7)) {
    return `${Number(start.slice(8, 10))}–${formatEventDateShort(end)}`;
  }
  return `${formatEventDateShort(start)} – ${formatEventDateShort(end)}`;
}

const longTodayFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIMEZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "26 dicembre 2026" (giorno in Italia). */
export const formatLongDate = (d: Date): string => longTodayFmt.format(d);
