import type { WeatherSnapshot } from "../types";

export function formatWeatherBlock(w: WeatherSnapshot): string {
  const parts = [
    `${w.conditionEmoji} *${escapeMd(w.cityName)}* · ${escapeMd(w.conditionText)}, *${w.currentTemp}°C*`,
  ];

  const periods: string[] = [];
  if (w.morningTemp !== null) periods.push(`Утро ${w.morningTemp}°`);
  if (w.dayTemp !== null) periods.push(`День ${w.dayTemp}°`);
  if (w.eveningTemp !== null) periods.push(`Вечер ${w.eveningTemp}°`);

  if (periods.length > 0) {
    parts.push(periods.join(" · "));
  }

  parts.push(`Мин/макс ${w.minTemp}°…${w.maxTemp}°`);
  parts.push(`Осадки ${w.precipProbability}%`);
  parts.push(`Ветер ${w.windSpeed} м/с`);

  if (w.humidity !== null) {
    parts.push(`Влажность ${w.humidity}%`);
  }

  return parts.join("\n");
}

function escapeMd(text: string): string {
  return text.replace(/([_*`\[])/g, "\\$1");
}
