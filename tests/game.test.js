import test from "node:test";
import assert from "node:assert/strict";
import { createGame } from "../src/game.js";
import { scoreRound } from "../src/logic.js";

// A hand-made puzzle set (game tests must not read the real data file).
// Each difficulty has at least the rounds it needs, all with distinct words.
const puzzles = [
  { word: "able", answers: ["bale", "bael", "albe", "blae"], difficulty: "easy" },
  { word: "ache", answers: ["each"], difficulty: "easy" },
  { word: "acre", answers: ["care", "race", "acer"], difficulty: "medium" },
  { word: "acts", answers: ["cast", "cats", "scat"], difficulty: "medium" },
  { word: "aged", answers: ["dega", "gade"], difficulty: "hard" },
];

// A clock we control, plus a deterministic rng that always picks the first
// available puzzle in a difficulty (so sequences are predictable).
function makeClock(start = 1000) {
  let t = start;
  return {
    now: () => t,
    set: (v) => { t = v; },
    advance: (d) => { t += d; },
  };
}

const rng = () => 0;

// ---- full win path through all 5 rounds -----------------------------------
test("full win path reaches game_over with the expected total", () => {
  const clock = makeClock(1000);
  const game = createGame({ puzzles, rng, now: clock.now });
  game.start();

  let expectedTotal = 0;
  for (let i = 0; i < 5; i++) {
    const st = game.getState();
    assert.equal(st.status, "playing", `round ${i + 1} should be playing`);
    expectedTotal += scoreRound({
      puzzle: st.puzzle,
      remainingMs: st.deadline - clock.now(),
    });
    const res = game.submit(st.puzzle.answers[0]);
    assert.equal(res.ok, true);
    assert.equal(game.getState().status, "round_won");
    game.next();
  }
  const final = game.getState();
  assert.equal(final.status, "game_over");
  assert.equal(final.totalScore, expectedTotal);
});

// ---- deadline is not gameable --------------------------------------------
test("a correct answer submitted exactly at the deadline is rejected and the round is lost", () => {
  const clock = makeClock(1000);
  const game = createGame({ puzzles, rng, now: clock.now });
  game.start();
  const st = game.getState();
  clock.set(st.deadline); // now() === deadline
  const res = game.submit(st.puzzle.answers[0]);
  assert.equal(res.ok, false);
  assert.equal(game.getState().status, "round_lost");
});

// ---- tick -----------------------------------------------------------------
test("tick moves to round_lost after the deadline and is a no-op afterwards", () => {
  const clock = makeClock(1000);
  const game = createGame({ puzzles, rng, now: clock.now });
  game.start();
  const st = game.getState();
  assert.equal(st.status, "playing");
  clock.set(st.deadline + 1); // past the deadline
  game.tick();
  assert.equal(game.getState().status, "round_lost");
  game.tick(); // must not change anything
  assert.equal(game.getState().status, "round_lost");
});

// ---- wrong answers keep playing ------------------------------------------
test("wrong answers (every rejection reason) keep the game playing", () => {
  const clock = makeClock(1000);
  const game = createGame({ puzzles, rng, now: clock.now });
  game.start();

  // wrong letters
  assert.equal(game.submit("zzzz").ok, false);
  assert.equal(game.getState().status, "playing");
  // right letters, wrong word (not in answers)
  assert.equal(game.submit("labe").ok, false);
  assert.equal(game.getState().status, "playing");
  // empty
  assert.equal(game.submit("").ok, false);
  assert.equal(game.getState().status, "playing");
  // the shown word itself
  assert.equal(game.submit("able").ok, false);
  assert.equal(game.getState().status, "playing");
});

// ---- no puzzle repeats within a game --------------------------------------
test("no puzzle repeats within one game", () => {
  const clock = makeClock(1000);
  const game = createGame({ puzzles, rng, now: clock.now });
  game.start();

  const seen = [];
  for (let i = 0; i < 5; i++) {
    const st = game.getState();
    seen.push(st.puzzle.word);
    game.submit(st.puzzle.answers[0]); // win (now is before the deadline)
    game.next();
  }
  assert.equal(game.getState().status, "game_over");
  assert.equal(new Set(seen).size, seen.length, "a puzzle repeated");
});

// ---- invalid-state calls do not throw and do not change state -----------
test("invalid-state calls do not throw and do not change state", () => {
  const clock = makeClock(1000);
  const game = createGame({ puzzles, rng, now: clock.now });

  // idle: submit / next / giveUp are invalid
  assert.deepEqual(game.submit("x"), { ok: false, reason: "invalid_state" });
  assert.deepEqual(game.next(), { ok: false, reason: "invalid_state" });
  assert.deepEqual(game.giveUp(), { ok: false, reason: "invalid_state" });
  assert.equal(game.getState().status, "idle");

  // start is valid from idle -> playing
  game.start();
  assert.equal(game.getState().status, "playing");

  // playing: start is invalid
  assert.deepEqual(game.start(), { ok: false, reason: "invalid_state" });
  assert.equal(game.getState().status, "playing");

  // give up -> round_lost
  game.giveUp();
  assert.equal(game.getState().status, "round_lost");

  // round_lost: submit is invalid
  assert.deepEqual(game.submit("x"), { ok: false, reason: "invalid_state" });

  // next -> next round (playing)
  game.next();
  assert.equal(game.getState().status, "playing");

  // playing: start still invalid
  assert.deepEqual(game.start(), { ok: false, reason: "invalid_state" });
});
