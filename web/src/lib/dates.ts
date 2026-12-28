const DAY = 24 * 60 * 60 * 1000;
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" });
const shortFormat = new Intl.DateTimeFormat("es", {
  day: "numeric",
  month: "short",
  timeZone: "Europe/Madrid",
});
const RECENT_DAYS = 14;

/** Día de calendario en España, no periodos de 24 horas. */
export function daysAgo(date: Date, now: Date): number {
  return Math.round((Date.parse(dayFormat.format(now)) - Date.parse(dayFormat.format(date))) / DAY);
}

export function describeDate(date: Date, now: Date): string {
  const days = daysAgo(date, now);
  if (days <= 0) return "Hoy";
  if (days === 1) return "Ayer";
  return days <= RECENT_DAYS ? `Hace ${days} días` : `Desde el ${shortFormat.format(date)}`;
}
