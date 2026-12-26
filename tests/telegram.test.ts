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
  languageKeyboard,
  levelKeyboard,
  mainMenuKeyboard,
  REPLY_BTN_NOW,
  REPLY_BTN_SETTINGS,
  settingsKeyboard,
  timeKeyboard,
  topicKeyboard,
} from "../src/telegram/keyboards";
import {
  helpText,
  languageMenuText,
  settingsMenuText,
} from "../src/messages/ru";
import type { ChatSettings } from "../src/types";

const chat: ChatSettings = {
  chat_id: 1,
  city_name: "Minsk",
  country: "Belarus",
  latitude: 53.9,
  longitude: 27.5667,
  timezone: "Europe/Minsk",
  level: "B2",
  topic: "all",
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
    expect(resolveCallbackAction("topic:ai")).toEqual({
      kind: "topic",
      value: "ai",
    });
    expect(resolveCallbackAction("time:08:30")).toEqual({
      kind: "time",
      value: "08:30",
    });
    expect(resolveCallbackAction("menu:settings")).toEqual({
      kind: "menu",
      value: "settings",
    });
    expect(resolveCallbackAction("menu:language")).toEqual({
      kind: "menu",
      value: "language",
    });
    expect(resolveCallbackAction("set:lang")).toEqual({
      kind: "set",
      value: "lang",
    });
    expect(resolveCallbackAction("lang:level")).toEqual({
      kind: "lang",
      value: "level",
    });
    expect(resolveCallbackAction("lang:topic")).toEqual({
      kind: "lang",
      value: "topic",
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
  it("settings keyboard has city/lang/time/pause (not top-level level)", () => {
    const kb = settingsKeyboard(chat);
    const flat = kb.inline_keyboard.flat();
    const data = flat.map((b) => b.callback_data);
    const texts = flat.map((b) => b.text);
    expect(data).toContain("set:city");
    expect(data).toContain("set:lang");
    expect(data).not.toContain("set:level");
    expect(texts.some((t) => t.includes("Язык"))).toBe(true);
    expect(texts.some((t) => t.includes("Уровень"))).toBe(false);
    expect(data).toContain("set:time");
    expect(data).toContain("set:toggle_pause");
  });

  it("language submenu has level, topic, and back to settings", () => {
    const kb = languageKeyboard(chat);
    const flat = kb.inline_keyboard.flat().map((b) => b.callback_data);
    expect(flat).toContain("lang:level");
    expect(flat).toContain("lang:topic");
    expect(flat).toContain("menu:settings");
  });

  it("level keyboard marks current and backs to language", () => {
    const kb = levelKeyboard("B2");
    const b2 = kb.inline_keyboard
      .flat()
      .find((b) => b.callback_data === "level:B2");
    expect(b2?.text).toContain("✅");
    const back = kb.inline_keyboard
      .flat()
      .find((b) => b.callback_data === "menu:language");
    expect(back?.text).toContain("Назад");
    const mix = kb.inline_keyboard
      .flat()
      .find((b) => b.callback_data === "level:Mix");
    expect(mix?.text).toContain("Микс");
  });

  it("topic keyboard lists all topics and backs to language", () => {
    const kb = topicKeyboard("ai");
    const flat = kb.inline_keyboard.flat();
    const data = flat.map((b) => b.callback_data);
    expect(data).toContain("topic:all");
    expect(data).toContain("topic:ai");
    expect(data).toContain("topic:tech");
    expect(data).toContain("topic:nature");
    expect(data).toContain("topic:science");
    expect(data).toContain("topic:business");
    expect(data).toContain("topic:travel");
    expect(data).toContain("topic:everyday");
    expect(data).toContain("topic:society");
    expect(data).toContain("menu:language");
    const ai = flat.find((b) => b.callback_data === "topic:ai");
    expect(ai?.text).toContain("✅");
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
  it("settings menu shows language summary with level and topic", () => {
    const text = settingsMenuText(chat);
    expect(text).toContain("B2");
    expect(text).toContain("Все темы");
    expect(text).toContain("Язык");
    expect(text).toContain("08:00");
    expect(text).toContain("Minsk");
  });

  it("language menu shows level and topic lines", () => {
    const themed = { ...chat, level: "Mix" as const, topic: "tech" as const };
    const text = languageMenuText(themed);
    expect(text).toContain("Микс");
    expect(text).toContain("Технологии и IT");
    expect(text).toContain("Уровень");
    expect(text).toContain("Тема");
  });

  it("help mentions язык instead of only уровень", () => {
    const help = helpText();
    expect(help).toBe(
      [
        "/start — начать и открыть настройки",
        "/settings — город, язык, время, пауза",
        "/now — прислать дайджест прямо сейчас",
        "/help — эта справка",
      ].join("\n"),
    );
    expect(help).not.toMatch(
      /Open-Meteo|пул уровня|Утреннее сообщение|Привет|Команды weteng/i,
    );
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
