import type { GeoCity, WeatherSnapshot } from "../types";
import { conditionFromCode } from "./codes";

interface GeocodingResult {
  results?: Array<{
    name: string;
    country?: string;
    latitude: number;
    longitude: number;
    timezone?: string;
  }>;
}

interface ForecastResponse {
  timezone: string;
  current: {
    temperature_2m: number;
    apparent_temperature: number;
    weather_code: number;
    wind_speed_10m: number;
    relative_humidity_2m?: number | null;
  };
  daily: {
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
  };
  hourly: {
    time: string[];
    temperature_2m: number[];
  };
}

export async function geocodeCity(query: string): Promise<GeoCity | null> {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", query.trim());
  url.searchParams.set("count", "1");
  url.searchParams.set("language", "ru");
  url.searchParams.set("format", "json");

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Geocoding failed: HTTP ${res.status}`);
  }

  const data = (await res.json()) as GeocodingResult;
  const hit = data.results?.[0];
  if (!hit) return null;

  return {
    name: hit.name,
    country: hit.country ?? "",
    latitude: hit.latitude,
    longitude: hit.longitude,
    timezone: hit.timezone ?? "UTC",
  };
}

export async function fetchWeather(
  city: Pick<GeoCity, "name" | "country" | "latitude" | "longitude" | "timezone">,
): Promise<WeatherSnapshot> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(city.latitude));
  url.searchParams.set("longitude", String(city.longitude));
  url.searchParams.set("timezone", city.timezone);
  url.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m",
  );
  url.searchParams.set(
    "daily",
    "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
  );
  url.searchParams.set("hourly", "temperature_2m");
  url.searchParams.set("forecast_days", "1");
  url.searchParams.set("wind_speed_unit", "ms");

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Weather failed: HTTP ${res.status}`);
  }

  const data = (await res.json()) as ForecastResponse;
  const condition = conditionFromCode(data.current.weather_code);

  const morningTemp = hourTemp(data.hourly, 8);
  const dayTemp = hourTemp(data.hourly, 14);
  const eveningTemp = hourTemp(data.hourly, 20);

  return {
    cityName: city.name,
    country: city.country,
    timezone: data.timezone || city.timezone,
    conditionCode: data.current.weather_code,
    conditionText: condition.text,
    conditionEmoji: condition.emoji,
    currentTemp: Math.round(data.current.temperature_2m),
    feelsLike: Math.round(data.current.apparent_temperature),
    morningTemp: morningTemp === null ? null : Math.round(morningTemp),
    dayTemp: dayTemp === null ? null : Math.round(dayTemp),
    eveningTemp: eveningTemp === null ? null : Math.round(eveningTemp),
    minTemp: Math.round(data.daily.temperature_2m_min[0] ?? data.current.temperature_2m),
    maxTemp: Math.round(data.daily.temperature_2m_max[0] ?? data.current.temperature_2m),
    precipProbability: Math.round(data.daily.precipitation_probability_max[0] ?? 0),
    windSpeed: Math.round(data.current.wind_speed_10m * 10) / 10,
    humidity:
      data.current.relative_humidity_2m == null
        ? null
        : Math.round(data.current.relative_humidity_2m),
  };
}

function hourTemp(
  hourly: { time: string[]; temperature_2m: number[] },
  hour: number,
): number | null {
  const idx = hourly.time.findIndex((t) => {
    const h = Number(t.slice(11, 13));
    return h === hour;
  });
  if (idx < 0) return null;
  return hourly.temperature_2m[idx] ?? null;
}
