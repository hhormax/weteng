import {
  clearSentWords,
  getSentWordIds,
  markWordsSent,
  updateChat,
} from "./db/chats";
import { formatVocabBlock, selectVocabulary } from "./vocab/select";
import { fetchWeather } from "./weather/open-meteo";
import { formatWeatherBlock } from "./weather/format";
import { formatDisplayDate, getLocalParts } from "./schedule/time";
import type { ChatSettings } from "./types";
import type { TelegramClient } from "./telegram/api";

export async function buildDigestMessage(
  env: Env,
  chat: ChatSettings,
): Promise<{
  text: string;
  wordIds: Array<{ id: string; level: string }>;
  localDate: string;
}> {
  const weather = await fetchWeather({
    name: chat.city_name,
    country: chat.country,
    latitude: chat.latitude,
    longitude: chat.longitude,
    timezone: chat.timezone,
  });

  const filter = { level: chat.level, topic: chat.topic };
  let sentIds = await getSentWordIds(env.DB, chat.chat_id, chat.level);
  let { words, exhausted, pool } = selectVocabulary(filter, sentIds, 3);

  if (exhausted) {
    await clearSentWords(
      env.DB,
      chat.chat_id,
      chat.level,
      pool.map((w) => w.id),
    );
    sentIds = new Set();
    ({ words } = selectVocabulary(filter, sentIds, 3));
  }

  const localDate = getLocalParts(new Date(), chat.timezone).date;
  const header = `*${formatDisplayDate(localDate)}*`;
  const text = [
    header,
    "",
    formatWeatherBlock(weather),
    "",
    formatVocabBlock(words, chat.topic, chat.show_examples),
  ].join("\n");

  return {
    text,
    wordIds: words.map((w) => ({ id: w.id, level: w.level })),
    localDate,
  };
}

export async function sendDigest(
  env: Env,
  tg: TelegramClient,
  chat: ChatSettings,
  opts: { markSentDate: boolean } = { markSentDate: true },
): Promise<void> {
  const digest = await buildDigestMessage(env, chat);
  await tg.sendMessage(chat.chat_id, digest.text);
  await markWordsSent(env.DB, chat.chat_id, digest.wordIds);
  if (opts.markSentDate) {
    await updateChat(env.DB, chat.chat_id, {
      last_sent_date: digest.localDate,
    });
  }
}
