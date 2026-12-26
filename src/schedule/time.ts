/**
 * Local wall-clock helpers for cron matching.
 * Delivery is due when local HH:MM equals the configured send_time
 * within the cron window (default 5 minutes).
 */

export function getLocalParts(
  date: Date,
  timeZone: string,
): { date: string; hours: number; minutes: number; hhmm: string } {
  const dtf = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = Object.fromEntries(
    dtf.formatToParts(date).map((p) => [p.type, p.value]),
  );

  const hours = Number(parts.hour);
  const minutes = Number(parts.minute);
  const localDate = `${parts.year}-${parts.month}-${parts.day}`;
  const hhmm = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;

  return { date: localDate, hours, minutes, hhmm };
}

/** ISO `YYYY-MM-DD` → display `DD.MM.YYYY` (Telegram digest header). */
export function formatDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}.${month}.${year}`;
}

export function parseHhMm(value: string): { hours: number; minutes: number } | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!m) return null;
  return { hours: Number(m[1]), minutes: Number(m[2]) };
}

export function formatHhMm(hours: number, minutes: number): string {
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * True if `now` in `timeZone` falls in [sendTime, sendTime + windowMinutes).
 * Also requires that we haven't already sent for this local date.
 */
export function isDueForDelivery(opts: {
  now: Date;
  timeZone: string;
  sendTime: string;
  lastSentDate: string | null;
  windowMinutes?: number;
}): boolean {
  const windowMinutes = opts.windowMinutes ?? 5;
  const parsed = parseHhMm(opts.sendTime);
  if (!parsed) return false;

  const local = getLocalParts(opts.now, opts.timeZone);
  if (opts.lastSentDate === local.date) {
    return false;
  }

  const nowMinutes = local.hours * 60 + local.minutes;
  const start = parsed.hours * 60 + parsed.minutes;
  const end = start + windowMinutes;

  return nowMinutes >= start && nowMinutes < end;
}

export function shouldSkipDuplicate(
  lastSentDate: string | null,
  localDate: string,
): boolean {
  return lastSentDate === localDate;
}
