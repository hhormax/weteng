import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/digest", () => ({
  sendDigest: vi.fn().mockResolvedValue(undefined),
}));

import { handleUpdate } from "../src/telegram/handlers";
import { sendDigest } from "../src/digest";
import {
  REPLY_BTN_NOW,
  REPLY_BTN_NOW_LEGACY,
} from "../src/telegram/keyboards";

const chatRow = {
  chat_id: 42,
  city_name: "Minsk",
  country: "Belarus",
  latitude: 53.9,
  longitude: 27.5667,
  timezone: "Europe/Minsk",
  level: "B2",
  topic: "all",
  topics: "all",
  show_examples: 1,
  refresh_words_every_time: 0,
  send_time: "08:00",
  paused: 0,
  last_sent_date: null,
  awaiting: null as string | null,
  created_at: "2026-01-01",
  updated_at: "2026-01-01",
};

function makeDb() {
  return {
    prepare(sql: string) {
      return {
        bind(...binds: unknown[]) {
          return {
            async first() {
              if (sql.includes("SELECT * FROM chats")) return { ...chatRow };
              return null;
            },
            async run() {
              if (
                sql.includes("UPDATE chats SET") &&
                sql.includes("awaiting = ?")
              ) {
                chatRow.awaiting = binds[0] as string | null;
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
}

describe("immediate digest has no placeholder chat message", () => {
  let telegramCalls: Array<{ url: string; body: Record<string, unknown> }>;
  let env: Env;

  beforeEach(() => {
    chatRow.awaiting = "custom_city";
    telegramCalls = [];
    vi.mocked(sendDigest).mockClear();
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
    env = {
      TELEGRAM_BOT_TOKEN: "TEST_TOKEN",
      DB: makeDb(),
    } as unknown as Env;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function chatMessages(): string[] {
    return telegramCalls
      .filter((c) => c.url.includes("sendMessage"))
      .map((c) => String(c.body.text ?? ""));
  }

  it("/now sends digest only — no «Собираю…» placeholder", async () => {
    await handleUpdate(env, {
      update_id: 1,
      message: {
        message_id: 1,
        chat: { id: 42, type: "private" },
        date: 0,
        text: "/now",
      },
    });

    expect(chatMessages().some((t) => t.includes("Собираю"))).toBe(false);
    expect(vi.mocked(sendDigest)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendDigest).mock.calls[0][3]).toEqual({
      markSentDate: false,
    });
  });

  it("reply button «⚡ Обновить» sends digest only — no placeholder", async () => {
    await handleUpdate(env, {
      update_id: 2,
      message: {
        message_id: 2,
        chat: { id: 42, type: "private" },
        date: 0,
        text: REPLY_BTN_NOW,
      },
    });

    expect(chatMessages().some((t) => t.includes("Собираю"))).toBe(false);
    expect(vi.mocked(sendDigest)).toHaveBeenCalledTimes(1);
  });

  it("legacy reply button «📬 Прислать сейчас» still triggers digest", async () => {
    await handleUpdate(env, {
      update_id: 21,
      message: {
        message_id: 21,
        chat: { id: 42, type: "private" },
        date: 0,
        text: REPLY_BTN_NOW_LEGACY,
      },
    });

    expect(chatMessages().some((t) => t.includes("Собираю"))).toBe(false);
    expect(vi.mocked(sendDigest)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendDigest).mock.calls[0][3]).toEqual({
      markSentDate: false,
    });
  });

  it("inline cmd:now answers callback and digests — no placeholder chat message", async () => {
    await handleUpdate(env, {
      update_id: 3,
      callback_query: {
        id: "cq-now",
        from: { id: 1, is_bot: false, first_name: "T" },
        message: {
          message_id: 10,
          chat: { id: 42, type: "private" },
          date: 0,
        },
        data: "cmd:now",
      },
    });

    expect(chatMessages().some((t) => t.includes("Собираю"))).toBe(false);
    expect(chatMessages()).toEqual([]);

    const answer = telegramCalls.find((c) =>
      c.url.includes("answerCallbackQuery"),
    );
    expect(answer).toBeTruthy();
    expect(answer!.body.callback_query_id).toBe("cq-now");
    expect(vi.mocked(sendDigest)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendDigest).mock.calls[0][3]).toEqual({
      markSentDate: false,
    });
  });
});
