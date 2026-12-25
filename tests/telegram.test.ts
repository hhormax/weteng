import { describe, expect, it } from "vitest";
import {
  parseCommand,
  resolveCallbackAction,
} from "../src/telegram/handlers";
import { timingSafeEqual } from "../src/telegram/api";
import {
  cityKeyboard,
  levelKeyboard,
  settingsKeyboard,
  timeKeyboard,
} from "../src/telegram/keyboards";
import { helpText, settingsMenuText, welcomeText } from "../src/messages/ru";
import type { ChatSettings } from "../src/types";

const chat: ChatSettings = {
  chat_id: 1,
  city_name: "Minsk",
  country: "Belarus",
  latitude: 53.9,
  longitude: 27.5667,
  timezone: "Europe/Minsk",
  level: "B2",
  send_time: "08:00",
  paused: false,
  last_sent_date: null,
  awaiting: null,
  created_at: "2026-01-01",
  updated_at: "2026-01-01",
};

describe("parseCommand", () => {
  it("parses commands with bot suffix", () => {
    expect(parseCommand("/start")).toBe("/start");
    expect(parseCommand("/start@weteng_bot")).toBe("/start");
    expect(parseCommand("/settings extra")).toBe("/settings");
    expect(parseCommand("hello")).toBeNull();
  });
});

describe("resolveCallbackAction", () => {
  it("splits kind and value", () => {
    expect(resolveCallbackAction("level:B2")).toEqual({
      kind: "level",
      value: "B2",
    });
    expect(resolveCallbackAction("time:08:30")).toEqual({
      kind: "time",
      value: "08:30",
    });
    expect(resolveCallbackAction("menu:settings")).toEqual({
      kind: "menu",
      value: "settings",
    });
  });
});

describe("keyboards", () => {
  it("settings keyboard has city/level/time/pause", () => {
    const kb = settingsKeyboard(chat);
    const flat = kb.inline_keyboard.flat().map((b) => b.callback_data);
    expect(flat).toContain("set:city");
    expect(flat).toContain("set:level");
    expect(flat).toContain("set:time");
    expect(flat).toContain("set:toggle_pause");
  });

  it("level keyboard marks current", () => {
    const kb = levelKeyboard("B2");
    const b2 = kb.inline_keyboard.flat().find((b) => b.callback_data === "level:B2");
    expect(b2?.text).toContain("✅");
  });

  it("time keyboard has presets and custom", () => {
    const kb = timeKeyboard("08:00");
    const flat = kb.inline_keyboard.flat().map((b) => b.callback_data);
    expect(flat).toContain("time:07:00");
    expect(flat).toContain("time:custom");
  });

  it("city keyboard has Minsk quick pick", () => {
    const kb = cityKeyboard();
    const flat = kb.inline_keyboard.flat().map((b) => b.callback_data);
    expect(flat).toContain("city:minsk");
    expect(flat).toContain("city:custom");
  });
});

describe("Russian UI copy", () => {
  it("welcome and settings mention defaults", () => {
    expect(welcomeText(chat)).toContain("weteng");
    expect(welcomeText(chat)).toContain("Minsk");
    expect(settingsMenuText(chat)).toContain("B2");
    expect(settingsMenuText(chat)).toContain("08:00");
    expect(helpText()).toContain("/now");
  });

  it("paused state is reflected", () => {
    const paused = { ...chat, paused: true };
    expect(settingsMenuText(paused)).toContain("паузе");
  });
});

describe("timingSafeEqual", () => {
  it("compares secrets", () => {
    expect(timingSafeEqual("abc", "abc")).toBe(true);
    expect(timingSafeEqual("abc", "abd")).toBe(false);
    expect(timingSafeEqual("abc", "ab")).toBe(false);
  });
});
