import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { letterKey } from "../src/logic.js";

const here = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(here, "../data/puzzles.json"), "utf8"));

test("data: every word is lowercase a-z with length 4-8", () => {
  for (const p of data) {
    assert.match(p.word, /^[a-z]+$/, `word not lowercase a-z: ${p.word}`);
    assert.ok(
      p.word.length >= 4 && p.word.length <= 8,
      `word length out of range: ${p.word}`,
    );
  }
});

test("data: every answer list is non-empty and lowercase a-z", () => {
  for (const p of data) {
    assert.ok(
      Array.isArray(p.answers) && p.answers.length > 0,
      `empty answers: ${p.word}`,
    );
    for (const a of p.answers) {
      assert.match(a, /^[a-z]+$/, `answer not lowercase a-z: ${a} (in ${p.word})`);
    }
  }
});

test("data: every answer shares the word's letterKey and none equals the word", () => {
  for (const p of data) {
    const key = letterKey(p.word);
    for (const a of p.answers) {
      assert.equal(
        letterKey(a),
        key,
        `answer ${a} does not share letterKey with ${p.word}`,
      );
      assert.notEqual(a, p.word, `answer equals word: ${p.word}`);
    }
  }
});

test("data: difficulty is one of easy/medium/hard", () => {
  for (const p of data) {
    assert.ok(
      ["easy", "medium", "hard"].includes(p.difficulty),
      `bad difficulty: ${p.difficulty}`,
    );
  }
});

test("data: each difficulty has at least 100 puzzles", () => {
  const counts = { easy: 0, medium: 0, hard: 0 };
  for (const p of data) counts[p.difficulty] += 1;
  assert.ok(counts.easy >= 100, `easy: ${counts.easy}`);
  assert.ok(counts.medium >= 100, `medium: ${counts.medium}`);
  assert.ok(counts.hard >= 100, `hard: ${counts.hard}`);
});
