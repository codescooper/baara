// AUDIT P1-12: a shop's day follows its own country. Côte d'Ivoire, Mali, Sénégal,
// Burkina Faso, Guinée and Togo live at UTC; Bénin, Niger and Cameroun at UTC+1, where a
// sale at 00:30 belongs to the new day. Phones already count with their own clock; this is
// the server's side (overview of the shops, date limits of past expenses).
const BY_COUNTRY: Record<string, string> = {
  "côte d’ivoire": "Africa/Abidjan", "côte d'ivoire": "Africa/Abidjan",
  "mali": "Africa/Bamako", "sénégal": "Africa/Dakar", "burkina faso": "Africa/Ouagadougou",
  "guinée": "Africa/Conakry", "togo": "Africa/Lome",
  "bénin": "Africa/Porto-Novo", "niger": "Africa/Niamey", "cameroun": "Africa/Douala",
  "ghana": "Africa/Accra", "nigeria": "Africa/Lagos", "gabon": "Africa/Libreville", "tchad": "Africa/Ndjamena",
  "congo": "Africa/Brazzaville", "centrafrique": "Africa/Bangui",
};
export const DEFAULT_TIME_ZONE = "Africa/Abidjan";

export const shopTimeZone = (shop?: { country?: unknown } | null) =>
  BY_COUNTRY[String(shop?.country ?? "").trim().toLocaleLowerCase("fr")] ?? DEFAULT_TIME_ZONE;

const parts = (date: Date, timeZone: string) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
  timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
}).formatToParts(date).map((part) => [part.type, part.value]));

/** The calendar day (YYYY-MM-DD) of an instant in the shop's time zone. */
export const dayIn = (date: Date, timeZone = DEFAULT_TIME_ZONE) => {
  const p = parts(date, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
};

/** Minutes the zone is ahead of UTC at that instant. */
const offsetMinutes = (date: Date, timeZone: string) => {
  const p = parts(date, timeZone);
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(date.getTime() / 1000) * 1000) / 60_000);
};

/** UTC instants (ISO) where the shop's day starts and the next one starts. */
export const dayBounds = (day: string, timeZone = DEFAULT_TIME_ZONE) => {
  const midnightUtc = Date.parse(`${day}T00:00:00.000Z`);
  const start = midnightUtc - offsetMinutes(new Date(midnightUtc), timeZone) * 60_000;
  const end = midnightUtc + 86_400_000 - offsetMinutes(new Date(midnightUtc + 86_400_000), timeZone) * 60_000;
  return { start: new Date(start).toISOString(), end: new Date(end).toISOString() };
};
