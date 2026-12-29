import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatSettings, TopicSelection, WeatherSnapshot } from "../src/types";
import { isAllTopics, serializeTopics } from "../src/types";

vi.mock("../src/weather/open-meteo", () => ({
  fetchWeather: vi.fn(),
}));

vi.mock("../src/db/chats", () => ({
  getSentWordIds: vi.fn(),
  clearSentWords: vi.fn(),
  markWordsSent: vi.fn(),
  updateChat: vi.fn(),
  getDailyWords: vi.fn(),
  upsertDailyWords: vi.fn(),
}));

import { buildDigestMessage, sendDigest } from "../src/digest";
import { fetchWeather } from "../src/weather/open-meteo";
import {
  getDailyWords,
  getSentWordIds,
  markWordsSent,
  upsertDailyWords,
} from "../src/db/chats";
import { VOCAB_DATASET } from "../src/vocab/dataset";
import { allTopicsSelected } from "../src/types";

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

const weather: WeatherSnapshot = {
  cityName: "Minsk",
  country: "Belarus",
  timezone: "Europe/Minsk",
  conditionCode: 2,
  conditionText: "переменная облачность",
  conditionEmoji: "⛅",
  currentTemp: 5,
  feelsLike: 2,
  morningTemp: 1,
  dayTemp: 6,
  eveningTemp: 3,
  minTemp: 0,
  maxTemp: 7,
  precipProbability: 40,
  windSpeed: 3.5,
  humidity: 82,
};

function wordsForTopics(
  topics: TopicSelection,
  level: ChatSettings["level"] = "B2",
) {
  const allowed = isAllTopics(topics) ? null : new Set(topics);
  return VOCAB_DATASET.filter(
    (w) =>
      (level === "Mix" || w.level === level) &&
      (allowed === null || allowed.has(w.topic)),
  );
}

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("buildDigestMessage header", () => {
  it("starts with bold DD.MM.YYYY date only — ISO kept for last_sent_date", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T06:00:00Z"));

    vi.mocked(fetchWeather).mockResolvedValue(weather);
    vi.mocked(getSentWordIds).mockResolvedValue(new Set());
    vi.mocked(getDailyWords).mockResolvedValue(null);

    const env = { DB: {} } as Env;
    const { text, localDate } = await buildDigestMessage(env, chat);

    expect(localDate).toBe("2026-12-26");
    expect(text.split("\n")[0]).toBe("*26.12.2026*");
    expect(text).not.toContain("*2026-12-26*");
    expect(text).not.toContain("☀️");
    expect(text).not.toContain("Утренний дайджест");
  });
});

