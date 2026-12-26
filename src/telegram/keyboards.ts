import type { ChatSettings, EnglishLevel } from "../types";
import { LEVELS, TIME_PRESETS } from "../types";
import type { InlineKeyboardMarkup, ReplyKeyboardMarkup } from "./api";

/** Persistent bottom-menu button labels (exact match for routing). */
export const REPLY_BTN_SETTINGS = "⚙️ Настройки";
export const REPLY_BTN_NOW = "📬 Прислать сейчас";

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
        { text: "📚 Уровень", callback_data: "set:level" },
      ],
      [
        { text: "⏰ Время", callback_data: "set:time" },
        { text: pauseLabel, callback_data: "set:toggle_pause" },
      ],
      [{ text: "📬 Прислать сейчас", callback_data: "cmd:now" }],
    ],
  };
}

export function levelKeyboard(current: EnglishLevel): InlineKeyboardMarkup {
  const row1 = LEVELS.slice(0, 3).map((l) => ({
    text: l === current ? `✅ ${l}` : l,
    callback_data: `level:${l}`,
  }));
  const row2 = LEVELS.slice(3).map((l) => ({
    text: l === current ? `✅ ${l}` : l === "Mix" ? "Mix (все)" : l,
    callback_data: `level:${l}`,
  }));
  return {
    inline_keyboard: [
      row1,
      row2,
      [{ text: "« Назад", callback_data: "menu:settings" }],
    ],
  };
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
