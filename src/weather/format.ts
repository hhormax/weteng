import type { WeatherSnapshot } from "../types";

export function formatWeatherBlock(w: WeatherSnapshot): string {
  const location = w.country
    ? `${w.cityName}, ${w.country}`
    : w.cityName;

  const parts = [
    `🌤 *Погода — ${escapeMd(location)}*`,
    `${w.conditionEmoji} ${escapeMd(w.conditionText)}`,
    `Сейчас: *${w.currentTemp}°C* (ощущается как ${w.feelsLike}°C)`,
  ];

  const periods: string[] = [];
  if (w.morningTemp !== null) periods.push(`утро ${w.morningTemp}°`);
  if (w.dayTemp !== null) periods.push(`день ${w.dayTemp}°`);
  if (w.eveningTemp !== null) periods.push(`вечер ${w.eveningTemp}°`);

  if (periods.length > 0) {
    parts.push(periods.join(" · "));
  }

  parts.push(`Мин/макс: ${w.minTemp}° / ${w.maxTemp}°`);
  parts.push(`🌧 Осадки: ${w.precipProbability}%`);
  parts.push(`💨 Ветер: ${w.windSpeed} м/с`);

  return parts.join("\n");
}

function escapeMd(text: string): string {
  return text.replace(/([_*`\[])/g, "\\$1");
}
