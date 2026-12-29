import { ensureChat, updateChat } from "../db/chats";
import { sendDigest } from "../digest";
import {
  askCityText,
  askCustomTimeText,
  cityNotFoundText,
  helpText,
  invalidTimeText,
  languageMenuText,
  settingsMenuText,
  topicMenuText,
} from "../messages/ru";
import { parseHhMm } from "../schedule/time";
import {
  DEFAULT_CITY,
  LEVELS,
  TIME_PRESETS,
  TOPIC_LABELS,
  TOPIC_TAGS,
  allTopicsSelected,
  formatLevelLabel,
  formatTopicsFullLabel,
  toggleTopicSelection,
  type AwaitingInput,
  type EnglishLevel,
  type VocabTopicTag,
} from "../types";
import { geocodeCity } from "../weather/open-meteo";
import {
  ensureBotCommands,
  TelegramClient,
  type TelegramCallbackQuery,
  type TelegramMessage,
  type TelegramUpdate,
} from "./api";
import {
  cityKeyboard,
  languageKeyboard,
  levelKeyboard,
  REPLY_BTN_NOW,
  REPLY_BTN_NOW_LEGACY,
  REPLY_BTN_SETTINGS,
  settingsKeyboard,
  timeKeyboard,
  topicKeyboard,
} from "./keyboards";

export type ReplyButtonAction = "settings" | "now";

export type TextAction =
  | { type: "command"; cmd: string }
  | { type: "reply_button"; action: ReplyButtonAction }
  | { type: "awaiting"; kind: Exclude<AwaitingInput, null> }
  | { type: "fallback" };

export function resolveReplyButton(text: string): ReplyButtonAction | null {
  if (text === REPLY_BTN_SETTINGS) return "settings";
  if (text === REPLY_BTN_NOW || text === REPLY_BTN_NOW_LEGACY) return "now";
  return null;
}

/**
 * Priority: slash commands → persistent reply buttons → awaiting free-text → fallback.
 * Reply buttons always win over pending city/time input so users never get stuck.
 */
export function resolveTextAction(
  text: string,
  awaiting: AwaitingInput,
): TextAction {
  if (text.startsWith("/")) {
    const cmd = parseCommand(text);
    if (cmd) return { type: "command", cmd };
  }

  const button = resolveReplyButton(text);
  if (button) return { type: "reply_button", action: button };

  if (awaiting === "city" || awaiting === "custom_time") {
    return { type: "awaiting", kind: awaiting };
  }

  return { type: "fallback" };
}

export async function handleUpdate(
  env: Env,
  update: TelegramUpdate,
): Promise<void> {
  const tg = new TelegramClient(env.TELEGRAM_BOT_TOKEN);

  if (update.callback_query) {
    await handleCallback(env, tg, update.callback_query);
    return;
  }

  if (update.message) {
    await handleMessage(env, tg, update.message);
  }
}

