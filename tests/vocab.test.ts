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

describe("vocabulary dataset", () => {
  it("has at least 50 words per level", () => {
    const counts = countByLevel();
    expect(counts.A2).toBeGreaterThanOrEqual(50);
    expect(counts.B1).toBeGreaterThanOrEqual(50);
    expect(counts.B2).toBeGreaterThanOrEqual(50);
    expect(counts.C1).toBeGreaterThanOrEqual(50);
  });

  it("has a solid set per topic across levels", () => {
    const byTopic = countByTopic();
    for (const topic of TOPIC_TAGS) {
      expect(byTopic[topic]).toBeGreaterThanOrEqual(24);
    }
  });

  it("covers every (level, topic) with at least 3 words", () => {
    const matrix = countByLevelAndTopic();
    for (const level of ["A2", "B1", "B2", "C1"] as const) {
      for (const topic of TOPIC_TAGS) {
        expect(
          matrix[level][topic],
          `${level}/${topic}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("has unique ids, topic tags, and required fields", () => {
    const ids = new Set<string>();
    for (const w of VOCAB_DATASET) {
      expect(w.id).toBeTruthy();
      expect(w.word).toBeTruthy();
      expect(w.ipa).toBeTruthy();
      expect(w.pos).toBeTruthy();
      expect(w.translation).toBeTruthy();
      expect(w.exampleEn).toBeTruthy();
      expect(w.exampleRu).toBeTruthy();
      expect(TOPIC_TAGS).toContain(w.topic);
      expect(["A2", "B1", "B2", "C1"]).toContain(w.level);
      expect(ids.has(w.id)).toBe(false);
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
    // Force widen path by requesting a filter that would be tiny if dataset
    // were sparse — with our dataset every combo has 8, so verify widen
    // helper still returns exact pool when large enough.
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
  it("includes word, IPA, translation and examples", () => {
    const sample = VOCAB_DATASET.filter((w) => w.level === "B2").slice(0, 2);
    const text = formatVocabBlock(sample);
    expect(text).toContain("Слова дня");
    expect(text).toContain(sample[0]!.word);
    expect(text).toContain(sample[0]!.translation);
    expect(text).toContain(sample[0]!.exampleEn);
    expect(text).toContain(sample[1]!.word);
  });

  it("shows topic label when a specific topic is selected", () => {
    const sample = VOCAB_DATASET.filter((w) => w.topic === "ai").slice(0, 1);
    const text = formatVocabBlock(sample, "ai");
    expect(text).toContain("ИИ и ML");
  });
});
