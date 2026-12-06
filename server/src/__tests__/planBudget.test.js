import { toCents, leftToPlan, weekBudgetProblem } from '../utils/planBudget.js';

/** A submitted month of 1000 with 600 already planned in the other weeks. */
const budget = (over = {}) => ({
  month: '2026-12',
  monthlyGoal: 1000,
  monthlySubmitted: true,
  plannedOther: 600,
  left: 400,
  isLastOpenWeek: false,
  ...over,
});

describe('toCents / leftToPlan', () => {
  test('compares money in whole cents', () => {
    expect(toCents(0.1 + 0.2)).toBe(toCents(0.3));
    expect(toCents('12.345')).toBe(1235);
    expect(toCents(undefined)).toBe(0);
  });

  test('left is the monthly goal minus the other weeks, never below zero', () => {
    expect(leftToPlan(1000, 600)).toBe(400);
    expect(leftToPlan(1000.1, 0.2)).toBe(999.9);
    expect(leftToPlan(500, 800)).toBe(0);
    expect(leftToPlan(null, 100)).toBeNull();
  });
});

describe('weekBudgetProblem', () => {
  test('a target within what is left fits', () => {
    expect(weekBudgetProblem(budget(), 250)).toBeNull();
    expect(weekBudgetProblem(budget(), 400)).toBeNull();
    expect(weekBudgetProblem(budget(), 0)).toBeNull();
  });

  test('the weeks may never add up to more than the month', () => {
    expect(weekBudgetProblem(budget(), 400.01)?.code).toBe('WEEKS_OVER_MONTH');
  });

  test('the last open week must take exactly what is left', () => {
    const last = budget({ isLastOpenWeek: true });
    expect(weekBudgetProblem(last, 400)).toBeNull();
    expect(weekBudgetProblem(last, 399.99)?.code).toBe('LAST_WEEK_MUST_MATCH');
    expect(weekBudgetProblem(last, 0)?.code).toBe('LAST_WEEK_MUST_MATCH');
  });

  test('exact match survives floating point', () => {
    const last = budget({ monthlyGoal: 0.3, plannedOther: 0.1, left: leftToPlan(0.3, 0.1), isLastOpenWeek: true });
    expect(weekBudgetProblem(last, 0.2)).toBeNull();
  });

  test('weeks need a submitted monthly plan first', () => {
    expect(weekBudgetProblem(budget({ monthlyGoal: null, left: null }), 100)?.code).toBe('MONTHLY_PLAN_MISSING');
    expect(weekBudgetProblem(budget({ monthlySubmitted: false }), 100)?.code).toBe('MONTHLY_PLAN_NOT_SUBMITTED');
  });

  test('an unknown period is reported', () => {
    expect(weekBudgetProblem(null, 100)?.code).toBe('PERIOD_NOT_FOUND');
  });
});
