import { describe, expect, it } from "vitest";
import { conditionFromCode } from "../src/weather/codes";
import { formatWeatherBlock } from "../src/weather/format";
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
  };

  it("includes city, condition, temps, precip and wind", () => {
    const text = formatWeatherBlock(sample);
    expect(text).toContain("Minsk");
    expect(text).toContain("Belarus");
    expect(text).toContain("переменная облачность");
    expect(text).toContain("5°C");
    expect(text).toContain("2°C");
    expect(text).toContain("утро 1°");
    expect(text).toContain("день 6°");
    expect(text).toContain("вечер 3°");
    expect(text).toContain("0° / 7°");
    expect(text).toContain("40%");
    expect(text).toContain("3.5 м/с");
  });

  it("works without period temps", () => {
    const text = formatWeatherBlock({
      ...sample,
      morningTemp: null,
      dayTemp: null,
      eveningTemp: null,
    });
    expect(text).toContain("Мин/макс");
    expect(text).not.toContain("утро");
  });
});
