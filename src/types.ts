export type EnglishLevel = "A2" | "B1" | "B2" | "C1" | "Mix";

/** Topic slug stored in D1 / used for vocab filtering. `all` = no topic filter. */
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

export type AwaitingInput = "city" | "custom_time" | null;

export interface ChatSettings {
  chat_id: number;
  city_name: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  level: EnglishLevel;
  topic: VocabTopic;
  /** When true, digest includes example sentence + Russian under each word. */
  show_examples: boolean;
  /**
   * When true, every digest call picks fresh words.
   * When false (default), words for (date, level, topic) stay fixed until local_date changes.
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
export const DEFAULT_TOPIC: VocabTopic = "all";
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

export const TOPICS: VocabTopic[] = [
  "all",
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

export const TOPIC_LABELS: Record<VocabTopic, string> = {
  all: "🌐 Все темы",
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

export function normalizeTopic(raw: string | null | undefined): VocabTopic {
  if (raw && (TOPICS as readonly string[]).includes(raw)) {
    return raw as VocabTopic;
  }
  return DEFAULT_TOPIC;
}

export function formatLevelLabel(level: EnglishLevel): string {
  return level === "Mix" ? "Микс" : level;
}

export function formatLanguageSummary(
  level: EnglishLevel,
  topic: VocabTopic,
): string {
  const topicShort =
    topic === "all"
      ? "Все темы"
      : TOPIC_LABELS[topic].replace(/^[^\s]+\s/, "");
  return `${formatLevelLabel(level)} · ${topicShort}`;
}
