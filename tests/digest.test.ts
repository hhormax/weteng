import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatSettings } from "../src/types";
import type { WeatherSnapshot } from "../src/types";

vi.mock("../src/weather/open-meteo", () => ({
  fetchWeather: vi.fn(),
}));

vi.mock("../src/db/chats", () => ({
  getSentWordIds: vi.fn(),
  clearSentWords: vi.fn(),
  markWordsSent: vi.fn(),
  updateChat: vi.fn(),
}));

import { buildDigestMessage } from "../src/digest";
import { fetchWeather } from "../src/weather/open-meteo";
import { getSentWordIds } from "../src/db/chats";

const chat: ChatSettings = {
  chat_id: 1,
  city_name: "Minsk",
  country: "Belarus",
  latitude: 53.9,
  longitude: 27.5667,
  timezone: "Europe/Minsk",
  level: "B2",
  topic: "all",
  show_examples: true,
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

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("buildDigestMessage header", () => {
  it("starts with bold DD.MM.YYYY date only — ISO kept for last_sent_date", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T06:00:00Z"));

    vi.mocked(fetchWeather).mockResolvedValue(weather);
    vi.mocked(getSentWordIds).mockResolvedValue(new Set());

    const env = { DB: {} } as Env;
    const { text, localDate } = await buildDigestMessage(env, chat);

    expect(localDate).toBe("2026-12-26");
    expect(text.split("\n")[0]).toBe("*26.12.2026*");
    expect(text).not.toContain("*2026-12-26*");
    expect(text).not.toContain("☀️");
    expect(text).not.toContain("Утренний дайджест");
  });
});
