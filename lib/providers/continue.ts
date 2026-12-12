/** Answer continuations: when an answer stops at the output cap, ask the model to go on. Pure. */

/** Sent after a cut-off answer; the reply is appended to it. */
export const CONTINUE_PROMPT = "Continue your answer exactly where it stopped. Don't repeat anything you already wrote and don't add an introduction.";

/**
 * Joins a continuation onto a cut-off answer. The cut can fall mid-word, so the
 * parts are joined as-is, except that a space is added after a finished
 * sentence when the continuation starts straight with a word.
 */
export function joinContinuation(first: string, next: string): string {
  return /[.!?:;,]$/.test(first) && /^[\p{L}\p{N}]/u.test(next) ? `${first} ${next}` : first + next;
}
