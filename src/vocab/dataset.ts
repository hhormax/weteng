import type { VocabWord } from "../types";
import { AI_WORDS } from "./topics/ai";
import { TECH_WORDS } from "./topics/tech";
import { NATURE_WORDS } from "./topics/nature";
import { SCIENCE_WORDS } from "./topics/science";
import { BUSINESS_WORDS } from "./topics/business";
import { TRADING_WORDS } from "./topics/trading";
import { TRAVEL_WORDS } from "./topics/travel";
import { EVERYDAY_WORDS } from "./topics/everyday";
import { SOCIETY_WORDS } from "./topics/society";

/** Curated built-in vocabulary — tagged by CEFR level and topic. */
export const VOCAB_DATASET: VocabWord[] = [
  ...AI_WORDS,
  ...TECH_WORDS,
  ...NATURE_WORDS,
  ...SCIENCE_WORDS,
  ...BUSINESS_WORDS,
  ...TRADING_WORDS,
  ...TRAVEL_WORDS,
  ...EVERYDAY_WORDS,
  ...SOCIETY_WORDS,
];