describe("daily word cache (once per day)", () => {
  const tg = {
    sendMessage: vi.fn().mockResolvedValue({ message_id: 1 }),
  };

  it("repeated /now on same date returns the exact same 3 words", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T06:00:00Z"));
    vi.mocked(fetchWeather).mockResolvedValue(weather);

    const pool = wordsForTopics(["ai"]);
    const fixed = [pool[0]!, pool[1]!, pool[2]!];
    vi.spyOn(Math, "random").mockReturnValue(0);

    const cache = new Map<string, string[]>();
    const sent = new Set<string>();

    vi.mocked(getDailyWords).mockImplementation(
      async (_db, chatId, localDate, level, topicsKey) => {
        const key = `${chatId}|${localDate}|${level}|${topicsKey}`;
        return cache.get(key) ?? null;
      },
    );
    vi.mocked(upsertDailyWords).mockImplementation(
      async (_db, chatId, localDate, level, topicsKey, wordIds) => {
        const key = `${chatId}|${localDate}|${level}|${topicsKey}`;
        cache.set(key, [...wordIds]);
      },
    );
    vi.mocked(getSentWordIds).mockImplementation(async () => new Set(sent));
    vi.mocked(markWordsSent).mockImplementation(async (_db, _chatId, words) => {
      for (const w of words) sent.add(w.id);
    });

    const env = { DB: {} } as Env;
    const aiChat = { ...chat, topics: ["ai"] as TopicSelection };

    await sendDigest(env, tg as never, aiChat, { markSentDate: false });
    const firstIds = [...sent];
    expect(firstIds).toEqual(fixed.map((w) => w.id));
    expect(markWordsSent).toHaveBeenCalledTimes(1);

    await sendDigest(env, tg as never, aiChat, { markSentDate: false });
    await sendDigest(env, tg as never, aiChat, { markSentDate: false });

    expect(markWordsSent).toHaveBeenCalledTimes(1);
    expect(upsertDailyWords).toHaveBeenCalledTimes(1);

    const second = await buildDigestMessage(env, aiChat);
    expect(second.fromCache).toBe(true);
    expect(second.wordIds.map((w) => w.id)).toEqual(fixed.map((w) => w.id));
  });

  it("topic A → B → A same day restores original A words", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T06:00:00Z"));
    vi.mocked(fetchWeather).mockResolvedValue(weather);
    vi.spyOn(Math, "random").mockReturnValue(0);

    const cache = new Map<string, string[]>();
    const sent = new Set<string>();

    vi.mocked(getDailyWords).mockImplementation(
      async (_db, chatId, localDate, level, topicsKey) => {
        const key = `${chatId}|${localDate}|${level}|${topicsKey}`;
        return cache.get(key) ?? null;
      },
    );
    vi.mocked(upsertDailyWords).mockImplementation(
      async (_db, chatId, localDate, level, topicsKey, wordIds) => {
        const key = `${chatId}|${localDate}|${level}|${topicsKey}`;
        cache.set(key, [...wordIds]);
      },
    );
    vi.mocked(getSentWordIds).mockImplementation(async () => new Set(sent));
    vi.mocked(markWordsSent).mockImplementation(async (_db, _chatId, words) => {
      for (const w of words) sent.add(w.id);
    });

    const env = { DB: {} } as Env;
    const topicA = { ...chat, topics: ["ai"] as TopicSelection };
    const topicB = { ...chat, topics: ["nature"] as TopicSelection };

    await sendDigest(env, tg as never, topicA, { markSentDate: false });
    const wordsA = cache.get("1|2026-12-26|B2|ai")!;
    expect(wordsA).toHaveLength(3);

    await sendDigest(env, tg as never, topicB, { markSentDate: false });
    const wordsB = cache.get("1|2026-12-26|B2|nature")!;
    expect(wordsB).toHaveLength(3);
    expect(wordsB).not.toEqual(wordsA);

    const backToA = await buildDigestMessage(env, topicA);
    expect(backToA.fromCache).toBe(true);
    expect(backToA.wordIds.map((w) => w.id)).toEqual(wordsA);

    expect(markWordsSent).toHaveBeenCalledTimes(2);
  });

  it("multi-topic selection uses canonical key and restores on switch-back", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T06:00:00Z"));
    vi.mocked(fetchWeather).mockResolvedValue(weather);
    vi.spyOn(Math, "random").mockReturnValue(0);

    const cache = new Map<string, string[]>();
    const sent = new Set<string>();

    vi.mocked(getDailyWords).mockImplementation(
      async (_db, chatId, localDate, level, topicsKey) => {
        const key = `${chatId}|${localDate}|${level}|${topicsKey}`;
        return cache.get(key) ?? null;
      },
    );
    vi.mocked(upsertDailyWords).mockImplementation(
      async (_db, chatId, localDate, level, topicsKey, wordIds) => {
        const key = `${chatId}|${localDate}|${level}|${topicsKey}`;
        cache.set(key, [...wordIds]);
      },
    );
    vi.mocked(getSentWordIds).mockImplementation(async () => new Set(sent));
    vi.mocked(markWordsSent).mockImplementation(async (_db, _chatId, words) => {
      for (const w of words) sent.add(w.id);
    });

    const env = { DB: {} } as Env;
    const multi = {
      ...chat,
      topics: ["tech", "ai"] as TopicSelection,
    };
    const key = serializeTopics(multi.topics);
    expect(key).toBe("ai,tech");

    await sendDigest(env, tg as never, multi, { markSentDate: false });
    const wordsMulti = cache.get(`1|2026-12-26|B2|${key}`)!;
    expect(wordsMulti).toHaveLength(3);

    // Words must come from the selected topics only
    for (const id of wordsMulti) {
      const w = VOCAB_DATASET.find((x) => x.id === id)!;
      expect(["ai", "tech"]).toContain(w.topic);
    }

    await sendDigest(
      env,
      tg as never,
      { ...chat, topics: ["nature"] },
      { markSentDate: false },
    );

    const back = await buildDigestMessage(env, multi);
    expect(back.fromCache).toBe(true);
    expect(back.wordIds.map((w) => w.id)).toEqual(wordsMulti);
  });

  it("next local_date picks 3 new words", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T06:00:00Z"));
    vi.mocked(fetchWeather).mockResolvedValue(weather);
    vi.spyOn(Math, "random").mockReturnValue(0);

    const cache = new Map<string, string[]>();
    const sent = new Set<string>();

    vi.mocked(getDailyWords).mockImplementation(
      async (_db, chatId, localDate, level, topicsKey) => {
        const key = `${chatId}|${localDate}|${level}|${topicsKey}`;
        return cache.get(key) ?? null;
      },
    );
    vi.mocked(upsertDailyWords).mockImplementation(
      async (_db, chatId, localDate, level, topicsKey, wordIds) => {
        const key = `${chatId}|${localDate}|${level}|${topicsKey}`;
        cache.set(key, [...wordIds]);
      },
    );
    vi.mocked(getSentWordIds).mockImplementation(async () => new Set(sent));
    vi.mocked(markWordsSent).mockImplementation(async (_db, _chatId, words) => {
      for (const w of words) sent.add(w.id);
    });

    const env = { DB: {} } as Env;
    const aiChat = { ...chat, topics: ["ai"] as TopicSelection };

    await sendDigest(env, tg as never, aiChat, { markSentDate: false });
    const day1 = cache.get("1|2026-12-26|B2|ai")!;

    vi.setSystemTime(new Date("2026-12-27T06:00:00Z"));
    await sendDigest(env, tg as never, aiChat, { markSentDate: false });
    const day2 = cache.get("1|2026-12-27|B2|ai")!;

    expect(day2).toHaveLength(3);
    expect(day2).not.toEqual(day1);
    expect(markWordsSent).toHaveBeenCalledTimes(2);
  });
});

