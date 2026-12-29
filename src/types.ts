export type EnglishLevel = "A2" | "B1" | "B2" | "C1" | "Mix";

/**
 * Legacy single-topic / "all" slug (D1 `topic` column, daily_words keys for old rows).
 * Prefer `TopicSelection` + `serializeTopics` for new code.
 */
export type VocabTopic =
  | "all"
  | "ai"
  | "tech"
  | "nature"
  | "science"
  | "business"
  | "trading"
  | "travel"
  | "everyday"
  | "society";

/** Topics that words can be tagged with (excludes the `all` filter). */
export type VocabTopicTag = Exclude<VocabTopic, "all">;

/** Non-empty set of included topic tags (always canonicalized). */
export type TopicSelection = readonly VocabTopicTag[];

export type AwaitingInput = "city" | "custom_time" | null;

export interface ChatSettings {
  chat_id: number;
  city_name: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  level: EnglishLevel;
  /** Included vocabulary topics (never empty). */
  topics: TopicSelection;
  /** When true, digest includes example sentence + Russian under each word. */
  show_examples: boolean;
  /**
   * When true, every digest call picks fresh words.
   * When false (default), words for (date, level, topics key) stay fixed until local_date changes.
   */
  refresh_words_every_time: boolean;
  send_time: string;
  paused: boolean;
  last_sent_date: string | null;
  awaiting: AwaitingInput;
  created_at: string;
  updated_at: string;
}

export interface VocabWord {
  id: string;
  level: Exclude<EnglishLevel, "Mix">;
  topic: VocabTopicTag;
  word: string;
  ipa: string;
  pos: string;
  translation: string;
  exampleEn: string;
  exampleRu: string;
}

