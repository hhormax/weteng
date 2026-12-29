import { afterEach, describe, expect, it, vi } from "vitest";
import {
  handleUpdate,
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
  REPLY_BTN_NOW_LEGACY,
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
import { allTopicsSelected, type ChatSettings } from "../src/types";

const chat: ChatSettings = {
  chat_id: 1,
  city_name: "Minsk",
  country: "Belarus",
  latitude: 53.9,
  longitude: 27.5667,
  timezone: "Europe/Minsk",
  level: "B2",
  topics: allTopicsSelected(),
  show_examples: true,
  refresh_words_every_time: false,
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
    expect(resolveCallbackAction("topic:toggle:ai")).toEqual({
      kind: "topic",
      value: "toggle:ai",
    });
    expect(resolveCallbackAction("topic:all")).toEqual({
      kind: "topic",
      value: "all",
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
    expect(resolveCallbackAction("lang:toggle_examples")).toEqual({
      kind: "lang",
      value: "toggle_examples",
    });
    expect(resolveCallbackAction("lang:toggle_refresh_words")).toEqual({
      kind: "lang",
      value: "toggle_refresh_words",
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
    expect(resolveReplyButton(REPLY_BTN_NOW_LEGACY)).toBe("now");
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
    expect(resolveTextAction(REPLY_BTN_NOW_LEGACY, "city")).toEqual({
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

  it("language submenu has level, topic, examples + refresh toggles, and back", () => {
    const kb = languageKeyboard(chat);
    const flat = kb.inline_keyboard.flat();
    const data = flat.map((b) => b.callback_data);
    const texts = flat.map((b) => b.text);
    expect(data).toContain("lang:level");
    expect(data).toContain("lang:topic");
    expect(data).toContain("lang:toggle_examples");
    expect(data).toContain("lang:toggle_refresh_words");
    expect(data).toContain("menu:settings");
    expect(texts).toContain("💬 Примеры: вкл");
    expect(texts).toContain("🔄 Слова: раз в день");

    const off = languageKeyboard({ ...chat, show_examples: false });
    expect(off.inline_keyboard.flat().map((b) => b.text)).toContain(
      "💬 Примеры: выкл",
    );

    const every = languageKeyboard({
      ...chat,
      refresh_words_every_time: true,
    });
    expect(every.inline_keyboard.flat().map((b) => b.text)).toContain(
      "🔄 Слова: каждый раз",
    );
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

  it("topic keyboard is a multi-select checklist with Все and Назад", () => {
    const kb = topicKeyboard(["ai"]);
    const flat = kb.inline_keyboard.flat();
    const data = flat.map((b) => b.callback_data);
    expect(data).toContain("topic:toggle:ai");
    expect(data).toContain("topic:toggle:tech");
    expect(data).toContain("topic:toggle:nature");
    expect(data).toContain("topic:toggle:science");
    expect(data).toContain("topic:toggle:business");
    expect(data).toContain("topic:toggle:trading");
    expect(data).toContain("topic:toggle:travel");
    expect(data).toContain("topic:toggle:everyday");
    expect(data).toContain("topic:toggle:society");
    expect(data).toContain("topic:all");
    expect(data).toContain("menu:language");
    expect(data).not.toContain("topic:ai");

    const ai = flat.find((b) => b.callback_data === "topic:toggle:ai");
    expect(ai?.text.startsWith("✅")).toBe(true);
    const tech = flat.find((b) => b.callback_data === "topic:toggle:tech");
    expect(tech?.text.startsWith("⬜")).toBe(true);

    const allSelected = topicKeyboard(allTopicsSelected());
    for (const btn of allSelected.inline_keyboard.flat()) {
      if (btn.callback_data?.startsWith("topic:toggle:")) {
        expect(btn.text.startsWith("✅")).toBe(true);
      }
    }
    const allBtn = allSelected.inline_keyboard
      .flat()
      .find((b) => b.callback_data === "topic:all");
    expect(allBtn?.text).toContain("✅");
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
  it("settings menu shows language summary with level, topic, examples, words mode", () => {
    const text = settingsMenuText(chat);
    expect(text).toContain("B2");
    expect(text).toContain("Все темы");
    expect(text).toContain("Язык");
    expect(text).toContain("примеры вкл");
    expect(text).toContain("слова раз в день");
    expect(text).toContain("08:00");
    expect(text).toContain("Minsk");

    const off = settingsMenuText({ ...chat, show_examples: false });
    expect(off).toContain("примеры выкл");

    const every = settingsMenuText({
      ...chat,
      refresh_words_every_time: true,
    });
    expect(every).toContain("слова каждый раз");
  });

  it("language menu shows level, topic, examples, and words refresh lines", () => {
    const themed = {
      ...chat,
      level: "Mix" as const,
      topics: ["tech"] as const,
    };
    const text = languageMenuText(themed);
    expect(text).toContain("Микс");
    expect(text).toContain("Технологии и IT");
    expect(text).toContain("Уровень");
    expect(text).toContain("Тема");
    expect(text).toContain("Примеры");
    expect(text).toContain("вкл");
    expect(text).toContain("Слова");
    expect(text).toContain("раз в день");

    const multi = languageMenuText({
      ...chat,
      topics: ["ai", "tech", "nature"],
    });
    expect(multi).toContain("3 темы");

    const off = languageMenuText({ ...themed, show_examples: false });
    expect(off).toContain("выкл");

    const every = languageMenuText({
      ...themed,
      refresh_words_every_time: true,
    });
    expect(every).toContain("каждый раз");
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

describe("lang:toggle_examples callback", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("flips show_examples in D1 and refreshes language submenu", async () => {
    let storedShowExamples = 1;
    const runs: Array<{ sql: string; binds: unknown[] }> = [];

    const row = () => ({
      chat_id: 99,
      city_name: "Minsk",
      country: "Belarus",
      latitude: 53.9,
      longitude: 27.5667,
      timezone: "Europe/Minsk",
      level: "B2",
      topic: "all",
      topics: "all",
      show_examples: storedShowExamples,
      refresh_words_every_time: 0,
      send_time: "08:00",
      paused: 0,
      last_sent_date: null,
      awaiting: null,
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    });

    const db = {
      prepare(sql: string) {
        return {
          bind(...binds: unknown[]) {
            return {
              async first() {
                if (sql.includes("SELECT * FROM chats")) return row();
                return null;
              },
              async run() {
                runs.push({ sql, binds });
                if (
                  sql.includes("UPDATE chats SET") &&
                  sql.includes("show_examples = ?")
                ) {
                  storedShowExamples = Number(binds[0]);
                }
                return { success: true };
              },
              async all() {
                return { results: [] };
              },
            };
          },
        };
      },
      async batch() {
        return [];
      },
    } as unknown as D1Database;

    const telegramCalls: Array<{ url: string; body: Record<string, unknown> }> =
      [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        telegramCalls.push({ url, body });
        return {
          json: async () => ({ ok: true, result: true }),
        };
      }),
    );

    const env = {
      TELEGRAM_BOT_TOKEN: "TEST_TOKEN",
      DB: db,
    } as unknown as Env;

    await handleUpdate(env, {
      update_id: 1,
      callback_query: {
        id: "cq1",
        from: { id: 1, is_bot: false, first_name: "T" },
        message: {
          message_id: 50,
          chat: { id: 99, type: "private" },
          date: 0,
        },
        data: "lang:toggle_examples",
      },
    });

    expect(
      runs.some(
        (r) =>
          r.sql.includes("show_examples = ?") && r.binds.includes(0),
      ),
    ).toBe(true);
    expect(storedShowExamples).toBe(0);

    const edit = telegramCalls.find((c) =>
      c.url.includes("editMessageText"),
    );
    expect(edit).toBeTruthy();
    expect(String(edit!.body.text)).toContain("выкл");
    const markup = edit!.body.reply_markup as {
      inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
    };
    const flat = markup.inline_keyboard.flat();
    expect(
      flat.some(
        (b) =>
          b.callback_data === "lang:toggle_examples" &&
          b.text === "💬 Примеры: выкл",
      ),
    ).toBe(true);

    const answer = telegramCalls.find((c) =>
      c.url.includes("answerCallbackQuery"),
    );
    expect(answer?.body.text).toBe("Примеры: выкл");
  });
});

describe("lang:toggle_refresh_words callback", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("flips refresh_words_every_time in D1 and refreshes language submenu", async () => {
    let storedRefresh = 0;
    const runs: Array<{ sql: string; binds: unknown[] }> = [];

    const row = () => ({
      chat_id: 99,
      city_name: "Minsk",
      country: "Belarus",
      latitude: 53.9,
      longitude: 27.5667,
      timezone: "Europe/Minsk",
      level: "B2",
      topic: "all",
      topics: "all",
      show_examples: 0,
      refresh_words_every_time: storedRefresh,
      send_time: "08:00",
      paused: 0,
      last_sent_date: null,
      awaiting: null,
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    });

    const db = {
      prepare(sql: string) {
        return {
          bind(...binds: unknown[]) {
            return {
              async first() {
                if (sql.includes("SELECT * FROM chats")) return row();
                return null;
              },
              async run() {
                runs.push({ sql, binds });
                if (
                  sql.includes("UPDATE chats SET") &&
                  sql.includes("refresh_words_every_time = ?")
                ) {
                  storedRefresh = Number(binds[0]);
                }
                return { success: true };
              },
              async all() {
                return { results: [] };
              },
            };
          },
        };
      },
      async batch() {
        return [];
      },
    } as unknown as D1Database;

    const telegramCalls: Array<{ url: string; body: Record<string, unknown> }> =
      [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        telegramCalls.push({ url, body });
        return {
          json: async () => ({ ok: true, result: true }),
        };
      }),
    );

    const env = {
      TELEGRAM_BOT_TOKEN: "TEST_TOKEN",
      DB: db,
    } as unknown as Env;

    await handleUpdate(env, {
      update_id: 1,
      callback_query: {
        id: "cq-refresh",
        from: { id: 1, is_bot: false, first_name: "T" },
        message: {
          message_id: 51,
          chat: { id: 99, type: "private" },
          date: 0,
        },
        data: "lang:toggle_refresh_words",
      },
    });

    expect(
      runs.some(
        (r) =>
          r.sql.includes("refresh_words_every_time = ?") &&
          r.binds.includes(1),
      ),
    ).toBe(true);
    expect(storedRefresh).toBe(1);

    const edit = telegramCalls.find((c) =>
      c.url.includes("editMessageText"),
    );
    expect(edit).toBeTruthy();
    expect(String(edit!.body.text)).toContain("каждый раз");
    const markup = edit!.body.reply_markup as {
      inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
    };
    const flat = markup.inline_keyboard.flat();
    expect(
      flat.some(
        (b) =>
          b.callback_data === "lang:toggle_refresh_words" &&
          b.text === "🔄 Слова: каждый раз",
      ),
    ).toBe(true);

    const answer = telegramCalls.find((c) =>
      c.url.includes("answerCallbackQuery"),
    );
    expect(answer?.body.text).toBe("Слова: каждый раз");
  });
});

describe("topic:toggle / topic:all callbacks", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function makeTopicEnv(initialTopics: string) {
    let storedTopics = initialTopics;
    const runs: Array<{ sql: string; binds: unknown[] }> = [];

    const row = () => ({
      chat_id: 99,
      city_name: "Minsk",
      country: "Belarus",
      latitude: 53.9,
      longitude: 27.5667,
      timezone: "Europe/Minsk",
      level: "B2",
      topic: storedTopics.includes(",") ? "all" : storedTopics,
      topics: storedTopics,
      show_examples: 0,
      refresh_words_every_time: 0,
      send_time: "08:00",
      paused: 0,
      last_sent_date: null,
      awaiting: null,
      created_at: "2026-01-01",
      updated_at: "2026-01-01",
    });

    const db = {
      prepare(sql: string) {
        return {
          bind(...binds: unknown[]) {
            return {
              async first() {
                if (sql.includes("SELECT * FROM chats")) return row();
                return null;
              },
              async run() {
                runs.push({ sql, binds });
                if (sql.includes("UPDATE chats SET") && sql.includes("topics = ?")) {
                  storedTopics = String(binds[0]);
                }
                return { success: true };
              },
              async all() {
                return { results: [] };
              },
            };
          },
        };
      },
      async batch() {
        return [];
      },
    } as unknown as D1Database;

    const telegramCalls: Array<{ url: string; body: Record<string, unknown> }> =
      [];
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as Record<
          string,
          unknown
        >;
        telegramCalls.push({ url, body });
        return {
          json: async () => ({ ok: true, result: true }),
        };
      }),
    );

    return {
      env: {
        TELEGRAM_BOT_TOKEN: "TEST_TOKEN",
        DB: db,
      } as unknown as Env,
      runs,
      getTopics: () => storedTopics,
      telegramCalls,
    };
  }

  it("toggles a topic on and edits the checklist in place", async () => {
    const { env, getTopics, telegramCalls } = makeTopicEnv("ai");

    await handleUpdate(env, {
      update_id: 1,
      callback_query: {
        id: "cq-toggle",
        from: { id: 1, is_bot: false, first_name: "T" },
        message: {
          message_id: 60,
          chat: { id: 99, type: "private" },
          date: 0,
        },
        data: "topic:toggle:tech",
      },
    });

    expect(getTopics()).toBe("ai,tech");
    const edit = telegramCalls.find((c) => c.url.includes("editMessageText"));
    expect(edit).toBeTruthy();
    expect(String(edit!.body.text)).toContain("2 темы");
    const markup = edit!.body.reply_markup as {
      inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
    };
    const flat = markup.inline_keyboard.flat();
    expect(
      flat.find((b) => b.callback_data === "topic:toggle:ai")?.text.startsWith(
        "✅",
      ),
    ).toBe(true);
    expect(
      flat.find((b) => b.callback_data === "topic:toggle:tech")?.text.startsWith(
        "✅",
      ),
    ).toBe(true);
  });

  it("blocks unchecking the last topic with a toast", async () => {
    const { env, getTopics, telegramCalls, runs } = makeTopicEnv("ai");

    await handleUpdate(env, {
      update_id: 2,
      callback_query: {
        id: "cq-last",
        from: { id: 1, is_bot: false, first_name: "T" },
        message: {
          message_id: 61,
          chat: { id: 99, type: "private" },
          date: 0,
        },
        data: "topic:toggle:ai",
      },
    });

    expect(getTopics()).toBe("ai");
    expect(runs.some((r) => r.sql.includes("topics = ?"))).toBe(false);
    expect(
      telegramCalls.some((c) => c.url.includes("editMessageText")),
    ).toBe(false);
    const answer = telegramCalls.find((c) =>
      c.url.includes("answerCallbackQuery"),
    );
    expect(answer?.body.text).toBe("Нужна хотя бы одна тема");
  });

  it("topic:all selects every topic", async () => {
    const { env, getTopics, telegramCalls } = makeTopicEnv("ai");

    await handleUpdate(env, {
      update_id: 3,
      callback_query: {
        id: "cq-all",
        from: { id: 1, is_bot: false, first_name: "T" },
        message: {
          message_id: 62,
          chat: { id: 99, type: "private" },
          date: 0,
        },
        data: "topic:all",
      },
    });

    expect(getTopics()).toBe("all");
    const edit = telegramCalls.find((c) => c.url.includes("editMessageText"));
    expect(String(edit!.body.text)).toContain("Все темы");
  });
});
