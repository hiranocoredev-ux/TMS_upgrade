/**
 * Week plan budget rules (pure; the data is loaded in finance.routes.js).
 *
 * A member's week targets in a month must add up exactly to their submitted
 * monthly plan: the running total may never go over it, and the month's last
 * unplanned week must take exactly what is left.
 */

/** Money compared in whole cents, so 0.1 + 0.2 never fails an exact match. */
export const toCents = (value) => Math.round((Number(value) || 0) * 100);

/**
 * What is left to plan: the monthly goal minus the other weeks (never below 0),
 * or null when there is no monthly plan.
 */
export const leftToPlan = (monthlyGoal, plannedOther) =>
  monthlyGoal === null || monthlyGoal === undefined
    ? null
    : Math.max(0, (toCents(monthlyGoal) - toCents(plannedOther)) / 100);

/**
 * Why a week target breaks the month's budget, or null when it fits.
 * @param {null|{month:string, monthlyGoal:number|null, monthlySubmitted:boolean,
 *               left:number|null, isLastOpenWeek:boolean}} budget
 * @param {number} goal
 * @returns {null|{code:string, message:string}}
 */
export const weekBudgetProblem = (budget, goal) => {
  if (!budget) return { code: 'PERIOD_NOT_FOUND', message: 'Period not found' };
  if (budget.monthlyGoal === null || budget.monthlyGoal === undefined) {
    return {
      code: 'MONTHLY_PLAN_MISSING',
      message: `Submit this member's monthly plan for ${budget.month} first; week targets are split from it.`,
    };
  }
  if (!budget.monthlySubmitted) {
    return {
      code: 'MONTHLY_PLAN_NOT_SUBMITTED',
      message: `This member's monthly plan for ${budget.month} has not been submitted yet. Submit it first; week targets are split from it.`,
    };
  }
  const goalCents = toCents(goal);
  const leftCents = toCents(budget.left);
  if (goalCents > leftCents) {
    return {
      code: 'WEEKS_OVER_MONTH',
      message: `The weeks would add up to more than the monthly plan. At most ${budget.left} is left to plan this month.`,
    };
  }
  if (budget.isLastOpenWeek && goalCents !== leftCents) {
    return {
      code: 'LAST_WEEK_MUST_MATCH',
      message: `This is the month's last unplanned week, so its target must be exactly ${budget.left} for the weeks to add up to the monthly plan.`,
    };
  }
  return null;
};
