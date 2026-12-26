import { describe, expect, it } from "vitest";
import { TOPICS, type VocabTopicTag } from "../src/types";
import { VOCAB_DATASET } from "../src/vocab/dataset";
import {
  countByLevel,
  countByLevelAndTopic,
  countByTopic,
  formatVocabBlock,
  selectVocabulary,
  wordsForFilter,
  wordsForLevel,
} from "../src/vocab/select";

const TOPIC_TAGS = TOPICS.filter((t): t is VocabTopicTag => t !== "all");
const LEVELS = ["A2", "B1", "B2", "C1"] as const;
const MIN_PER_BUCKET = 32;
const MIN_TOTAL = 1024;

describe("vocabulary dataset", () => {
  it(`has at least ${MIN_TOTAL} unique words`, () => {
    expect(VOCAB_DATASET.length).toBeGreaterThanOrEqual(MIN_TOTAL);
  });

  it("has zero duplicate words (case-insensitive)", () => {
    const seen = new Map<string, string>();
    const dups: string[] = [];
    for (const w of VOCAB_DATASET) {
      const key = w.word.toLowerCase();
      if (seen.has(key)) {
        dups.push(`${w.word} (${seen.get(key)} vs ${w.level}/${w.topic})`);
      } else {
        seen.set(key, `${w.level}/${w.topic}`);
      }
    }
    expect(dups, dups.join("; ")).toEqual([]);
    expect(seen.size).toBe(VOCAB_DATASET.length);
  });

  it(`covers every (level, topic) with at least ${MIN_PER_BUCKET} words`, () => {
    const matrix = countByLevelAndTopic();
    for (const level of LEVELS) {
      for (const topic of TOPIC_TAGS) {
        expect(
          matrix[level][topic],
          `${level}/${topic}`,
        ).toBeGreaterThanOrEqual(MIN_PER_BUCKET);
      }
    }
  });

  it("has at least 256 words per level (8 topics × 32)", () => {
    const counts = countByLevel();
    for (const level of LEVELS) {
      expect(counts[level]).toBeGreaterThanOrEqual(MIN_PER_BUCKET * 8);
    }
  });

  it("has at least 128 words per topic (4 levels × 32)", () => {
    const byTopic = countByTopic();
    for (const topic of TOPIC_TAGS) {
      expect(byTopic[topic]).toBeGreaterThanOrEqual(MIN_PER_BUCKET * 4);
    }
  });

  it("has unique ids, topic tags, and required non-empty fields", () => {
    const ids = new Set<string>();
    for (const w of VOCAB_DATASET) {
      expect(w.id.trim(), `id for ${w.word}`).toBeTruthy();
      expect(w.word.trim(), `word`).toBeTruthy();
      expect(w.ipa.trim(), `ipa for ${w.word}`).toBeTruthy();
      expect(w.pos.trim(), `pos for ${w.word}`).toBeTruthy();
      expect(w.translation.trim(), `translation for ${w.word}`).toBeTruthy();
      expect(w.exampleEn.trim(), `exampleEn for ${w.word}`).toBeTruthy();
      expect(w.exampleRu.trim(), `exampleRu for ${w.word}`).toBeTruthy();
      expect(TOPIC_TAGS).toContain(w.topic);
      expect(LEVELS).toContain(w.level);
      expect(ids.has(w.id), `duplicate id ${w.id}`).toBe(false);
      ids.add(w.id);
    }
  });
});

