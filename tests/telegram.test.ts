import { afterEach, describe, expect, it, vi } from "vitest";
import {
  parseCommand,
  resolveCallbackAction,
  resolveReplyButton,
  resolveTextAction,
} from "../src/telegram/handlers";
import {
  BOT_COMMANDS,
  ensureBotCommands,
  isInlineKeyboard,
  resolveSendReplyMarkup,
  TelegramClient,
  timingSafeEqual,
} from "../src/telegram/api";
import {
  cityKeyboard,
  levelKeyboard,
  mainMenuKeyboard,
  REPLY_BTN_NOW,
  REPLY_BTN_SETTINGS,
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

describe("persistent reply keyboard", () => {
  it("main menu is a single compact row with settings + now", () => {
    const kb = mainMenuKeyboard();
    expect(kb.resize_keyboard).toBe(true);
    expect(kb.is_persistent).toBe(true);
    expect(kb.keyboard).toHaveLength(1);
    expect(kb.keyboard[0]).toEqual([
      { text: REPLY_BTN_SETTINGS },
      { text: REPLY_BTN_NOW },
    ]);
    expect(isInlineKeyboard(kb)).toBe(false);
  });

  it("auto-attaches main menu when sendMessage has no reply_markup", () => {
    const auto = resolveSendReplyMarkup(undefined);
    expect(auto).toEqual(mainMenuKeyboard());
  });

  it("keeps explicit inline_keyboard (does not replace with reply keyboard)", () => {
    const inline = settingsKeyboard(chat);
    expect(resolveSendReplyMarkup(inline)).toBe(inline);
    expect(isInlineKeyboard(inline)).toBe(true);
  });
});

describe("reply button routing", () => {
  it("maps button labels to settings/now", () => {
    expect(resolveReplyButton(REPLY_BTN_SETTINGS)).toBe("settings");
    expect(resolveReplyButton(REPLY_BTN_NOW)).toBe("now");
    expect(resolveReplyButton("random")).toBeNull();
    expect(resolveReplyButton("/settings")).toBeNull();
  });

  it("reply buttons win over pending awaiting city/time input", () => {
    expect(resolveTextAction(REPLY_BTN_SETTINGS, "city")).toEqual({
      type: "reply_button",
      action: "settings",
    });
    expect(resolveTextAction(REPLY_BTN_NOW, "custom_time")).toEqual({
      type: "reply_button",
      action: "now",
    });
  });

  it("commands still win over reply buttons and awaiting", () => {
    expect(resolveTextAction("/settings", "city")).toEqual({
      type: "command",
      cmd: "/settings",
    });
    expect(resolveTextAction("/now@weteng_bot", "custom_time")).toEqual({
      type: "command",
      cmd: "/now",
    });
  });

  it("falls through to awaiting when not a button/command", () => {
    expect(resolveTextAction("Москва", "city")).toEqual({
      type: "awaiting",
      kind: "city",
    });
    expect(resolveTextAction("07:45", "custom_time")).toEqual({
      type: "awaiting",
      kind: "custom_time",
    });
    expect(resolveTextAction("hello", null)).toEqual({ type: "fallback" });
  });
});

describe("setMyCommands", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("registers the four Menu commands with Russian descriptions", () => {
    expect(BOT_COMMANDS).toEqual([
      { command: "settings", description: "Настройки бота" },
      { command: "now", description: "Прислать дайджест сейчас" },
      { command: "start", description: "Перезапустить бота" },
      { command: "help", description: "Справка" },
    ]);
  });

  it("TelegramClient.setMyCommands POSTs Bot API payload", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({ ok: true, result: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const tg = new TelegramClient("TEST_TOKEN");
    await tg.setMyCommands();

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.telegram.org/botTEST_TOKEN/setMyCommands");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ commands: BOT_COMMANDS });
  });

  it("ensureBotCommands swallows Telegram errors (rate limit safe)", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({
        ok: false,
        description: "Too Many Requests: retry after 30",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const tg = new TelegramClient("TEST_TOKEN");
    await expect(ensureBotCommands(tg)).resolves.toBe(false);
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
  it("welcome is a minimal one-liner for ReplyKeyboard attach", () => {
    expect(welcomeText()).toBe("Привет! Выбирай настройки ниже 👇");
    expect(welcomeText()).not.toMatch(/Open-Meteo|пул уровня|Утреннее сообщение/i);
  });

  it("settings menu mentions defaults", () => {
    expect(settingsMenuText(chat)).toContain("B2");
    expect(settingsMenuText(chat)).toContain("08:00");
    expect(settingsMenuText(chat)).toContain("Minsk");
  });

  it("help lists commands without Open-Meteo / word-pool blurb", () => {
    const help = helpText();
    expect(help).toContain("/now");
    expect(help).toContain("/start");
    expect(help).not.toMatch(/Open-Meteo|пул уровня|Утреннее сообщение/i);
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
