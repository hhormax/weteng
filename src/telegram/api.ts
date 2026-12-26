import { mainMenuKeyboard } from "./keyboards";

export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

export interface KeyboardButton {
  text: string;
}

export interface ReplyKeyboardMarkup {
  keyboard: KeyboardButton[][];
  resize_keyboard?: boolean;
  is_persistent?: boolean;
  one_time_keyboard?: boolean;
  selective?: boolean;
  input_field_placeholder?: string;
}

export type ReplyMarkup = InlineKeyboardMarkup | ReplyKeyboardMarkup;

export function isInlineKeyboard(
  markup: ReplyMarkup,
): markup is InlineKeyboardMarkup {
  return "inline_keyboard" in markup;
}

/** Attach persistent bottom menu unless an explicit reply_markup was provided. */
export function resolveSendReplyMarkup(
  reply_markup?: ReplyMarkup,
): ReplyMarkup {
  return reply_markup ?? mainMenuKeyboard();
}

export interface BotCommand {
  command: string;
  description: string;
}

/** Native Telegram Menu button commands (Bot API setMyCommands). */
export const BOT_COMMANDS: BotCommand[] = [
  { command: "settings", description: "Настройки бота" },
  { command: "now", description: "Прислать дайджест сейчас" },
  { command: "start", description: "Перезапустить бота" },
  { command: "help", description: "Справка" },
];

export interface TelegramUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  username?: string;
}

export interface TelegramChat {
  id: number;
  type: string;
}

export interface TelegramMessage {
  message_id: number;
  chat: TelegramChat;
  from?: TelegramUser;
  text?: string;
  date: number;
}

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

interface TelegramResponse<T> {
  ok: boolean;
  description?: string;
  result?: T;
}

export class TelegramClient {
  constructor(private readonly token: string) {}

  private url(method: string): string {
    return `https://api.telegram.org/bot${this.token}/${method}`;
  }

  async call<T>(method: string, body: Record<string, unknown>): Promise<T> {
    const res = await fetch(this.url(method), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as TelegramResponse<T>;
    if (!data.ok) {
      throw new Error(`Telegram ${method}: ${data.description ?? res.status}`);
    }
    return data.result as T;
  }

  sendMessage(
    chatId: number,
    text: string,
    extra: {
      reply_markup?: ReplyMarkup;
      parse_mode?: "Markdown" | "HTML";
      disable_web_page_preview?: boolean;
    } = {},
  ) {
    return this.call("sendMessage", {
      chat_id: chatId,
      text,
      parse_mode: extra.parse_mode ?? "Markdown",
      disable_web_page_preview: extra.disable_web_page_preview ?? true,
      reply_markup: resolveSendReplyMarkup(extra.reply_markup),
    });
  }

  editMessageText(
    chatId: number,
    messageId: number,
    text: string,
    extra: { reply_markup?: InlineKeyboardMarkup; parse_mode?: "Markdown" } = {},
  ) {
    return this.call("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: extra.parse_mode ?? "Markdown",
      reply_markup: extra.reply_markup,
      disable_web_page_preview: true,
    });
  }

  answerCallbackQuery(callbackQueryId: string, text?: string) {
    return this.call("answerCallbackQuery", {
      callback_query_id: callbackQueryId,
      text,
      show_alert: false,
    });
  }

  setMyCommands(commands: BotCommand[] = BOT_COMMANDS) {
    return this.call<boolean>("setMyCommands", { commands });
  }
}

/** Idempotent setMyCommands — never throws (rate limits / transient API errors). */
export async function ensureBotCommands(tg: TelegramClient): Promise<boolean> {
  try {
    await tg.setMyCommands(BOT_COMMANDS);
    return true;
  } catch (err) {
    console.error(
      JSON.stringify({
        msg: "setMyCommands_failed",
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return false;
  }
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) {
    out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return out === 0;
}
