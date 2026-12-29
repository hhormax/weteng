import { wordsRefreshButtonLabel } from "../messages/ru";
import type { ChatSettings, EnglishLevel, TopicSelection } from "../types";
import {
  LEVELS,
  TIME_PRESETS,
  TOPIC_LABELS,
  TOPIC_TAGS,
  formatLevelLabel,
  isAllTopics,
} from "../types";
import type { InlineKeyboardMarkup, ReplyKeyboardMarkup } from "./api";

/** Persistent bottom-menu button labels (exact match for routing). */
export const REPLY_BTN_SETTINGS = "⚙️ Настройки";
export const REPLY_BTN_NOW = "⚡ Обновить";
/** Legacy ReplyKeyboard label — still accepted so cached chats keep working. */
export const REPLY_BTN_NOW_LEGACY = "📬 Прислать сейчас";

export function mainMenuKeyboard(): ReplyKeyboardMarkup {
  return {
    keyboard: [
      [
        { text: REPLY_BTN_SETTINGS },
        { text: REPLY_BTN_NOW },
      ],
    ],
    resize_keyboard: true,
    is_persistent: true,
  };
}

export function settingsKeyboard(chat: ChatSettings): InlineKeyboardMarkup {
  const pauseLabel = chat.paused ? "▶️ Возобновить" : "⏸ Пауза";
  return {
    inline_keyboard: [
      [
        { text: "🏙 Город", callback_data: "set:city" },
        { text: "📚 Язык", callback_data: "set:lang" },
      ],
      [
        { text: "⏰ Время", callback_data: "set:time" },
        { text: pauseLabel, callback_data: "set:toggle_pause" },
      ],
      [{ text: "📬 Прислать сейчас", callback_data: "cmd:now" }],
    ],
  };
}

export function languageKeyboard(chat: ChatSettings): InlineKeyboardMarkup {
  const examplesBtn = chat.show_examples
    ? "💬 Примеры: вкл"
    : "💬 Примеры: выкл";
  const refreshBtn = wordsRefreshButtonLabel(chat.refresh_words_every_time);
  return {
    inline_keyboard: [
      [
        { text: "📊 Уровень", callback_data: "lang:level" },
        { text: "🗂 Тема", callback_data: "lang:topic" },
      ],
      [{ text: examplesBtn, callback_data: "lang:toggle_examples" }],
      [{ text: refreshBtn, callback_data: "lang:toggle_refresh_words" }],
      [{ text: "« Назад", callback_data: "menu:settings" }],
    ],
  };
}

export function levelKeyboard(current: EnglishLevel): InlineKeyboardMarkup {
  const row1 = LEVELS.slice(0, 3).map((l) => ({
    text: l === current ? `✅ ${formatLevelLabel(l)}` : formatLevelLabel(l),
    callback_data: `level:${l}`,
  }));
  const row2 = LEVELS.slice(3).map((l) => ({
    text: l === current ? `✅ ${formatLevelLabel(l)}` : formatLevelLabel(l),
    callback_data: `level:${l}`,
  }));
  return {
    inline_keyboard: [
      row1,
      row2,
      [{ text: "« Назад", callback_data: "menu:language" }],
    ],
  };
}

/** Multi-select checklist: ✅ included, ⬜ excluded. */
export function topicKeyboard(selected: TopicSelection): InlineKeyboardMarkup {
  const set = new Set(selected);
  const rows: InlineKeyboardMarkup["inline_keyboard"] = [];
  for (const topic of TOPIC_TAGS) {
    const mark = set.has(topic) ? "✅" : "⬜";
    rows.push([
      {
        text: `${mark} ${TOPIC_LABELS[topic]}`,
        callback_data: `topic:toggle:${topic}`,
      },
    ]);
  }
  const allLabel = isAllTopics(selected) ? "✅ Все" : "Все";
  rows.push([
    { text: allLabel, callback_data: "topic:all" },
    { text: "« Назад", callback_data: "menu:language" },
  ]);
  return { inline_keyboard: rows };
}

export function timeKeyboard(current: string): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup["inline_keyboard"] = [];
  for (let i = 0; i < TIME_PRESETS.length; i += 3) {
    rows.push(
      TIME_PRESETS.slice(i, i + 3).map((t) => ({
        text: t === current ? `✅ ${t}` : t,
        callback_data: `time:${t}`,
      })),
    );
  }
  rows.push([
    { text: "✏️ Своё время HH:MM", callback_data: "time:custom" },
  ]);
  rows.push([{ text: "« Назад", callback_data: "menu:settings" }]);
  return { inline_keyboard: rows };
}

export function cityKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: "📍 Минск", callback_data: "city:minsk" }],
      [{ text: "✏️ Ввести другой город", callback_data: "city:custom" }],
      [{ text: "« Назад", callback_data: "menu:settings" }],
    ],
  };
}