async function handleMessage(
  env: Env,
  tg: TelegramClient,
  message: TelegramMessage,
): Promise<void> {
  const chatId = message.chat.id;
  const text = (message.text ?? "").trim();
  if (!text) return;

  const chat = await ensureChat(env.DB, chatId);
  const action = resolveTextAction(text, chat.awaiting);

  if (action.type === "command") {
    switch (action.cmd) {
      case "/start": {
        // Native Menu button — best-effort; never fail /start on rate limits.
        await ensureBotCommands(tg);
        await openSettings(env, tg, chatId);
        return;
      }
      case "/settings": {
        await openSettings(env, tg, chatId);
        return;
      }
      case "/now": {
        await sendNow(env, tg, chat);
        return;
      }
      case "/help": {
        await tg.sendMessage(chatId, helpText());
        return;
      }
      default:
        await tg.sendMessage(chatId, "Неизвестная команда. /help");
        return;
    }
  }

  if (action.type === "reply_button") {
    if (action.action === "settings") {
      await openSettings(env, tg, chatId);
      return;
    }
    await sendNow(env, tg, chat);
    return;
  }

  if (action.type === "awaiting" && action.kind === "city") {
    try {
      const geo = await geocodeCity(text);
      if (!geo) {
        await tg.sendMessage(chatId, cityNotFoundText(text), {
          reply_markup: cityKeyboard(),
        });
        return;
      }
      const updated = await updateChat(env.DB, chatId, {
        city: geo,
        awaiting: null,
      });
      await tg.sendMessage(
        chatId,
        `✅ Город: *${geo.name}${geo.country ? `, ${geo.country}` : ""}*\nЧасовой пояс: \`${geo.timezone}\``,
        { reply_markup: settingsKeyboard(updated) },
      );
    } catch (err) {
      console.error("geocode error", err);
      await tg.sendMessage(chatId, "Ошибка поиска города. Попробуй ещё раз.");
    }
    return;
  }

  if (action.type === "awaiting" && action.kind === "custom_time") {
    const parsed = parseHhMm(text);
    if (!parsed) {
      await tg.sendMessage(chatId, invalidTimeText());
      return;
    }
    const hhmm = `${String(parsed.hours).padStart(2, "0")}:${String(parsed.minutes).padStart(2, "0")}`;
    const updated = await updateChat(env.DB, chatId, {
      send_time: hhmm,
      awaiting: null,
    });
    await tg.sendMessage(chatId, `✅ Время отправки: *${hhmm}*`, {
      reply_markup: settingsKeyboard(updated),
    });
    return;
  }

  await tg.sendMessage(
    chatId,
    "Используй /settings для настройки или /now для дайджеста.",
  );
}

async function openSettings(
  env: Env,
  tg: TelegramClient,
  chatId: number,
): Promise<void> {
  const refreshed = await updateChat(env.DB, chatId, { awaiting: null });
  await tg.sendMessage(chatId, settingsMenuText(refreshed), {
    reply_markup: settingsKeyboard(refreshed),
  });
}

async function sendNow(
  env: Env,
  tg: TelegramClient,
  chat: Awaited<ReturnType<typeof ensureChat>>,
): Promise<void> {
  await updateChat(env.DB, chat.chat_id, { awaiting: null });
  await sendDigest(env, tg, chat, { markSentDate: false });
}

async function showLanguageMenu(
  env: Env,
  tg: TelegramClient,
  chatId: number,
  messageId: number | undefined,
): Promise<void> {
  const refreshed = await updateChat(env.DB, chatId, { awaiting: null });
  await editOrSend(
    tg,
    chatId,
    messageId,
    languageMenuText(refreshed),
    languageKeyboard(refreshed),
  );
}

