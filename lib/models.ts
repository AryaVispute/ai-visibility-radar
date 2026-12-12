/**
 * The models every run queries. Single source for the seed script and mock data.
 * IDs checked against https://openrouter.ai/api/v1/models on 2026-12-12.
 *
 * hasWebSearch: Perplexity searches natively. GPT and Gemini are meant to be
 * called with OpenRouter's web search plugin, matching consumer ChatGPT and
 * Gemini, which search by default.
 */
export interface ModelConfig {
  /** Stable short key, used as the model id in mock data. */
  key: string;
  openrouterId: string;
  displayName: string;
  hasWebSearch: boolean;
}

export const MODEL_CONFIG: ModelConfig[] = [
  { key: "claude", openrouterId: "anthropic/claude-sonnet-5.5", displayName: "Claude Sonnet 5.5", hasWebSearch: false },
  { key: "gpt", openrouterId: "openai/gpt-6.3-astra", displayName: "GPT-6.3 Astra", hasWebSearch: true },
  { key: "gemini", openrouterId: "google/gemini-4-hydrogen", displayName: "Gemini 4 Hydrogen", hasWebSearch: true },
  { key: "llama", openrouterId: "meta-llama/llama-4-maverick", displayName: "Llama 4 Maverick", hasWebSearch: false },
  { key: "deepseek", openrouterId: "deepseek/deepseek-v4.1-flash", displayName: "DeepSeek V4.1 Flash", hasWebSearch: false },
  { key: "qwen", openrouterId: "qwen/qwen4-max", displayName: "Qwen4 Max", hasWebSearch: false },
  { key: "perplexity", openrouterId: "perplexity/sonar-pro", displayName: "Perplexity Sonar Pro", hasWebSearch: true },
];