export interface GeoCity {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface WeatherSnapshot {
  cityName: string;
  country: string;
  timezone: string;
  conditionCode: number;
  conditionText: string;
  conditionEmoji: string;
  currentTemp: number;
  feelsLike: number;
  morningTemp: number | null;
  dayTemp: number | null;
  eveningTemp: number | null;
  minTemp: number;
  maxTemp: number;
  precipProbability: number;
  windSpeed: number;
  /** Relative humidity %; null if Open-Meteo omitted it. */
  humidity: number | null;
}

export const DEFAULT_CITY: GeoCity = {
  name: "Minsk",
  country: "Belarus",
  latitude: 53.9,
  longitude: 27.5667,
  timezone: "Europe/Minsk",
};

export const DEFAULT_LEVEL: EnglishLevel = "B2";
/** Canonical DB / cache key for “all topics selected”. */
export const DEFAULT_TOPICS_KEY = "all";
export const DEFAULT_SHOW_EXAMPLES = false;
export const DEFAULT_REFRESH_WORDS_EVERY_TIME = false;
export const DEFAULT_SEND_TIME = "08:00";

/** Missing/null column → false (new-chat / pre-migration fallback). */
export function normalizeShowExamples(
  raw: number | boolean | null | undefined,
): boolean {
  if (raw === null || raw === undefined) return DEFAULT_SHOW_EXAMPLES;
  if (typeof raw === "boolean") return raw;
  return raw !== 0;
}

/** Missing/null column → false (once-per-day default / pre-migration fallback). */
export function normalizeRefreshWordsEveryTime(
  raw: number | boolean | null | undefined,
): boolean {
  if (raw === null || raw === undefined) return DEFAULT_REFRESH_WORDS_EVERY_TIME;
  if (typeof raw === "boolean") return raw;
  return raw !== 0;
}

export const TIME_PRESETS = [
  "07:00",
  "07:30",
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
] as const;

export const LEVELS: EnglishLevel[] = ["A2", "B1", "B2", "C1", "Mix"];

/** Display / toggle order for topic tags (no `all`). */
export const TOPIC_TAGS: VocabTopicTag[] = [
  "ai",
  "tech",
  "nature",
  "science",
  "business",
  "trading",
  "travel",
  "everyday",
  "society",
];

/** @deprecated Use TOPIC_TAGS; kept for tests that still list the legacy `all` option. */
export const TOPICS: VocabTopic[] = ["all", ...TOPIC_TAGS];

export const TOPIC_LABELS: Record<VocabTopicTag, string> = {
  ai: "🤖 ИИ и ML",
  tech: "💻 Технологии и IT",
  nature: "🌿 Природа",
  science: "🔬 Наука",
  business: "💼 Бизнес и работа",
  trading: "📈 Трейдинг",
  travel: "✈️ Путешествия",
  everyday: "💬 Повседневное",
  society: "🧠 Психология и общество",
};

export const ALL_TOPICS_LABEL = "🌐 Все темы";

const TOPIC_TAG_SET = new Set<string>(TOPIC_TAGS);

/** Canonical sort for stable cache keys (alphabetical by slug). */
export function sortTopicTags(tags: Iterable<VocabTopicTag>): VocabTopicTag[] {
  return [...tags].sort((a, b) => a.localeCompare(b));
}

export function allTopicsSelected(): TopicSelection {
  return sortTopicTags(TOPIC_TAGS);
}

export function isAllTopics(topics: TopicSelection): boolean {
  if (topics.length !== TOPIC_TAGS.length) return false;
  const set = new Set(topics);
  return TOPIC_TAGS.every((t) => set.has(t));
}

/**
 * Serialize selection for D1 / daily_words PK.
 * All topics → `all`; one → that tag; else → comma-sorted tags.
 */
export function serializeTopics(topics: TopicSelection): string {
  const sorted = sortTopicTags(topics);
  if (sorted.length === 0) return DEFAULT_TOPICS_KEY;
  if (isAllTopics(sorted)) return DEFAULT_TOPICS_KEY;
  if (sorted.length === 1) return sorted[0]!;
  return sorted.join(",");
}

/**
 * Parse stored key / legacy `topic` value into a non-empty selection.
 * Unknown / empty → all topics.
 */
export function parseTopics(raw: string | null | undefined): TopicSelection {
  if (raw == null || raw === "" || raw === "all") {
    return allTopicsSelected();
  }

  const parts = raw
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  const tags = new Set<VocabTopicTag>();
  for (const part of parts) {
    if (TOPIC_TAG_SET.has(part)) {
      tags.add(part as VocabTopicTag);
    }
  }

  if (tags.size === 0) return allTopicsSelected();
  return sortTopicTags(tags);
}

/**
 * Resolve chat topics from new `topics` column, falling back to legacy `topic`.
 */
export function normalizeTopics(
  topicsRaw: string | null | undefined,
  legacyTopic?: string | null | undefined,
): TopicSelection {
  if (topicsRaw != null && topicsRaw !== "") {
    return parseTopics(topicsRaw);
  }
  return parseTopics(legacyTopic);
}

/** @deprecated Prefer parseTopics / normalizeTopics. */
export function normalizeTopic(raw: string | null | undefined): VocabTopic {
  if (raw === "all") return "all";
  if (raw && TOPIC_TAG_SET.has(raw)) return raw as VocabTopicTag;
  // Multi-select keys are not a single VocabTopic — treat as all for legacy callers.
  if (raw && raw.includes(",")) return "all";
  return "all";
}

export const DEFAULT_TOPIC: VocabTopic = "all";

/**
 * Toggle one tag in the selection.
 * Returns `{ ok: false }` when trying to uncheck the last remaining topic.
 */
export function toggleTopicSelection(
  current: TopicSelection,
  tag: VocabTopicTag,
): { ok: true; topics: TopicSelection } | { ok: false; topics: TopicSelection } {
  const set = new Set(current);
  if (set.has(tag)) {
    if (set.size <= 1) {
      return { ok: false, topics: sortTopicTags(set) };
    }
    set.delete(tag);
  } else {
    set.add(tag);
  }
  return { ok: true, topics: sortTopicTags(set) };
}

/** Compact label for menus / settings: «Все темы», one name, or «N темы». */
export function formatTopicsLabel(topics: TopicSelection): string {
  if (isAllTopics(topics)) return "Все темы";
  if (topics.length === 1) {
    return TOPIC_LABELS[topics[0]!].replace(/^[^\s]+\s/, "");
  }
  return `${topics.length} темы`;
}

/** Full label with emoji for language menu / topic screen. */
export function formatTopicsFullLabel(topics: TopicSelection): string {
  if (isAllTopics(topics)) return ALL_TOPICS_LABEL;
  if (topics.length === 1) return TOPIC_LABELS[topics[0]!];
  return `${topics.length} темы`;
}

export function formatLevelLabel(level: EnglishLevel): string {
  return level === "Mix" ? "Микс" : level;
}

export function formatLanguageSummary(
  level: EnglishLevel,
  topics: TopicSelection,
): string {
  return `${formatLevelLabel(level)} · ${formatTopicsLabel(topics)}`;
}
