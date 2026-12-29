import {
  clearSentWords,
  getDailyWords,
  getSentWordIds,
  markWordsSent,
  updateChat,
  upsertDailyWords,
} from "./db/chats";
import {
  formatVocabBlock,
  selectVocabulary,
  wordsByIds,
} from "./vocab/select";
import { fetchWeather } from "./weather/open-meteo";
import { formatWeatherBlock } from "./weather/format";
import { formatDisplayDate, getLocalParts } from "./schedule/time";
import { serializeTopics, type ChatSettings, type VocabWord } from "./types";
import type { TelegramClient } from "./telegram/api";

export async function buildDigestMessage(
  env: Env,
  chat: ChatSettings,
): Promise<{
  text: string;
  wordIds: Array<{ id: string; level: string }>;
  localDate: string;
  /** True when words were freshly selected (need sent_words + daily_words write). */
  fromCache: boolean;
}> {
  const weather = await fetchWeather({
    name: chat.city_name,
    country: chat.country,
    latitude: chat.latitude,
    longitude: chat.longitude,
    timezone: chat.timezone,
  });

  const localDate = getLocalParts(new Date(), chat.timezone).date;
  const topicsKey = serializeTopics(chat.topics);
  const filter = { level: chat.level, topics: chat.topics };

  let words: VocabWord[] | null = null;
  let fromCache = false;

  if (!chat.refresh_words_every_time) {
    const cachedIds = await getDailyWords(
      env.DB,
      chat.chat_id,
      localDate,
      chat.level,
      topicsKey,
    );
    if (cachedIds) {
      const resolved = wordsByIds(cachedIds);
      if (resolved) {
        words = resolved;
        fromCache = true;
      }
    }
  }

  if (!words) {
    let sentIds = await getSentWordIds(env.DB, chat.chat_id, chat.level);
    let selected = selectVocabulary(filter, sentIds, 3);

    if (selected.exhausted) {
      await clearSentWords(
        env.DB,
        chat.chat_id,
        chat.level,
        selected.pool.map((w) => w.id),
      );
      sentIds = new Set();
      selected = selectVocabulary(filter, sentIds, 3);
    }

    words = selected.words;
    fromCache = false;
  }

  const header = `*${formatDisplayDate(localDate)}*`;
  const text = [
    header,
    "",
    formatWeatherBlock(weather),
    "",
    formatVocabBlock(words, chat.topics, chat.show_examples),
  ].join("\n");

  return {
    text,
    wordIds: words.map((w) => ({ id: w.id, level: w.level })),
    localDate,
    fromCache,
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

  if (!digest.fromCache) {
    await markWordsSent(env.DB, chat.chat_id, digest.wordIds);
    await upsertDailyWords(
      env.DB,
      chat.chat_id,
      digest.localDate,
      chat.level,
      serializeTopics(chat.topics),
      digest.wordIds.map((w) => w.id),
    );
  }

  if (opts.markSentDate) {
    await updateChat(env.DB, chat.chat_id, {
      last_sent_date: digest.localDate,
    });
  }
}