describe("refresh_words_every_time = true", () => {
  it("repeated /now on same date returns 3 fresh words each time", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T06:00:00Z"));
    vi.mocked(fetchWeather).mockResolvedValue(weather);

    const cache = new Map<string, string[]>();
    const sent = new Set<string>();
    let randomCalls = 0;
    vi.spyOn(Math, "random").mockImplementation(() => {
      randomCalls += 1;
      return randomCalls % 2 === 1 ? 0 : 0.5;
    });

    vi.mocked(getDailyWords).mockImplementation(
      async (_db, chatId, localDate, level, topicsKey) => {
        const key = `${chatId}|${localDate}|${level}|${topicsKey}`;
        return cache.get(key) ?? null;
      },
    );
    vi.mocked(upsertDailyWords).mockImplementation(
      async (_db, chatId, localDate, level, topicsKey, wordIds) => {
        const key = `${chatId}|${localDate}|${level}|${topicsKey}`;
        cache.set(key, [...wordIds]);
      },
    );
    vi.mocked(getSentWordIds).mockImplementation(async () => new Set(sent));
    vi.mocked(markWordsSent).mockImplementation(async (_db, _chatId, words) => {
      for (const w of words) sent.add(w.id);
    });

    const env = { DB: {} } as Env;
    const tg = {
      sendMessage: vi.fn().mockResolvedValue({ message_id: 1 }),
    };
    const everyTime = {
      ...chat,
      topics: ["ai"] as TopicSelection,
      refresh_words_every_time: true,
    };

    await sendDigest(env, tg as never, everyTime, { markSentDate: false });
    const first = cache.get("1|2026-12-26|B2|ai")!;

    await sendDigest(env, tg as never, everyTime, { markSentDate: false });
    const second = cache.get("1|2026-12-26|B2|ai")!;

    expect(getDailyWords).not.toHaveBeenCalled();
    expect(markWordsSent).toHaveBeenCalledTimes(2);
    expect(upsertDailyWords).toHaveBeenCalledTimes(2);
    expect(second).toHaveLength(3);
    expect(second).not.toEqual(first);
  });
});