describe("selectVocabulary", () => {
  it("returns 3 words not in sent set for level+topic", () => {
    const pool = wordsForFilter({ level: "B2", topic: "ai" }).words;
    const sent = new Set(pool.slice(0, 2).map((w) => w.id));
    const { words, exhausted } = selectVocabulary(
      { level: "B2", topic: "ai" },
      sent,
      3,
    );
    expect(words).toHaveLength(3);
    expect(exhausted).toBe(false);
    for (const w of words) {
      expect(sent.has(w.id)).toBe(false);
      expect(w.level).toBe("B2");
      expect(w.topic).toBe("ai");
    }
  });

  it("filters by topic when topic is set", () => {
    const { words } = selectVocabulary(
      { level: "Mix", topic: "nature" },
      new Set(),
      3,
    );
    expect(words).toHaveLength(3);
    for (const w of words) {
      expect(w.topic).toBe("nature");
    }
  });

  it("does not repeat until pool exhausted", () => {
    const pool = wordsForLevel("A2");
    const sent = new Set<string>();
    const seen = new Set<string>();

    while (sent.size + 3 <= pool.length) {
      const { words, exhausted } = selectVocabulary("A2", sent, 3);
      expect(exhausted).toBe(false);
      for (const w of words) {
        expect(seen.has(w.id)).toBe(false);
        seen.add(w.id);
        sent.add(w.id);
      }
    }

    expect(sent.size).toBeGreaterThan(40);
  });

  it("signals exhaustion when fewer than 3 unseen remain", () => {
    const pool = wordsForFilter({ level: "B1", topic: "tech" }).words;
    const sent = new Set(pool.slice(0, pool.length - 2).map((w) => w.id));
    const { words, exhausted } = selectVocabulary(
      { level: "B1", topic: "tech" },
      sent,
      3,
    );
    expect(exhausted).toBe(true);
    expect(words).toHaveLength(3);
  });

  it("resets when pool is fully exhausted", () => {
    const pool = wordsForFilter({ level: "B1", topic: "all" }).words;
    const sent = new Set(pool.map((w) => w.id));
    const { words, exhausted } = selectVocabulary("B1", sent, 3);
    expect(exhausted).toBe(true);
    expect(words).toHaveLength(3);
  });

  it("Mix pulls from all levels", () => {
    const { words } = selectVocabulary("Mix", new Set(), 3);
    expect(words).toHaveLength(3);
  });

  it("widens level within topic when exact pool is tiny", () => {
    const exact = wordsForFilter({ level: "C1", topic: "ai" }, 3);
    expect(exact.widenedLevel).toBe(false);
    expect(exact.words.length).toBeGreaterThanOrEqual(3);

    const widened = wordsForFilter({ level: "C1", topic: "ai" }, 1000);
    expect(widened.widenedLevel).toBe(true);
    expect(widened.words.every((w) => w.topic === "ai")).toBe(true);
    expect(widened.words.length).toBeGreaterThan(exact.words.length);
  });
});

describe("formatVocabBlock", () => {
  it("puts translation after IPA on the same line (no separate pos—translation line)", () => {
    const sample = VOCAB_DATASET.filter((w) => w.level === "B2").slice(0, 2);
    const w = sample[0]!;
    const text = formatVocabBlock(sample);
    expect(text).toContain("Слова дня");
    expect(text).toContain(w.word);
    expect(text).toContain(w.translation);
    expect(text).toContain(w.exampleEn);
    expect(text).toContain(sample[1]!.word);

    const headerLine = text
      .split("\n")
      .find((line) => line.includes(w.word) && line.includes(w.ipa));
    expect(headerLine).toBeTruthy();
    expect(headerLine).toContain(` — ${w.translation}`);
    expect(headerLine).toContain(`_(${w.pos})_`);
    // Old two-line layout: IPA alone, then `_pos_ — translation`
    expect(text).not.toMatch(
      new RegExp(`${w.ipa.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\n_`),
    );
  });

  it("omits example sentence and translation when showExamples is false", () => {
    const sample = VOCAB_DATASET.filter((w) => w.level === "B2").slice(0, 1);
    const w = sample[0]!;
    const text = formatVocabBlock(sample, "all", false);
    expect(text).toContain(w.word);
    expect(text).toContain(w.translation);
    expect(text).toContain(w.ipa);
    expect(text).not.toContain(w.exampleEn);
    expect(text).not.toContain(w.exampleRu);
    expect(text).not.toContain("💬");
    expect(text).not.toContain("↳");
  });

  it("includes examples by default / when showExamples is true", () => {
    const sample = VOCAB_DATASET.filter((w) => w.level === "B2").slice(0, 1);
    const w = sample[0]!;
    const withDefault = formatVocabBlock(sample);
    const withTrue = formatVocabBlock(sample, "all", true);
    expect(withDefault).toContain(`💬 ${w.exampleEn}`);
    expect(withDefault).toContain(`↳ ${w.exampleRu}`);
    expect(withTrue).toContain(w.exampleEn);
    expect(withTrue).toContain(w.exampleRu);
  });

  it("shows topic label when a specific topic is selected", () => {
    const sample = VOCAB_DATASET.filter((w) => w.topic === "ai").slice(0, 1);
    const text = formatVocabBlock(sample, "ai");
    expect(text).toContain("ИИ и ML");
  });
});
