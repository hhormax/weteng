import type {
  EnglishLevel,
  VocabTopic,
  VocabTopicTag,
  VocabWord,
} from "../types";
import { TOPIC_LABELS } from "../types";
import { VOCAB_DATASET } from "./dataset";

export interface VocabFilter {
  level: EnglishLevel;
  topic: VocabTopic;
}

/**
 * Build the selection pool for (level, topic).
 * If the exact (level, topic) combo has fewer than `minPool` words and level
 * is specific, widen to all levels within the same topic so digests can
 * always return enough words.
 */
export function wordsForFilter(
  filter: VocabFilter,
  minPool = 3,
): { words: VocabWord[]; widenedLevel: boolean } {
  const exact = filterWords(filter.level, filter.topic);
  if (
    exact.length < minPool &&
    filter.level !== "Mix" &&
    filter.topic !== "all"
  ) {
    return { words: filterWords("Mix", filter.topic), widenedLevel: true };
  }
  // Also widen when topic=all but specific level pool is somehow tiny
  if (exact.length < minPool && filter.level !== "Mix") {
    return { words: filterWords("Mix", filter.topic), widenedLevel: true };
  }
  return { words: exact, widenedLevel: false };
}

function filterWords(level: EnglishLevel, topic: VocabTopic): VocabWord[] {
  return VOCAB_DATASET.filter((w) => {
    const levelOk = level === "Mix" || w.level === level;
    const topicOk = topic === "all" || w.topic === topic;
    return levelOk && topicOk;
  });
}

/** @deprecated Prefer wordsForFilter — kept for callers/tests that only care about level. */
export function wordsForLevel(level: EnglishLevel): VocabWord[] {
  return wordsForFilter({ level, topic: "all" }).words;
}

/**
 * Resolve vocab entries by id, preserving request order.
 * Returns null if any id is missing (stale cache / dataset drift).
 */
export function wordsByIds(ids: readonly string[]): VocabWord[] | null {
  if (ids.length === 0) return null;
  const byId = new Map(VOCAB_DATASET.map((w) => [w.id, w]));
  const resolved: VocabWord[] = [];
  for (const id of ids) {
    const word = byId.get(id);
    if (!word) return null;
    resolved.push(word);
  }
  return resolved;
}

/**
 * Pick up to `count` words that haven't been sent yet.
 * When fewer than `count` unseen remain, signal exhaustion so the caller can
 * reset seen history for this pool and retry.
 */
export function selectVocabulary(
  filter: VocabFilter | EnglishLevel,
  sentIds: ReadonlySet<string>,
  count = 3,
): { words: VocabWord[]; exhausted: boolean; pool: VocabWord[] } {
  const normalized: VocabFilter =
    typeof filter === "string" ? { level: filter, topic: "all" } : filter;

  const { words: pool } = wordsForFilter(normalized, count);
  if (pool.length === 0) {
    return { words: [], exhausted: true, pool };
  }

  let available = pool.filter((w) => !sentIds.has(w.id));
  let exhausted = false;

  // Reset when fewer than `count` unseen remain (requirement: < 3).
  if (available.length < count) {
    exhausted = true;
    available = [...pool];
  }

  const selected: VocabWord[] = [];
  const remaining = [...available];

  while (selected.length < count && remaining.length > 0) {
    const idx = Math.floor(Math.random() * remaining.length);
    selected.push(remaining.splice(idx, 1)[0]!);
  }

  return { words: selected, exhausted, pool };
}

export function formatVocabBlock(
  words: VocabWord[],
  topic: VocabTopic = "all",
  showExamples = true,
): string {
  if (words.length === 0) {
    return "📚 *Слова:* сегодня пул пуст.";
  }

  const title =
    topic === "all"
      ? "📚 *Слова дня*"
      : `📚 *Слова дня* · ${escapeMarkdown(TOPIC_LABELS[topic])}`;

  const lines = words.map((w, i) => {
    // Word, IPA, and translation on one line (no part of speech).
    const header = `*${i + 1}. ${escapeMarkdown(w.word)}* ${escapeMarkdown(w.ipa)} — ${escapeMarkdown(w.translation)}`;
    if (!showExamples) return header;
    return [
      header,
      `💬 ${escapeMarkdown(w.exampleEn)}`,
      `↳ ${escapeMarkdown(w.exampleRu)}`,
    ].join("\n");
  });

  return `${title}\n\n${lines.join("\n\n")}`;
}

/** Escape Telegram MarkdownV2 special chars for legacy Markdown we use carefully. */
export function escapeMarkdown(text: string): string {
  // Using Telegram legacy Markdown (* _ ` [) — escape those minimally.
  return text.replace(/([_*`\[])/g, "\\$1");
}

export function countByLevel(): Record<Exclude<EnglishLevel, "Mix">, number> {
  const counts = { A2: 0, B1: 0, B2: 0, C1: 0 };
  for (const w of VOCAB_DATASET) {
    counts[w.level] += 1;
  }
  return counts;
}

export function countByTopic(): Record<VocabTopicTag, number> {
  const counts: Record<VocabTopicTag, number> = {
    ai: 0,
    tech: 0,
    nature: 0,
    science: 0,
    business: 0,
    trading: 0,
    travel: 0,
    everyday: 0,
    society: 0,
  };
  for (const w of VOCAB_DATASET) {
    counts[w.topic] += 1;
  }
  return counts;
}

export function countByLevelAndTopic(): Record<
  Exclude<EnglishLevel, "Mix">,
  Record<VocabTopicTag, number>
> {
  const empty = (): Record<VocabTopicTag, number> => ({
    ai: 0,
    tech: 0,
    nature: 0,
    science: 0,
    business: 0,
    trading: 0,
    travel: 0,
    everyday: 0,
    society: 0,
  });
  const counts = {
    A2: empty(),
    B1: empty(),
    B2: empty(),
    C1: empty(),
  };
  for (const w of VOCAB_DATASET) {
    counts[w.level][w.topic] += 1;
  }
  return counts;
}
