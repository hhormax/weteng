import type { ChatSettings } from "../types";
import {
  formatLanguageSummary,
  formatLevelLabel,
  formatTopicsFullLabel,
} from "../types";

export function examplesLabel(on: boolean): string {
  return on ? "вкл" : "выкл";
}

/** Compact label for settings summary / language menu body. */
export function wordsRefreshLabel(everyTime: boolean): string {
  return everyTime ? "каждый раз" : "раз в день";
}

/** Inline button label for the language submenu toggle. */
export function wordsRefreshButtonLabel(everyTime: boolean): string {
  return everyTime ? "🔄 Слова: каждый раз" : "🔄 Слова: раз в день";
}

export function settingsSummary(chat: ChatSettings): string {
  const status = chat.paused ? "⏸ на паузе" : "✅ активна";
  const loc = chat.country
    ? `${chat.city_name}, ${chat.country}`
    : chat.city_name;
  return [
    `🏙 Город: *${escape(loc)}*`,
    `🗺 Часовой пояс: \`${chat.timezone}\``,
    `📚 Язык: *${escape(formatLanguageSummary(chat.level, chat.topics))}* · примеры ${examplesLabel(chat.show_examples)} · слова ${wordsRefreshLabel(chat.refresh_words_every_time)}`,
    `⏰ Время: *${chat.send_time}* (местное)`,
    `Статус: ${status}`,
  ].join("\n");
}

export function settingsMenuText(chat: ChatSettings): string {
  return ["⚙️ *Настройки*", "", settingsSummary(chat)].join("\n");
}

export function languageMenuText(chat: ChatSettings): string {
  return [
    "📚 *Язык*",
    "",
    `📊 Уровень: *${escape(formatLevelLabel(chat.level))}*`,
    `🗂 Тема: *${escape(formatTopicsFullLabel(chat.topics))}*`,
    `💬 Примеры: *${examplesLabel(chat.show_examples)}*`,
    `🔄 Слова: *${escape(wordsRefreshLabel(chat.refresh_words_every_time))}*`,
    "",
    "Выбери, что настроить:",
  ].join("\n");
}

export function topicMenuText(chat: ChatSettings): string {
  return [
    "🗂 *Темы слов*",
    "",
    `Сейчас: *${escape(formatTopicsFullLabel(chat.topics))}*`,
    "",
    "Отметь темы, из которых брать слова:",
  ].join("\n");
}

export function helpText(): string {
  return [
    "/start — начать и открыть настройки",
    "/settings — город, язык, время, пауза",
    "/now — прислать дайджест прямо сейчас",
    "/help — эта справка",
  ].join("\n");
}

export function askCityText(): string {
  return "🏙 Напиши название города (например: `Москва` или `Warsaw`).";
}

export function askCustomTimeText(): string {
  return "⏰ Напиши время в формате `HH:MM` (например: `07:45`). Время — в часовом поясе выбранного города.";
}

export function cityNotFoundText(query: string): string {
  return `Не нашёл город «${escape(query)}». Попробуй другое написание или нажми кнопку «Минск».`;
}

export function invalidTimeText(): string {
  return "Не понял время. Формат: `HH:MM`, например `08:30`.";
}

function escape(text: string): string {
  return text.replace(/([_*`\[])/g, "\\$1");
}