async function handleCallback(
  env: Env,
  tg: TelegramClient,
  cq: TelegramCallbackQuery,
): Promise<void> {
  const chatId = cq.message?.chat.id;
  const messageId = cq.message?.message_id;
  const data = cq.data ?? "";
  if (chatId == null) {
    await tg.answerCallbackQuery(cq.id);
    return;
  }

  const chat = await ensureChat(env.DB, chatId);

  try {
    if (data === "menu:settings") {
      const refreshed = await updateChat(env.DB, chatId, { awaiting: null });
      await editOrSend(
        tg,
        chatId,
        messageId,
        settingsMenuText(refreshed),
        settingsKeyboard(refreshed),
      );
      await tg.answerCallbackQuery(cq.id);
      return;
    }

    if (data === "menu:language" || data === "set:lang") {
      await showLanguageMenu(env, tg, chatId, messageId);
      await tg.answerCallbackQuery(cq.id);
      return;
    }

    if (data === "lang:level") {
      await editOrSend(
        tg,
        chatId,
        messageId,
        `📊 Уровень английского (сейчас *${formatLevelLabel(chat.level)}*):`,
        levelKeyboard(chat.level),
      );
      await tg.answerCallbackQuery(cq.id);
      return;
    }

    if (data === "lang:topic") {
      await editOrSend(
        tg,
        chatId,
        messageId,
        topicMenuText(chat),
        topicKeyboard(chat.topics),
      );
      await tg.answerCallbackQuery(cq.id);
      return;
    }

    if (data === "lang:toggle_examples") {
      const updated = await updateChat(env.DB, chatId, {
        show_examples: !chat.show_examples,
        awaiting: null,
      });
      await editOrSend(
        tg,
        chatId,
        messageId,
        languageMenuText(updated),
        languageKeyboard(updated),
      );
      await tg.answerCallbackQuery(
        cq.id,
        updated.show_examples ? "Примеры: вкл" : "Примеры: выкл",
      );
      return;
    }

    if (data === "lang:toggle_refresh_words") {
      const updated = await updateChat(env.DB, chatId, {
        refresh_words_every_time: !chat.refresh_words_every_time,
        awaiting: null,
      });
      await editOrSend(
        tg,
        chatId,
        messageId,
        languageMenuText(updated),
        languageKeyboard(updated),
      );
      await tg.answerCallbackQuery(
        cq.id,
        updated.refresh_words_every_time
          ? "Слова: каждый раз"
          : "Слова: раз в день",
      );
      return;
    }

    if (data === "set:city") {
      await editOrSend(
        tg,
        chatId,
        messageId,
        "🏙 Выбери город или введи свой:",
        cityKeyboard(),
      );
      await tg.answerCallbackQuery(cq.id);
      return;
    }

    if (data === "set:time") {
      await editOrSend(
        tg,
        chatId,
        messageId,
        `⏰ Время утреннего сообщения (сейчас *${chat.send_time}*, ${chat.timezone}):`,
        timeKeyboard(chat.send_time),
      );
      await tg.answerCallbackQuery(cq.id);
      return;
    }

    if (data === "set:toggle_pause") {
      const updated = await updateChat(env.DB, chatId, {
        paused: !chat.paused,
        awaiting: null,
      });
      await editOrSend(
        tg,
        chatId,
        messageId,
        settingsMenuText(updated),
        settingsKeyboard(updated),
      );
      await tg.answerCallbackQuery(
        cq.id,
        updated.paused ? "Рассылка на паузе" : "Рассылка возобновлена",
      );
      return;
    }

    if (data === "cmd:now") {
      await tg.answerCallbackQuery(cq.id, "Отправляю…");
      await sendDigest(env, tg, chat, { markSentDate: false });
      return;
    }

    if (data === "city:minsk") {
      const updated = await updateChat(env.DB, chatId, {
        city: DEFAULT_CITY,
        awaiting: null,
      });
      await editOrSend(
        tg,
        chatId,
        messageId,
        `✅ Город: *Minsk, Belarus*\nЧасовой пояс: \`Europe/Minsk\``,
        settingsKeyboard(updated),
      );
      await tg.answerCallbackQuery(cq.id, "Минск");
      return;
    }

    if (data === "city:custom") {
      await updateChat(env.DB, chatId, { awaiting: "city" });
      await tg.sendMessage(chatId, askCityText());
      await tg.answerCallbackQuery(cq.id);
      return;
    }

    if (data.startsWith("level:")) {
      const level = data.slice("level:".length) as EnglishLevel;
      if (!LEVELS.includes(level)) {
        await tg.answerCallbackQuery(cq.id, "Неизвестный уровень");
        return;
      }
      const updated = await updateChat(env.DB, chatId, {
        level,
        awaiting: null,
      });
      await editOrSend(
        tg,
        chatId,
        messageId,
        languageMenuText(updated),
        languageKeyboard(updated),
      );
      await tg.answerCallbackQuery(cq.id, formatLevelLabel(level));
      return;
    }

    if (data === "topic:all") {
      const updated = await updateChat(env.DB, chatId, {
        topics: allTopicsSelected(),
        awaiting: null,
      });
      await editOrSend(
        tg,
        chatId,
        messageId,
        topicMenuText(updated),
        topicKeyboard(updated.topics),
      );
      await tg.answerCallbackQuery(cq.id, "Все темы");
      return;
    }

    if (data.startsWith("topic:toggle:")) {
      const tag = data.slice("topic:toggle:".length) as VocabTopicTag;
      if (!(TOPIC_TAGS as readonly string[]).includes(tag)) {
        await tg.answerCallbackQuery(cq.id, "Неизвестная тема");
        return;
      }
      const result = toggleTopicSelection(chat.topics, tag);
      if (!result.ok) {
        await tg.answerCallbackQuery(cq.id, "Нужна хотя бы одна тема");
        return;
      }
      const updated = await updateChat(env.DB, chatId, {
        topics: result.topics,
        awaiting: null,
      });
      await editOrSend(
        tg,
        chatId,
        messageId,
        topicMenuText(updated),
        topicKeyboard(updated.topics),
      );
      const included = result.topics.includes(tag);
      await tg.answerCallbackQuery(
        cq.id,
        included ? TOPIC_LABELS[tag] : `Исключено: ${TOPIC_LABELS[tag]}`,
      );
      return;
    }

    // Legacy single-select callbacks (topic:ai) — treat as toggle for old keyboards.
    if (data.startsWith("topic:")) {
      const tag = data.slice("topic:".length) as VocabTopicTag;
      if (!(TOPIC_TAGS as readonly string[]).includes(tag)) {
        await tg.answerCallbackQuery(cq.id, "Неизвестная тема");
        return;
      }
      const result = toggleTopicSelection(chat.topics, tag);
      if (!result.ok) {
        await tg.answerCallbackQuery(cq.id, "Нужна хотя бы одна тема");
        return;
      }
      const updated = await updateChat(env.DB, chatId, {
        topics: result.topics,
        awaiting: null,
      });
      await editOrSend(
        tg,
        chatId,
        messageId,
        topicMenuText(updated),
        topicKeyboard(updated.topics),
      );
      await tg.answerCallbackQuery(cq.id, formatTopicsFullLabel(updated.topics));
      return;
    }

    if (data === "time:custom") {
      await updateChat(env.DB, chatId, { awaiting: "custom_time" });
      await tg.sendMessage(chatId, askCustomTimeText());
      await tg.answerCallbackQuery(cq.id);
      return;
    }

    if (data.startsWith("time:")) {
      const time = data.slice("time:".length);
      if (!(TIME_PRESETS as readonly string[]).includes(time) && !parseHhMm(time)) {
        await tg.answerCallbackQuery(cq.id, "Неверное время");
        return;
      }
      const updated = await updateChat(env.DB, chatId, {
        send_time: time,
        awaiting: null,
      });
      await editOrSend(
        tg,
        chatId,
        messageId,
        `✅ Время отправки: *${time}*`,
        settingsKeyboard(updated),
      );
      await tg.answerCallbackQuery(cq.id, time);
      return;
    }

    await tg.answerCallbackQuery(cq.id);
  } catch (err) {
    console.error("callback error", err);
    await tg.answerCallbackQuery(cq.id, "Ошибка").catch(() => undefined);
  }
}

async function editOrSend(
  tg: TelegramClient,
  chatId: number,
  messageId: number | undefined,
  text: string,
  reply_markup: ReturnType<typeof settingsKeyboard>,
): Promise<void> {
  if (messageId != null) {
    try {
      await tg.editMessageText(chatId, messageId, text, { reply_markup });
      return;
    } catch {
      // message may be not editable
    }
  }
  await tg.sendMessage(chatId, text, { reply_markup });
}

/** Pure helpers exported for unit tests */
export function parseCommand(text: string): string | null {
  if (!text.startsWith("/")) return null;
  return text.split(/\s+/)[0]!.split("@")[0]!.toLowerCase();
}

export function resolveCallbackAction(data: string): {
  kind: string;
  value?: string;
} {
  if (data.includes(":")) {
    const [kind, ...rest] = data.split(":");
    return { kind: kind!, value: rest.join(":") };
  }
  return { kind: data };
}
