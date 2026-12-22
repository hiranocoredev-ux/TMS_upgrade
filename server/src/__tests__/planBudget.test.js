import { toCents, leftToPlan, weeksCoverMonth, monthFullyPlanned } from '../utils/planBudget.js';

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

describe('weeksCoverMonth', () => {
  // December runs Dec 6 → Jan 5.
  test('one early week does not complete the month (the reported case)', () => {
    expect(weeksCoverMonth('2026-12-11', '2027-01-05')).toBe(false);
  });

  test('a week after which another full week still fits leaves the month open', () => {
    expect(weeksCoverMonth('2026-12-29', '2027-01-05')).toBe(false);
  });

  test('weeks reaching the month end complete it', () => {
    expect(weeksCoverMonth('2026-12-30', '2027-01-05')).toBe(true);
    expect(weeksCoverMonth('2027-01-01', '2027-01-05')).toBe(true);
    expect(weeksCoverMonth('2027-01-08', '2027-01-05')).toBe(true);
  });

  test('no weeks at all', () => {
    expect(weeksCoverMonth(null, '2027-01-05')).toBe(false);
  });
});

describe('monthFullyPlanned', () => {
  test('the other weeks already add up to the monthly plan', () => {
    expect(monthFullyPlanned(budget({ plannedOther: 1000, left: 0 }))).toBe(true);
  });

  test('something is still left', () => {
    expect(monthFullyPlanned(budget())).toBe(false);
  });

  test('no or zero monthly plan is never "fully planned"', () => {
    expect(monthFullyPlanned(budget({ monthlyGoal: null }))).toBe(false);
    expect(monthFullyPlanned(budget({ monthlyGoal: 0, plannedOther: 0 }))).toBe(false);
    expect(monthFullyPlanned(null)).toBe(false);
  });
});
