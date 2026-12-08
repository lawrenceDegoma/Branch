import {
  daysBetween,
  dateInTimeZone,
  formatCalendarDate,
  type CalendarDate,
} from "@branch/shared/calendar";

/**
 * Splits a newest-first list of posts into days in the viewer's time zone, each with a label:
 * "Today", "Yesterday", the weekday within the last week, then the date ("Nov 30", with the year
 * when it isn't this year). Calendar dates, not instants, so DST can't move a post to another day.
 */
export function groupByDay<T extends { createdAt: Date }>(
  items: T[],
  now: Date,
  timeZone: string,
): { day: CalendarDate; label: string; items: T[] }[] {
  const today = dateInTimeZone(now, timeZone);
  const days: { day: CalendarDate; label: string; items: T[] }[] = [];
  for (const item of items) {
    const day = dateInTimeZone(item.createdAt, timeZone);
    const last = days.at(-1);
    if (last?.day === day) last.items.push(item);
    else days.push({ day, label: dayLabel(day, today), items: [item] });
  }
  return days;
}

export function dayLabel(day: CalendarDate, today: CalendarDate): string {
  const ago = daysBetween(day, today);
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  if (ago < 7)
    return formatCalendarDate(day, { weekday: "long", month: undefined, day: undefined });
  return formatCalendarDate(day, day.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" });
}
