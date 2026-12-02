// src/game.js — game state machine.
// Pure: time (`now`) and randomness (`rng`) are injected by the caller, so
// this module never calls Date.now(), performance.now() or Math.random()
// directly and imports nothing from the DOM.
import { checkAnswer, pickPuzzle, scoreRound, timeLimitSeconds } from "./logic.js";

// Round 1-2 easy, 3-4 medium, round 5 hard.
const DIFFICULTIES = ["easy", "easy", "medium", "medium", "hard"];
const TOTAL_ROUNDS = DIFFICULTIES.length; // 5

export function createGame({ puzzles, rng, now }) {
  let status = "idle";
  let round = 0;
  let totalScore = 0;
  let lastRoundScore = 0;
  let currentPuzzle = null;
  let deadline = 0;
  const usedWords = new Set();

  function beginRound() {
    round += 1;
    const difficulty = DIFFICULTIES[round - 1];
    currentPuzzle = pickPuzzle(puzzles, difficulty, rng, usedWords);
    usedWords.add(currentPuzzle.word);
    deadline = now() + timeLimitSeconds(difficulty) * 1000;
    lastRoundScore = 0;
    status = "playing";
  }

  function getState() {
    return {
      status,
      round,
      totalRounds: TOTAL_ROUNDS,
      // puzzle is null only while idle.
      puzzle: status === "idle" ? null : currentPuzzle,
      deadline,
      totalScore,
      lastRoundScore,
      // Always derived from the clock; never negative.
      remainingMs: Math.max(0, deadline - now()),
    };
  }

  // From idle or game_over: reset the score and begin round 1.
  function start() {
    if (status !== "idle" && status !== "game_over") {
      return { ok: false, reason: "invalid_state" };
    }
    totalScore = 0;
    usedWords.clear();
    round = 0;
    status = "idle";
    beginRound();
    return { ok: true, reason: "ok" };
  }

  // Only valid while playing.
  function submit(input) {
    if (status !== "playing") {
      return { ok: false, reason: "invalid_state" };
    }
    // Timer cannot be gamed: a submission at or after the deadline loses the
    // round and is not accepted, even if it was correct.
    if (now() >= deadline) {
      status = "round_lost";
      return { ok: false, reason: "time_up" };
    }
    const result = checkAnswer(currentPuzzle, input);
    if (result.ok) {
      const remainingMs = deadline - now();
      lastRoundScore = scoreRound({ puzzle: currentPuzzle, remainingMs });
      totalScore += lastRoundScore;
      status = "round_won";
      return { ok: true, reason: "ok" };
    }
    // Not correct: stay playing and report why.
    return { ok: false, reason: result.reason };
  }

  // Safe to call as often as you like.
  function tick() {
    if (status === "playing" && now() >= deadline) {
      status = "round_lost";
    }
  }

  // From playing, lose the round.
  function giveUp() {
    if (status !== "playing") {
      return { ok: false, reason: "invalid_state" };
    }
    status = "round_lost";
    return { ok: true, reason: "ok" };
  }

  // From round_won or round_lost: end the game or begin the next round.
  function next() {
    if (status !== "round_won" && status !== "round_lost") {
      return { ok: false, reason: "invalid_state" };
    }
    if (round >= TOTAL_ROUNDS) {
      status = "game_over";
      return { ok: true, reason: "ok" };
    }
    beginRound();
    return { ok: true, reason: "ok" };
  }

  return { getState, start, submit, tick, giveUp, next };
}
