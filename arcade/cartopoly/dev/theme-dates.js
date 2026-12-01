// Gregorian computus (Meeus/Jones/Butcher), returning an ISO calendar date.
function easterSunday(year) {
  const goldenYear = year % 19;
  const century = Math.floor(year / 100);
  const yearOfCentury = year % 100;
  const leapCenturies = Math.floor(century / 4);
  const solarCorrection = Math.floor((century + 8) / 25);
  const lunarCorrection = Math.floor((century - solarCorrection + 1) / 3);
  const epact = (19 * goldenYear + century - leapCenturies - lunarCorrection + 15) % 30;
  const weekdayCorrection = (32 + 2 * (century % 4) + 2 * Math.floor(yearOfCentury / 4) -
    epact - (yearOfCentury % 4)) % 7;
  const exception = Math.floor((goldenYear + 11 * epact + 22 * weekdayCorrection) / 451);
  const calendar = epact + weekdayCorrection - 7 * exception + 114;
  const month = Math.floor(calendar / 31);
  const day = (calendar % 31) + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function calendarOffset(date, days) {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function seasonIncludes(season, date) {
  if (season.anchor === 'easter') {
    const sunday = easterSunday(Number(date.slice(0, 4)));
    return date >= calendarOffset(sunday, season.startOffset) && date <= calendarOffset(sunday, season.endOffset);
  }
  const monthDay = date.slice(5);
  return season.start <= season.end
    ? monthDay >= season.start && monthDay <= season.end
    : monthDay >= season.start || monthDay <= season.end;
}

function previewCalendarDate(override, now = new Date()) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(override)) {
    const parsed = new Date(`${override}T00:00:00Z`);
    if (Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === override) return override;
  }
  const year = String(now.getFullYear()).padStart(4, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

if (typeof module !== 'undefined') module.exports = { easterSunday, seasonIncludes, previewCalendarDate };
