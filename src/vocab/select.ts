import type { EnglishLevel, VocabWord } from "../types";
import { VOCAB_DATASET } from "./dataset";

export function wordsForLevel(level: EnglishLevel): VocabWord[] {
  if (level === "Mix") {
    return [...VOCAB_DATASET];
  }
  return VOCAB_DATASET.filter((w) => w.level === level);
}

/**
 * Pick up to `count` words that haven't been sent yet.
 * When the pool is exhausted, reset and start over (caller clears sent history).
 */
export function selectVocabulary(
  level: EnglishLevel,
  sentIds: ReadonlySet<string>,
  count = 3,
): { words: VocabWord[]; exhausted: boolean } {
  const pool = wordsForLevel(level);
  if (pool.length === 0) {
    return { words: [], exhausted: true };
  }

  let available = pool.filter((w) => !sentIds.has(w.id));
  let exhausted = false;

  if (available.length === 0) {
    exhausted = true;
    available = [...pool];
  }

  const selected: VocabWord[] = [];
  const remaining = [...available];

  while (selected.length < count && remaining.length > 0) {
    const idx = Math.floor(Math.random() * remaining.length);
    selected.push(remaining.splice(idx, 1)[0]!);
  }

  return { words: selected, exhausted };
}

export function formatVocabBlock(words: VocabWord[]): string {
  if (words.length === 0) {
    return "📚 *Слова:* сегодня пул пуст.";
  }

  const lines = words.map((w, i) => {
    return [
      `*${i + 1}. ${escapeMarkdown(w.word)}* ${escapeMarkdown(w.ipa)}`,
      `_${escapeMarkdown(w.pos)}_ — ${escapeMarkdown(w.translation)}`,
      `💬 ${escapeMarkdown(w.exampleEn)}`,
      `↳ ${escapeMarkdown(w.exampleRu)}`,
    ].join("\n");
  });

  return `📚 *Слова дня*\n\n${lines.join("\n\n")}`;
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
