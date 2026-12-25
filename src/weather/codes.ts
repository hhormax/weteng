export interface WeatherCondition {
  text: string;
  emoji: string;
}

/** WMO weather interpretation codes → Russian label + emoji */
export function conditionFromCode(code: number): WeatherCondition {
  if (code === 0) return { text: "ясно", emoji: "☀️" };
  if (code === 1) return { text: "преимущественно ясно", emoji: "🌤️" };
  if (code === 2) return { text: "переменная облачность", emoji: "⛅" };
  if (code === 3) return { text: "пасмурно", emoji: "☁️" };
  if (code === 45 || code === 48) return { text: "туман", emoji: "🌫️" };
  if (code === 51 || code === 53 || code === 55)
    return { text: "морось", emoji: "🌦️" };
  if (code === 56 || code === 57)
    return { text: "изморозь", emoji: "🌧️" };
  if (code === 61 || code === 63 || code === 65)
    return { text: "дождь", emoji: "🌧️" };
  if (code === 66 || code === 67)
    return { text: "ледяной дождь", emoji: "🌨️" };
  if (code === 71 || code === 73 || code === 75)
    return { text: "снег", emoji: "❄️" };
  if (code === 77) return { text: "снежные зёрна", emoji: "❄️" };
  if (code === 80 || code === 81 || code === 82)
    return { text: "ливень", emoji: "⛈️" };
  if (code === 85 || code === 86)
    return { text: "снегопад", emoji: "🌨️" };
  if (code === 95) return { text: "гроза", emoji: "⛈️" };
  if (code === 96 || code === 99)
    return { text: "гроза с градом", emoji: "🌩️" };
  return { text: "переменная погода", emoji: "🌡️" };
}
