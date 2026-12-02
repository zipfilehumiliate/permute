// src/ui.js — DOM rendering and event wiring for the Permute game.
// Rules of thumb:
//  - Use textContent (never innerHTML) for anything from data or user input.
//  - The displayed timer is derived from the clock, never decremented by us.
//  - localStorage access is done by the caller (main.js); everything here is
//    guarded so the UI works even if storage is unavailable.
import { timeLimitSeconds } from "./logic.js";

// Plain, blame-free wording for each rejection reason.
const REASONS = {
  empty: "Type an answer and then submit.",
  same_word: "That's the word you're given — try a different one.",
  wrong_letters: "Use all of the shown word's letters — rearrange them.",
  not_a_word: "Not a word — try a different arrangement of the letters.",
};

export function createUI(container, game, { bestScore = null, saveBest } = {}) {
  let currentBest = bestScore;
  let screen = null;
  let rafId = null;
  let fullMs = 1; // total time for the current round, for the timer bar

  // ---- tiny element helper (textContent only) -----------------------------
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k.startsWith("on") && typeof v === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (v === false) {
          continue;
        } else if (v === true) {
          node.setAttribute(k, "");
        } else {
          node.setAttribute(k, v);
        }
      }
    }
    if (children) {
      for (const c of children) {
        if (c == null) continue;
        node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
      }
    }
    return node;
  }

  // ---- start screen ------------------------------------------------------
  const startBest = el("p", { class: "best", text: "" });
  const startScreen = el("div", { class: "screen start" }, [
    el("h1", { class: "title", text: "Permute" }),
    el("p", { class: "rules", text: "Make a different word from the same letters before the timer runs out." }),
    startBest,
    el("button", { class: "btn btn-primary", type: "button", text: "Start", onclick: onStart }),
  ]);

  // ---- playing screen ----------------------------------------------------
  const tiles = el("div", { class: "tiles", "aria-label": "puzzle word" });
  const timerText = el("div", { class: "timer-text", text: "0s" });
  const timerFill = el("div", { class: "timer-fill" });
  const timerBar = el("div", { class: "timer-bar" }, [timerFill]);
  const roundEl = el("span", { class: "round", text: "Round 1 of 5" });
  const scoreEl = el("span", { class: "score", text: "Score: 0" });
  const input = el("input", {
    class: "answer-input",
    id: "answer",
    type: "text",
    placeholder: "type an anagram",
    autocomplete: "off",
    autocapitalize: "off",
    autocorrect: "off",
    spellcheck: "false",
    inputmode: "text",
    "aria-label": "your answer",
  });
  const feedback = el("p", { class: "feedback", "aria-live": "polite", text: "" });
  const form = el(
    "form",
    { class: "answer", onsubmit: (e) => { e.preventDefault(); onSubmit(); } },
    [
      input,
      el("button", { class: "btn btn-primary", type: "submit", text: "Submit" }),
      el("button", { class: "btn btn-secondary", type: "button", text: "Give up", onclick: onGiveUp }),
    ],
  );
  const playingScreen = el("div", { class: "screen playing" }, [
    el("div", { class: "hud" }, [roundEl, scoreEl]),
    el("div", { class: "board" }, [
      tiles,
      el("div", { class: "timer" }, [timerBar, timerText]),
      form,
      feedback,
    ]),
  ]);

  // ---- round result screen -----------------------------------------------
  const resultTitle = el("h2", { class: "result-title", text: "" });
  const resultDetail = el("p", { class: "result-detail", text: "" });
  const answersEl = el("div", { class: "answers" });
  const nextBtn = el("button", { class: "btn btn-primary", type: "button", text: "Next round", onclick: onNext });
  const resultScreen = el("div", { class: "screen result" }, [
    resultTitle,
    resultDetail,
    answersEl,
    nextBtn,
  ]);

  // ---- game over screen --------------------------------------------------
  const finalScore = el("p", { class: "final-score", text: "" });
  const bestMsg = el("p", { class: "best-msg", text: "" });
  const playAgainBtn = el("button", { class: "btn btn-primary", type: "button", text: "Play again", onclick: onStart });
  const gameoverScreen = el("div", { class: "screen gameover" }, [
    el("h2", { class: "title", text: "Game over" }),
    finalScore,
    bestMsg,
    playAgainBtn,
  ]);

  const screens = {
    start: startScreen,
    playing: playingScreen,
    result: resultScreen,
    gameover: gameoverScreen,
  };
  for (const node of Object.values(screens)) {
    node.hidden = true;
    container.appendChild(node);
  }

  // ---- timer loop --------------------------------------------------------
  function startLoop() {
    if (rafId !== null) return;
    const frame = () => {
      game.tick();
      const st = game.getState();
      if (st.status === "playing") {
        updateCountdown(st.remainingMs);
        rafId = requestAnimationFrame(frame);
      } else {
        rafId = null;
        if (st.status === "round_won" || st.status === "round_lost") {
          showResult();
        }
      }
    };
    rafId = requestAnimationFrame(frame);
  }
  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function updateCountdown(remainingMs) {
    const secs = Math.ceil(remainingMs / 1000);
    timerText.textContent = `${secs}s`;
    const frac = fullMs > 0 ? remainingMs / fullMs : 0;
    timerFill.style.width = `${Math.max(0, Math.min(1, frac)) * 100}%`;
  }

  // ---- screen transitions ------------------------------------------------
  function switchScreen(name) {
    for (const [n, node] of Object.entries(screens)) {
      node.hidden = n !== name;
    }
  }

  function showStart() {
    if (screen === "start") return;
    screen = "start";
    stopLoop();
    startBest.textContent = currentBest != null ? `Best score: ${currentBest}` : "";
    switchScreen("start");
    startScreen.querySelector("button").focus();
  }

  function goPlaying() {
    if (screen === "playing") return;
    screen = "playing";
    const st = game.getState();
    if (st.status !== "playing" || !st.puzzle) return;
    fullMs = timeLimitSeconds(st.puzzle.difficulty) * 1000;
    // word as individual letter tiles
    tiles.replaceChildren();
    for (const ch of st.puzzle.word) {
      tiles.appendChild(el("span", { class: "tile", text: ch }));
    }
    roundEl.textContent = `Round ${st.round} of ${st.totalRounds}`;
    scoreEl.textContent = `Score: ${st.totalScore}`;
    input.value = "";
    feedback.textContent = "";
    updateCountdown(st.remainingMs);
    switchScreen("playing");
    input.focus();
    startLoop();
  }

  function showResult() {
    if (screen === "result") return;
    screen = "result";
    stopLoop();
    const st = game.getState();
    answersEl.replaceChildren();
    if (st.status === "round_won") {
      resultTitle.textContent = "Nice!";
      resultDetail.textContent = `+${st.lastRoundScore} points`;
    } else {
      resultTitle.textContent = "Time's up";
      resultDetail.textContent = `The word was “${st.puzzle.word}”.`;
      answersEl.appendChild(el("span", { class: "answers-label", text: "Possible answers: " }));
      for (const a of st.puzzle.answers.slice(0, 5)) {
        answersEl.appendChild(el("span", { class: "answer-chip", text: a }));
      }
    }
    nextBtn.textContent = st.round >= st.totalRounds ? "See results" : "Next round";
    switchScreen("result");
    nextBtn.focus();
  }

  function showGameOver() {
    if (screen === "gameover") return;
    screen = "gameover";
    stopLoop();
    const st = game.getState();
    const score = st.totalScore;
    let msg;
    if (currentBest == null) {
      // First completed game: establish the baseline (not a "new best").
      currentBest = score;
      try {
        if (saveBest) saveBest(score);
      } catch {
        /* storage may be unavailable; ignore */
      }
      msg = `Best score: ${score}`;
    } else if (score > currentBest) {
      currentBest = score;
      try {
        if (saveBest) saveBest(score);
      } catch {
        /* storage may be unavailable; ignore */
      }
      msg = "New best score!";
    } else {
      msg = `Best: ${currentBest}`;
    }
    finalScore.textContent = `Your score: ${score}`;
    bestMsg.textContent = msg;
    switchScreen("gameover");
    playAgainBtn.focus();
  }

  // ---- events ------------------------------------------------------------
  function onStart() {
    game.start();
    goPlaying();
  }

  function onSubmit() {
    const res = game.submit(input.value);
    const st = game.getState();
    // Only react while still playing; the loop handles the transition out.
    if (st.status === "playing") {
      feedback.textContent = REASONS[res.reason] || "Not that one — try again.";
      input.value = "";
      input.focus();
    }
  }

  function onGiveUp() {
    game.giveUp();
    // The loop will catch the transition to round_lost.
  }

  function onNext() {
    game.next();
    const st = game.getState();
    if (st.status === "game_over") {
      showGameOver();
    } else {
      goPlaying();
    }
  }

  // ---- boot --------------------------------------------------------------
  showStart();
}
