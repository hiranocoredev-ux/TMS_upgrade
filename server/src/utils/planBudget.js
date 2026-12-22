/**
 * Monthly figures shown next to a week plan (pure; the data is loaded in
 * finance.routes.js).
 *
 * Week targets are entered independently of the monthly plan: nothing here
 * limits them. The week dialog only shows the monthly plan, what the other
 * weeks hold and what is not yet planned, for reference.
 */

/** Money compared in whole cents, so 0.1 + 0.2 compares equal to 0.3. */
export const toCents = (value) => Math.round((Number(value) || 0) * 100);

/**
 * What is not yet planned: the monthly goal minus the other weeks (never
 * below 0), or null when there is no monthly plan.
 */
export const leftToPlan = (monthlyGoal, plannedOther) =>
  monthlyGoal === null || monthlyGoal === undefined
    ? null
    : Math.max(0, (toCents(monthlyGoal) - toCents(plannedOther)) / 100);

/** A YYYY-MM-DD key moved by whole days. */
const addDays = (dateKey, days) => {
  const [y, m, d] = String(dateKey).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

/**
 * Whether the month's weeks are all set up: the latest week ends so close to
 * the month's last day that no further full week fits after it.
 * @param {string|null} latestWeekEndKey  YYYY-MM-DD end of the month's latest week
 * @param {string} monthEndKey            YYYY-MM-DD last day of the month
 */
export const weeksCoverMonth = (latestWeekEndKey, monthEndKey) =>
  !!latestWeekEndKey && addDays(latestWeekEndKey, 7) > String(monthEndKey).slice(0, 10);

/** The other weeks already add up to (at least) the whole monthly plan. */
export const monthFullyPlanned = (budget) =>
  !!budget &&
  budget.monthlyGoal !== null &&
  budget.monthlyGoal !== undefined &&
  toCents(budget.monthlyGoal) > 0 &&
  toCents(budget.plannedOther) >= toCents(budget.monthlyGoal);
