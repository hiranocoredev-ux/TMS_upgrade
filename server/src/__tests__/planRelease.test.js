import { lastReleaseAt, nextReleaseAt, isReleased, releaseStampOf, periodReleaseAt, monthReleaseAt } from '../utils/planRelease.js';

// Friday 2026-12-04 17:00 EST = 22:00 UTC (winter, UTC-5).
const FRI_DEC_4 = '2026-12-04T22:00:00.000Z';
const FRI_NOV_27 = '2026-11-27T22:00:00.000Z';
const FRI_DEC_11 = '2026-12-11T22:00:00.000Z';

describe('lastReleaseAt / nextReleaseAt', () => {
  test('mid-week points back to last Friday 5 PM Eastern', () => {
    const now = new Date('2026-12-09T15:00:00Z'); // Wednesday
    expect(lastReleaseAt(now).toISOString()).toBe(FRI_DEC_4);
    expect(nextReleaseAt(now).toISOString()).toBe(FRI_DEC_11);
  });

  test('Friday before 5 PM still uses the previous Friday', () => {
    const now = new Date('2026-12-04T21:59:59Z'); // Fri 4:59:59 PM EST
    expect(lastReleaseAt(now).toISOString()).toBe(FRI_NOV_27);
    expect(nextReleaseAt(now).toISOString()).toBe(FRI_DEC_4);
  });

  test('exactly Friday 5 PM is the release', () => {
    expect(lastReleaseAt(new Date(FRI_DEC_4)).toISOString()).toBe(FRI_DEC_4);
  });

  test('Saturday and Sunday use the Friday just gone', () => {
    expect(lastReleaseAt(new Date('2026-12-05T12:00:00Z')).toISOString()).toBe(FRI_DEC_4);
    expect(lastReleaseAt(new Date('2026-12-07T03:00:00Z')).toISOString()).toBe(FRI_DEC_4); // Sun 10 PM EST
  });

  test('a UTC Saturday that is still Friday evening in Eastern', () => {
    // Sat 01:00 UTC = Fri 8 PM EST → released at Fri 5 PM that day.
    expect(lastReleaseAt(new Date('2026-12-05T01:00:00Z')).toISOString()).toBe(FRI_DEC_4);
  });

  test('summer time is 5 PM EDT (21:00 UTC)', () => {
    expect(lastReleaseAt(new Date('2026-07-15T12:00:00Z')).toISOString()).toBe('2026-07-10T21:00:00.000Z');
  });

  test('across the DST change in March', () => {
    // DST starts Sun 2026-03-08. Fri Mar 6 is EST, Fri Mar 13 is EDT.
    expect(lastReleaseAt(new Date('2026-03-10T12:00:00Z')).toISOString()).toBe('2026-03-06T22:00:00.000Z');
    expect(nextReleaseAt(new Date('2026-03-10T12:00:00Z')).toISOString()).toBe('2026-03-13T21:00:00.000Z');
  });
});

describe('periodReleaseAt / monthReleaseAt', () => {
  const week = (start, end) => ({ startDate: new Date(`${start}T00:00:00Z`), endDate: new Date(`${end}T00:00:00Z`) });

  test('a Monday–Sunday week opens on its Friday at 5 PM', () => {
    expect(periodReleaseAt(week('2026-11-30', '2026-12-06')).toISOString()).toBe(FRI_DEC_4);
  });

  test('a Saturday–Friday week opens on its last day', () => {
    expect(periodReleaseAt(week('2026-11-28', '2026-12-04')).toISOString()).toBe(FRI_DEC_4);
  });

  test('a short week without a Friday opens on the next Friday', () => {
    expect(periodReleaseAt(week('2026-11-30', '2026-12-02')).toISOString()).toBe(FRI_DEC_4);
  });

  test('a month opens when its last week does', () => {
    const weeks = [week('2026-11-23', '2026-11-29'), week('2026-11-30', '2026-12-06')];
    expect(monthReleaseAt(weeks, new Date('2026-12-05T23:59:59Z')).toISOString()).toBe(FRI_DEC_4);
  });

  test('a month with no weeks opens on its last Friday', () => {
    expect(monthReleaseAt([], new Date('2026-12-05T23:59:59Z')).toISOString()).toBe(FRI_DEC_4);
  });
});

describe('isReleased', () => {
  const cutoff = new Date(FRI_DEC_4);

  test('a plan submitted before the cutoff is released', () => {
    expect(isReleased({ submittedAt: new Date('2026-12-03T10:00:00Z') }, cutoff)).toBe(true);
    expect(isReleased({ submittedAt: new Date(FRI_DEC_4) }, cutoff)).toBe(true);
  });

  test('a plan submitted after the cutoff waits for next Friday', () => {
    expect(isReleased({ submittedAt: new Date('2026-12-05T10:00:00Z') }, cutoff)).toBe(false);
  });

  test('a plan never submitted is not released', () => {
    expect(isReleased({ submittedAt: null }, cutoff)).toBe(false);
    expect(isReleased({}, cutoff)).toBe(false);
  });

  test('an unlocked plan keeps its first submission, so it stays released', () => {
    const unlocked = { submittedAt: null, firstSubmittedAt: new Date('2026-12-01T10:00:00Z') };
    expect(releaseStampOf(unlocked)).toEqual(unlocked.firstSubmittedAt);
    expect(isReleased(unlocked, cutoff)).toBe(true);
  });
});
