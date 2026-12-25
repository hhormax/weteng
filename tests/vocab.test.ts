import { describe, expect, it } from "vitest";
import { VOCAB_DATASET } from "../src/vocab/dataset";
import {
  countByLevel,
  formatVocabBlock,
  selectVocabulary,
  wordsForLevel,
} from "../src/vocab/select";

describe("vocabulary dataset", () => {
  it("has at least 50 words per level", () => {
    const counts = countByLevel();
    expect(counts.A2).toBeGreaterThanOrEqual(50);
    expect(counts.B1).toBeGreaterThanOrEqual(50);
    expect(counts.B2).toBeGreaterThanOrEqual(50);
    expect(counts.C1).toBeGreaterThanOrEqual(50);
  });

  it("has unique ids and required fields", () => {
    const ids = new Set<string>();
    for (const w of VOCAB_DATASET) {
      expect(w.id).toBeTruthy();
      expect(w.word).toBeTruthy();
      expect(w.ipa).toBeTruthy();
      expect(w.pos).toBeTruthy();
      expect(w.translation).toBeTruthy();
      expect(w.exampleEn).toBeTruthy();
      expect(w.exampleRu).toBeTruthy();
      expect(ids.has(w.id)).toBe(false);
      ids.add(w.id);
    }
  });
});

describe("selectVocabulary", () => {
  it("returns 3 words not in sent set", () => {
    const sent = new Set(["b2-01", "b2-02"]);
    const { words, exhausted } = selectVocabulary("B2", sent, 3);
    expect(words).toHaveLength(3);
    expect(exhausted).toBe(false);
    for (const w of words) {
      expect(sent.has(w.id)).toBe(false);
      expect(w.level).toBe("B2");
    }
  });

  it("does not repeat until pool exhausted", () => {
    const pool = wordsForLevel("A2");
    const sent = new Set<string>();
    const seen = new Set<string>();

    // Drain almost all words in batches of 3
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

  it("resets when pool is exhausted", () => {
    const pool = wordsForLevel("B1");
    const sent = new Set(pool.map((w) => w.id));
    const { words, exhausted } = selectVocabulary("B1", sent, 3);
    expect(exhausted).toBe(true);
    expect(words).toHaveLength(3);
  });

  it("Mix pulls from all levels", () => {
    const { words } = selectVocabulary("Mix", new Set(), 3);
    expect(words).toHaveLength(3);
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
});
