function getDateTimeParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23"
  });

  const parts = formatter.formatToParts(date);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second)
  };
}

function getTimeZoneOffsetMinutes(date: Date, timeZone: string) {
  const parts = getDateTimeParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );

  return (asUtc - date.getTime()) / 60000;
}

function parseDateKey(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month, day };
}

export function parseDateParam(date: string | null | undefined) {
  if (!date) {
    return formatDateOnly(new Date(), "UTC");
  }

  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid date");
  }

  return formatDateOnly(parsed, "UTC");
}

export function currentDateInTimeZone(timeZone: string) {
  return formatDateOnly(new Date(), timeZone);
}

export function formatDateOnly(date: Date, timeZone = "UTC") {
  const parts = getDateTimeParts(date, timeZone);
  return `${parts.year}-${`${parts.month}`.padStart(2, "0")}-${`${parts.day}`.padStart(2, "0")}`;
}

export function startOfDay(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}

export function endOfDay(date: string) {
  return new Date(`${date}T23:59:59.999Z`);
}

export function zonedDateTimeToUtc(date: string, minute: number, timeZone: string) {
  const { year, month, day } = parseDateKey(date);
  const hours = Math.floor(minute / 60);
  const minutes = minute % 60;
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hours, minutes, 0));
  const initialOffset = getTimeZoneOffsetMinutes(utcGuess, timeZone);
  const adjusted = new Date(utcGuess.getTime() - initialOffset * 60000);
  const finalOffset = getTimeZoneOffsetMinutes(adjusted, timeZone);

  if (finalOffset !== initialOffset) {
    return new Date(utcGuess.getTime() - finalOffset * 60000);
  }

  return adjusted;
}

export function zonedDayRange(date: string, timeZone: string) {
  const start = zonedDateTimeToUtc(date, 0, timeZone);
  const end = new Date(zonedDateTimeToUtc(nextDay(date), 0, timeZone).getTime() - 1);
  return { start, end };
}

export function minuteToDate(date: string, minute: number, timeZone: string) {
  return zonedDateTimeToUtc(date, minute, timeZone);
}

export function dateToMinute(date: Date, timeZone: string) {
  const parts = getDateTimeParts(date, timeZone);
  return parts.hour * 60 + parts.minute;
}

export function dateMatches(date: Date, dateKey: string, timeZone: string) {
  return formatDateOnly(date, timeZone) === dateKey;
}

export function nextDay(date: string) {
  const { year, month, day } = parseDateKey(date);
  const next = new Date(Date.UTC(year, month - 1, day + 1, 12, 0, 0));
  return formatDateOnly(next, "UTC");
}

export function nextBusinessDay(date: string) {
  let cursor = nextDay(date);
  while (isWeekend(cursor)) {
    cursor = nextDay(cursor);
  }
  return cursor;
}

export function isWeekend(date: string) {
  const { year, month, day } = parseDateKey(date);
  const value = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const weekday = value.getUTCDay();
  return weekday === 0 || weekday === 6;
}
