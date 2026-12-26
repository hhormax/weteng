import { afterEach, describe, expect, it, vi } from "vitest";
import { conditionFromCode } from "../src/weather/codes";
import { formatWeatherBlock } from "../src/weather/format";
import { fetchWeather } from "../src/weather/open-meteo";
import type { WeatherSnapshot } from "../src/types";

describe("conditionFromCode", () => {
  it("maps clear and rain", () => {
    expect(conditionFromCode(0)).toEqual({ text: "ясно", emoji: "☀️" });
    expect(conditionFromCode(61).emoji).toBe("🌧️");
    expect(conditionFromCode(95).text).toBe("гроза");
  });
});

describe("formatWeatherBlock", () => {
  const sample: WeatherSnapshot = {
    cityName: "Minsk",
    country: "Belarus",
    timezone: "Europe/Minsk",
    conditionCode: 3,
    conditionText: "пасмурно",
    conditionEmoji: "☁️",
    currentTemp: 3,
    feelsLike: 1,
    morningTemp: 3,
    dayTemp: 3,
    eveningTemp: 2,
    minTemp: 1,
    maxTemp: 3,
    precipProbability: 0,
    windSpeed: 2,
    humidity: 82,
  };

  it("matches the clean digest layout", () => {
    expect(formatWeatherBlock(sample)).toBe(
      [
        "☁️ *Minsk* · пасмурно, *3°C*",
        "Утро 3° · День 3° · Вечер 2°",
        "Осадки 0%",
        "Ветер 2 м/с",
        "Влажность 82%",
      ].join("\n"),
    );
  });

  it("omits country, feels-like, and precip/wind emojis", () => {
    const text = formatWeatherBlock(sample);
    expect(text).not.toContain("Belarus");
    expect(text).not.toContain("Погода");
    expect(text).not.toContain("ощущается");
    expect(text).not.toContain("🌧");
    expect(text).not.toContain("💨");
    expect(text).not.toContain("🌤");
  });

  it("escapes Markdown special chars in city and condition", () => {
    const text = formatWeatherBlock({
      ...sample,
      cityName: "Foo_Bar",
      conditionText: "ясно *очень*",
    });
    expect(text).toContain("*Foo\\_Bar*");
    expect(text).toContain("ясно \\*очень\\*");
  });

  it("works without period temps", () => {
    const text = formatWeatherBlock({
      ...sample,
      morningTemp: null,
      dayTemp: null,
      eveningTemp: null,
    });
    expect(text).not.toContain("Мин/макс");
    expect(text).not.toContain("Утро");
    expect(text).not.toContain("День");
    expect(text).not.toContain("Вечер");
    expect(text).toContain("Осадки 0%");
  });

  it("omits humidity line when missing", () => {
    const text = formatWeatherBlock({ ...sample, humidity: null });
    expect(text).not.toContain("Влажность");
  });
});

describe("fetchWeather", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requests humidity and maps the forecast into a snapshot", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        timezone: "Europe/Minsk",
        current: {
          temperature_2m: 3.2,
          apparent_temperature: 1.1,
          weather_code: 3,
          wind_speed_10m: 2.4,
          relative_humidity_2m: 82.4,
        },
        daily: {
          temperature_2m_max: [3.4],
          temperature_2m_min: [1.1],
          precipitation_probability_max: [0],
        },
        hourly: {
          time: [
            "2026-12-26T08:00",
            "2026-12-26T14:00",
            "2026-12-26T20:00",
          ],
          temperature_2m: [3.1, 3.4, 2.2],
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const snapshot = await fetchWeather({
      name: "Minsk",
      country: "Belarus",
      latitude: 53.9,
      longitude: 27.5667,
      timezone: "Europe/Minsk",
    });

    const calledUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(calledUrl.origin + calledUrl.pathname).toBe(
      "https://api.open-meteo.com/v1/forecast",
    );
    expect(calledUrl.searchParams.get("current")).toContain(
      "relative_humidity_2m",
    );

    expect(snapshot).toMatchObject({
      cityName: "Minsk",
      country: "Belarus",
      timezone: "Europe/Minsk",
      conditionCode: 3,
      conditionText: "пасмурно",
      conditionEmoji: "☁️",
      currentTemp: 3,
      feelsLike: 1,
      morningTemp: 3,
      dayTemp: 3,
      eveningTemp: 2,
      minTemp: 1,
      maxTemp: 3,
      precipProbability: 0,
      windSpeed: 2.4,
      humidity: 82,
    });
  });

  it("sets humidity to null when Open-Meteo omits it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          timezone: "Europe/Minsk",
          current: {
            temperature_2m: 3,
            apparent_temperature: 1,
            weather_code: 3,
            wind_speed_10m: 2,
          },
          daily: {
            temperature_2m_max: [3],
            temperature_2m_min: [1],
            precipitation_probability_max: [0],
          },
          hourly: { time: [], temperature_2m: [] },
        }),
      }),
    );

    const snapshot = await fetchWeather({
      name: "Minsk",
      country: "Belarus",
      latitude: 53.9,
      longitude: 27.5667,
      timezone: "Europe/Minsk",
    });

    expect(snapshot.humidity).toBeNull();
  });
});
