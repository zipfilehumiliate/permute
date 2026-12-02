// src/main.js — entry point. Loads the data, creates the game, starts the UI.
// This is the only place that touches Date.now() / performance.now() /
// localStorage / fetch. The game and logic stay pure.
import { createGame } from "./game.js";
import { makeRng } from "./logic.js";
import { createUI } from "./ui.js";

const STORAGE_KEY = "permute.best";

// Every localStorage read and write is wrapped so a missing / blocked storage
// never breaks the game.
function loadBest() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const n = raw == null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function saveBest(score) {
  try {
    localStorage.setItem(STORAGE_KEY, String(score));
  } catch {
    /* storage unavailable — ignore */
  }
}

function showFetchError(container, message) {
  const msg =
    message || "Could not load the puzzle data. Please check the file and reload.";
  container.textContent = "";
  const el = document.createElement("div");
  el.className = "screen error";
  const p = document.createElement("p");
  p.textContent = msg;
  const again = document.createElement("button");
  again.className = "btn btn-primary";
  again.type = "button";
  again.textContent = "Reload";
  again.addEventListener("click", () => {
    try {
      window.location.reload();
    } catch {
      /* ignore */
    }
  });
  el.append(p, again);
  container.appendChild(el);
}

async function main() {
  const container = document.getElementById("app");
  if (!container) return;

  let puzzles;
  try {
    const res = await fetch("./data/puzzles.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    puzzles = await res.json();
    if (!Array.isArray(puzzles) || puzzles.length === 0) {
      throw new Error("The puzzle data is empty or malformed.");
    }
  } catch (err) {
    showFetchError(container, "Sorry — the puzzle data couldn't be loaded.");
    return;
  }

  const game = createGame({
    puzzles,
    rng: makeRng(Date.now()),
    now: () => performance.now(),
  });

  const best = loadBest();
  createUI(container, game, { bestScore: best, saveBest });
}

main();
