export type EnglishLevel = "A2" | "B1" | "B2" | "C1" | "Mix";

export type AwaitingInput = "city" | "custom_time" | null;

export interface ChatSettings {
  chat_id: number;
  city_name: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  level: EnglishLevel;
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
}

export const DEFAULT_CITY: GeoCity = {
  name: "Minsk",
  country: "Belarus",
  latitude: 53.9,
  longitude: 27.5667,
  timezone: "Europe/Minsk",
};

export const DEFAULT_LEVEL: EnglishLevel = "B2";
export const DEFAULT_SEND_TIME = "08:00";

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
