import { describe, expect, it } from "vitest";
import {
  formatDisplayDate,
  formatHhMm,
  getLocalParts,
  isDueForDelivery,
  parseHhMm,
  shouldSkipDuplicate,
} from "../src/schedule/time";

describe("parseHhMm", () => {
  it("parses valid times", () => {
    expect(parseHhMm("08:00")).toEqual({ hours: 8, minutes: 0 });
    expect(parseHhMm("7:30")).toEqual({ hours: 7, minutes: 30 });
    expect(parseHhMm("23:59")).toEqual({ hours: 23, minutes: 59 });
  });

  it("rejects invalid times", () => {
    expect(parseHhMm("24:00")).toBeNull();
    expect(parseHhMm("8")).toBeNull();
    expect(parseHhMm("08:60")).toBeNull();
    expect(parseHhMm("abc")).toBeNull();
  });
});

describe("formatHhMm", () => {
  it("zero-pads", () => {
    expect(formatHhMm(7, 5)).toBe("07:05");
  });
});

describe("formatDisplayDate", () => {
  it("converts ISO YYYY-MM-DD to DD.MM.YYYY", () => {
    expect(formatDisplayDate("2026-12-26")).toBe("26.12.2026");
    expect(formatDisplayDate("2026-03-15")).toBe("15.03.2026");
  });
});

describe("getLocalParts", () => {
  it("converts UTC to Europe/Minsk", () => {
    // 2026-03-15 05:00 UTC = 08:00 Minsk (UTC+3)
    const utc = new Date("2026-03-15T05:00:00.000Z");
    const local = getLocalParts(utc, "Europe/Minsk");
    expect(local.date).toBe("2026-03-15");
    expect(local.hhmm).toBe("08:00");
    expect(local.hours).toBe(8);
    expect(local.minutes).toBe(0);
  });
});

describe("isDueForDelivery", () => {
  const base = {
    timeZone: "Europe/Minsk",
    sendTime: "08:00",
    windowMinutes: 5,
  };

  it("matches inside the 5-minute window", () => {
    // 08:00 Minsk
    expect(
      isDueForDelivery({
        ...base,
        now: new Date("2026-03-15T05:00:00.000Z"),
        lastSentDate: null,
      }),
    ).toBe(true);

    // 08:04 Minsk
    expect(
      isDueForDelivery({
        ...base,
        now: new Date("2026-03-15T05:04:00.000Z"),
        lastSentDate: null,
      }),
    ).toBe(true);
  });

  it("rejects outside the window", () => {
    // 08:05 Minsk — end of window (exclusive)
    expect(
      isDueForDelivery({
        ...base,
        now: new Date("2026-03-15T05:05:00.000Z"),
        lastSentDate: null,
      }),
    ).toBe(false);

    // 07:59 Minsk
    expect(
      isDueForDelivery({
        ...base,
        now: new Date("2026-03-15T04:59:00.000Z"),
        lastSentDate: null,
      }),
    ).toBe(false);
  });

  it("prevents duplicate send on same local date", () => {
    expect(
      isDueForDelivery({
        ...base,
        now: new Date("2026-03-15T05:00:00.000Z"),
        lastSentDate: "2026-03-15",
      }),
    ).toBe(false);
  });

  it("allows send on a new local date", () => {
    expect(
      isDueForDelivery({
        ...base,
        now: new Date("2026-03-16T05:00:00.000Z"),
        lastSentDate: "2026-03-15",
      }),
    ).toBe(true);
  });
});

describe("shouldSkipDuplicate", () => {
  it("skips when dates match", () => {
    expect(shouldSkipDuplicate("2026-01-01", "2026-01-01")).toBe(true);
    expect(shouldSkipDuplicate(null, "2026-01-01")).toBe(false);
    expect(shouldSkipDuplicate("2026-01-01", "2026-01-02")).toBe(false);
  });
});
