export function parseDateParam(date: string | null | undefined) {
  if (!date) {
    return formatDateOnly(new Date());
  }

  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid date");
  }

  return formatDateOnly(parsed);
}

export function formatDateOnly(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function startOfDay(date: string) {
  return new Date(`${date}T00:00:00.000Z`);
}

export function endOfDay(date: string) {
  return new Date(`${date}T23:59:59.999Z`);
}

export function minuteToDate(date: string, minute: number) {
  const hours = Math.floor(minute / 60);
  const minutes = minute % 60;
  return new Date(`${date}T${`${hours}`.padStart(2, "0")}:${`${minutes}`.padStart(2, "0")}:00`);
}

export function dateToMinute(date: Date) {
  return date.getHours() * 60 + date.getMinutes();
}

export function nextDay(date: string) {
  const current = new Date(`${date}T00:00:00`);
  current.setDate(current.getDate() + 1);
  return formatDateOnly(current);
}

export function nextBusinessDay(date: string) {
  let cursor = nextDay(date);
  while (isWeekend(cursor)) {
    cursor = nextDay(cursor);
  }
  return cursor;
}

export function isWeekend(date: string) {
  const value = new Date(`${date}T00:00:00`);
  const day = value.getDay();
  return day === 0 || day === 6;
}
