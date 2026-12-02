import test from "node:test";
import assert from "node:assert/strict";
import {
  normalize,
  letterKey,
  checkAnswer,
  makeRng,
  pickPuzzle,
  timeLimitSeconds,
  scoreRound,
  hashString,
} from "../src/logic.js";

// A hand-made puzzle (tests must not read the real data file).
const gear = {
  word: "gear",
  answers: ["rage", "gare", "ager", "areg"],
  difficulty: "easy",
};

// ---- normalize -------------------------------------------------------------
test("normalize: trims and lowercases", () => {
  assert.equal(normalize("  Hello "), "hello");
  assert.equal(normalize("HELLO"), "hello");
  assert.equal(normalize("a  B c"), "a  b c"); // internal spaces preserved
});
test("normalize: non-string returns empty string", () => {
  assert.equal(normalize(123), "");
  assert.equal(normalize(null), "");
  assert.equal(normalize(undefined), "");
  assert.equal(normalize({}), "");
});

// ---- letterKey -------------------------------------------------------------
test("letterKey: sorts letters alphabetically", () => {
  assert.equal(letterKey("silent"), "eilnst");
  assert.equal(letterKey("listen"), "eilnst");
  assert.equal(letterKey("silent"), letterKey("listen"));
});

// ---- checkAnswer: all five reasons ----------------------------------------
test("checkAnswer: empty", () => {
  assert.deepEqual(checkAnswer(gear, "   "), { ok: false, reason: "empty" });
  assert.deepEqual(checkAnswer(gear, ""), { ok: false, reason: "empty" });
});
test("checkAnswer: same_word", () => {
  assert.deepEqual(checkAnswer(gear, "gear"), { ok: false, reason: "same_word" });
  assert.deepEqual(checkAnswer(gear, "  GEAR "), { ok: false, reason: "same_word" });
});
test("checkAnswer: wrong_letters (also covers wrong length and non-letters)", () => {
  assert.deepEqual(checkAnswer(gear, "xyz"), { ok: false, reason: "wrong_letters" });
  assert.deepEqual(checkAnswer(gear, "gears"), { ok: false, reason: "wrong_letters" });
  assert.deepEqual(checkAnswer(gear, "g!ar"), { ok: false, reason: "wrong_letters" });
});
test("checkAnswer: not_a_word (right letters, not in answers)", () => {
  assert.deepEqual(checkAnswer(gear, "grae"), { ok: false, reason: "not_a_word" });
});
test("checkAnswer: ok", () => {
  assert.deepEqual(checkAnswer(gear, "rage"), { ok: true, reason: "ok" });
  assert.deepEqual(checkAnswer(gear, "  RAGE "), { ok: true, reason: "ok" });
});

// ---- makeRng ---------------------------------------------------------------
test("makeRng: same seed gives same first 5 values", () => {
  const a = makeRng(12345);
  const b = makeRng(12345);
  const va = [a(), a(), a(), a(), a()];
  const vb = [b(), b(), b(), b(), b()];
  assert.deepEqual(va, vb);
});
test("makeRng: values are in [0, 1)", () => {
  const r = makeRng(999);
  for (let i = 0; i < 1000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1, `value ${v} out of range`);
  }
});

// ---- pickPuzzle ------------------------------------------------------------
test("pickPuzzle: respects difficulty", () => {
  const puzzles = [
    { word: "able", answers: [], difficulty: "easy" },
    { word: "acre", answers: [], difficulty: "medium" },
  ];
  const rng = () => 0;
  const used = new Set();
  assert.equal(pickPuzzle(puzzles, "easy", rng, used).word, "able");
  assert.equal(pickPuzzle(puzzles, "medium", rng, used).word, "acre");
});
test("pickPuzzle: avoids usedWords", () => {
  const puzzles = [
    { word: "able", answers: [], difficulty: "easy" },
    { word: "ache", answers: [], difficulty: "easy" },
  ];
  const rng = () => 0;
  const used = new Set(["able"]);
  assert.equal(pickPuzzle(puzzles, "easy", rng, used).word, "ache");
});
test("pickPuzzle: falls back to full pool when all are used", () => {
  const puzzles = [
    { word: "able", answers: [], difficulty: "easy" },
    { word: "ache", answers: [], difficulty: "easy" },
  ];
  const rng = () => 0;
  const used = new Set(["able", "ache"]);
  assert.equal(pickPuzzle(puzzles, "easy", rng, used).word, "able");
});
test("pickPuzzle: throws when the difficulty has no puzzles", () => {
  const puzzles = [{ word: "able", answers: [], difficulty: "easy" }];
  assert.throws(
    () => pickPuzzle(puzzles, "hard", () => 0, new Set()),
    /No puzzle/,
  );
});

// ---- scoreRound ------------------------------------------------------------
test("scoreRound: one concrete number per difficulty", () => {
  // easy: base 10*4 = 40, *1 = 40; timeBonus round(30000/1000)=30 -> 70
  assert.equal(
    scoreRound({ puzzle: { word: "xxxx", difficulty: "easy" }, remainingMs: 30000 }),
    70,
  );
  // medium: base 10*5 = 50, *1.5 = 75; timeBonus 60 -> 135
  assert.equal(
    scoreRound({ puzzle: { word: "xxxxx", difficulty: "medium" }, remainingMs: 60000 }),
    135,
  );
  // hard: base 10*6 = 60, *2 = 120; timeBonus 90 -> 210
  assert.equal(
    scoreRound({ puzzle: { word: "xxxxxx", difficulty: "hard" }, remainingMs: 90000 }),
    210,
  );
});

// ---- timeLimitSeconds ------------------------------------------------------
test("timeLimitSeconds", () => {
  assert.equal(timeLimitSeconds("easy"), 45);
  assert.equal(timeLimitSeconds("medium"), 60);
  assert.equal(timeLimitSeconds("hard"), 90);
});

// ---- hashString ------------------------------------------------------------
test("hashString: deterministic and distinguishes inputs", () => {
  assert.equal(hashString("hello"), hashString("hello"));
  assert.notEqual(hashString("hello"), hashString("world"));
  assert.equal(hashString(""), 0);
});
