const assert = require('node:assert/strict');
const { easterSunday, seasonIncludes, previewCalendarDate } = require('../theme-dates.js');
const { themes } = require('../themes.js');

for (const expected of ['2026-04-05', '2027-03-28', '2028-04-16']) {
  assert.equal(easterSunday(Number(expected.slice(0, 4))), expected);
}

for (const [id, outsideBefore, first, last, outsideAfter] of [
  ['christmas', '2026-11-30', '2026-12-01', '2027-01-06', '2027-01-07'],
  ['easter', '2026-04-02', '2026-04-03', '2026-04-06', '2026-04-07'],
  ['halloween', '2026-10-23', '2026-10-24', '2026-11-01', '2026-11-02'],
]) {
  const { season } = themes.find((theme) => theme.id === id);
  for (const date of [first, last]) assert.equal(seasonIncludes(season, date), true, `${id} on ${date}`);
  for (const date of [outsideBefore, outsideAfter]) assert.equal(seasonIncludes(season, date), false, `${id} on ${date}`);
}

const today = new Date(2026, 6, 1);
assert.equal(previewCalendarDate('2028-02-29', today), '2028-02-29');
for (const invalid of [null, '2027-02-29', '2026-11-31', '2026-12-1']) {
  assert.equal(previewCalendarDate(invalid, today), '2026-07-01');
}
console.log('Gregorian Easter dates, season boundaries, and preview date validation passed.');
