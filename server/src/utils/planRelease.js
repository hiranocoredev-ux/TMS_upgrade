/**
 * Weekly release of the finance plans (pure; used by finance.routes.js).
 *
 * Until it is released, a team's monthly and week plans are visible only to
 * that team (and to the finance-wide viewers: super admin, Admin, finance
 * manager). Every Friday at 5:00 PM US Eastern, every plan submitted before
 * then is released: all teams can see it, and from then on only the super
 * admin or Admin may change it.
 */

export const RELEASE_TIMEZONE = 'America/New_York';
export const RELEASE_WEEKDAY = 5; // Friday (Sunday = 0)
export const RELEASE_HOUR = 17; // 5:00 PM

const PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: RELEASE_TIMEZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
});
const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Wall-clock parts of an instant in the release time zone. */
const zoned = (ms) => {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    second: Number(p.second),
    weekday: WEEKDAYS[p.weekday],
  };
};

/** How far the zone's wall clock is ahead of UTC at an instant, in ms. */
const offsetAt = (ms) => {
  const z = zoned(ms);
  return Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute, z.second) - Math.floor(ms / 1000) * 1000;
};

/** The instant a wall-clock time in the release zone happens (DST handled). */
const atZonedTime = (year, month, day, hour) => {
  const guess = Date.UTC(year, month - 1, day, hour);
  let ms = guess - offsetAt(guess);
  ms = guess - offsetAt(ms); // second pass settles DST-change days
  return new Date(ms);
};

/** Friday 5 PM of the calendar date `daysBack` days before the given parts. */
const releaseOn = (z, daysBack) => {
  const d = new Date(Date.UTC(z.year, z.month - 1, z.day - daysBack));
  return atZonedTime(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), RELEASE_HOUR);
};

/** The latest release (Friday 5 PM Eastern) at or before `now`. */
export const lastReleaseAt = (now = new Date()) => {
  const ms = new Date(now).getTime();
  const z = zoned(ms);
  const back = (z.weekday - RELEASE_WEEKDAY + 7) % 7;
  const candidate = releaseOn(z, back);
  return candidate.getTime() <= ms ? candidate : releaseOn(z, back + 7);
};

/** The first release after `now`. */
export const nextReleaseAt = (now = new Date()) => {
  const last = lastReleaseAt(now);
  const z = zoned(last.getTime());
  return releaseOn(z, -7);
};

/**
 * When a plan first went in. Unlocking clears submittedAt but keeps
 * firstSubmittedAt, so a released plan stays released while it is corrected.
 */
export const releaseStampOf = (plan) => plan?.firstSubmittedAt || plan?.submittedAt || null;

/** Whether the plan is in the released, all-teams summary. */
export const isReleased = (plan, releasedUpTo) => {
  const stamp = releaseStampOf(plan);
  return !!stamp && new Date(stamp).getTime() <= new Date(releasedUpTo).getTime();
};

/* ---------- Summarize: when a week's or a month's table opens to all ---------- */

const keyOf = (value) => new Date(value).toISOString().slice(0, 10);

/** Friday 5 PM Eastern of the Friday `dir`-wards from a YYYY-MM-DD date. */
const fridayFrom = (dateKey, dir) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const shift = dir < 0 ? -((weekday - RELEASE_WEEKDAY + 7) % 7) : (RELEASE_WEEKDAY - weekday + 7) % 7;
  const f = new Date(Date.UTC(y, m - 1, d + shift));
  return { key: keyOf(f), at: atZonedTime(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate(), RELEASE_HOUR) };
};

/**
 * When a week period's Summarize table opens to every team: the week's Friday
 * at 5 PM (the last Friday inside the week; for a week with no Friday, the
 * first Friday after it starts).
 */
export const periodReleaseAt = (period) => {
  const start = keyOf(period.startDate);
  const inside = fridayFrom(keyOf(period.endDate), -1);
  return inside.key >= start ? inside.at : fridayFrom(start, 1).at;
};

/**
 * When a month's Summarize table opens to every team: once its last week is
 * released, or, with no weeks set up, on the month's last Friday.
 */
export const monthReleaseAt = (periods, monthEnd) => {
  if (periods?.length) {
    return new Date(Math.max(...periods.map((p) => periodReleaseAt(p).getTime())));
  }
  return fridayFrom(keyOf(monthEnd), -1).at;
};

/** Release times for the client's banner. */
export const releaseInfo = (now = new Date()) => ({
  timezone: RELEASE_TIMEZONE,
  lastReleaseAt: lastReleaseAt(now).toISOString(),
  nextReleaseAt: nextReleaseAt(now).toISOString(),
});
