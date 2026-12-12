/** Facts about how data is collected, shown in the report's Methodology and the README. */
import { DEFAULT_MAX_OUTPUT_TOKENS } from "./models";

/** Free consumer apps sampled by hand (no free API). */
export const MANUAL_APPS = ["ChatGPT", "Claude", "DeepSeek"] as const;
/** Prompts asked in each app, the same set in every app. */
export const MANUAL_PROMPT_COUNT = 10;
export const MANUAL_SETTING = "logged out or in an incognito window, so memory and personalisation don't shape the answer";
export const ANSWER_CAP = DEFAULT_MAX_OUTPUT_TOKENS;
