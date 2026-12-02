// src/logic.js — pure game logic.
// No DOM, no Date.now(), no Math.random(). Time and randomness are injected
// by the caller. Everything here is a pure function so it is unit-testable.

/**
 * Trim, lowercase, and return a string. Non-string input becomes "".
 */
export function normalize(input) {
  if (typeof input === "string") return input.trim().toLowerCase();
  return "";
}

/**
 * Letters of a word sorted alphabetically and joined.
 * e.g. letterKey("silent") === letterKey("listen") === "eilnst".
 */
export function letterKey(word) {
  const s = typeof word === "string" ? word.toLowerCase() : "";
  return s.split("").sort().join("");
}

/**
 * Check a submitted input against a puzzle.
 * Returns { ok: boolean, reason: string }.
 * Reasons: "ok" | "empty" | "same_word" | "wrong_letters" | "not_a_word".
 * Checked in the order: empty, same_word, wrong_letters, not_a_word, ok.
 */
export function checkAnswer(puzzle, input) {
  const norm = normalize(input);

  if (norm === "") return { ok: false, reason: "empty" };
  if (norm === puzzle.word) return { ok: false, reason: "same_word" };
  if (letterKey(norm) !== letterKey(puzzle.word)) {
    return { ok: false, reason: "wrong_letters" };
  }
  if (!puzzle.answers.includes(norm)) {
    return { ok: false, reason: "not_a_word" };
  }
  return { ok: true, reason: "ok" };
}

/**
 * mulberry32: a small deterministic PRNG.
 * Same seed -> same sequence of floats in [0, 1).
 */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Choose uniformly at random among puzzles with the given difficulty whose
 * `word` is not in `usedWords`. If none remain, ignore `usedWords`.
 * Throws an Error if no puzzle has that difficulty.
 */
export function pickPuzzle(puzzles, difficulty, rng, usedWords) {
  const pool = puzzles.filter((p) => p.difficulty === difficulty);
  if (pool.length === 0) {
    throw new Error(`No puzzle for difficulty: ${difficulty}`);
  }
  const available = pool.filter(
    (p) => !(usedWords && usedWords.has(p.word)),
  );
  const candidates = available.length > 0 ? available : pool;
  const idx = Math.floor(rng() * candidates.length);
  return candidates[idx];
}

/** Seconds of time allowed for a difficulty. */
export function timeLimitSeconds(difficulty) {
  switch (difficulty) {
    case "easy":
      return 45;
    case "medium":
      return 60;
    case "hard":
      return 90;
    default:
      throw new Error(`Unknown difficulty: ${difficulty}`);
  }
}

/**
 * Score for a won round.
 * base = 10 * word.length; multiplier easy 1 / medium 1.5 / hard 2;
 * timeBonus = Math.round(remainingMs / 1000);
 * returns Math.round(base * multiplier) + timeBonus.
 */
export function scoreRound({ puzzle, remainingMs }) {
  const base = 10 * puzzle.word.length;
  const multiplier =
    puzzle.difficulty === "easy"
      ? 1
      : puzzle.difficulty === "medium"
        ? 1.5
        : puzzle.difficulty === "hard"
          ? 2
          : 1;
  const timeBonus = Math.round(remainingMs / 1000);
  return Math.round(base * multiplier) + timeBonus;
}

/**
 * Simple deterministic 32-bit string hash.
 * Same string -> same hash. (Used later to seed a daily puzzle from a date.)
 */
export function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    hash = ((hash << 5) - hash + ch) | 0;
  }
  return hash >>> 0;
}
