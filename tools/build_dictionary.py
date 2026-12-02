#!/usr/bin/env python3
"""
Build data/puzzles.json for the word-permutation game from OPEN-LICENSED data.

Source: the English Speller Database (ESDB, formerly SCOWL) by Kevin Atkinson,
https://github.com/en-wl/wordlist, pinned to a fixed commit. Its licence is
MIT-like (use, copy, modify, distribute and sell, with the notice kept; see
NOTICE-ESDB.txt). We only use word lists of size <= 70 without Australian
English, for which the main notice is all that is required.

The math, briefly:
  Two words are permutations of each other iff their letter multisets are
  equal, i.e. iff their letters sorted give the same "canonical key".
  Grouping words by that key partitions the list into equivalence classes.
  A word is a playable puzzle iff its class has another member.

ESDB gives every word a SIZE: smaller = more common (35 small, 50 medium,
60 default spell-check dictionary, 70 large). We use it twice:
  * puzzle words must be common (size <= PUZZLE_MAX_SIZE, American spelling)
  * accepted answers may be rarer (size <= ANSWER_MAX_SIZE, American, British
    and Canadian spellings), so players are rarely rejected for a real word.

Usage:
  pip install -r tools/requirements.txt
  python tools/build_dictionary.py     # downloads + builds ESDB on first run
Output:
  data/puzzles.json, data/build_report.txt
"""
import io
import json
import re
import subprocess
import sys
import tarfile
import urllib.request
from collections import defaultdict
from pathlib import Path

from better_profanity import profanity

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "tools" / ".cache"
OUT = ROOT / "data" / "puzzles.json"
REPORT = ROOT / "data" / "build_report.txt"
EXTRA_BLOCK = ROOT / "tools" / "extra_blocklist.txt"  # hand-maintained

ESDB_COMMIT = "f7f278cd811efadb2439be5e514b7eacfe099444"
ESDB_URL = f"https://codeload.github.com/en-wl/wordlist/tar.gz/{ESDB_COMMIT}"

# ---- tunable parameters ---------------------------------------------------
MIN_LEN, MAX_LEN = 4, 8       # puzzle word length range
PUZZLE_MAX_SIZE = 40          # puzzle word must be at least this common
ANSWER_MAX_SIZE = 70          # largest ESDB size accepted as an answer
FAIR_ANSWER_MAX_SIZE = 50     # at least one answer must be this common
SIZES = [35, 40, 50, 60, 65, 70]  # ESDB sizes that exist, ascending
AMERICAN = "A"
ALL_SPELLINGS = "A,B,Z,C"     # American, British -ise, British -ize, Canadian
# ---------------------------------------------------------------------------


def ensure_esdb() -> Path:
    """Download (pinned commit) and build the ESDB database if not cached."""
    esdb = CACHE / f"wordlist-{ESDB_COMMIT}"
    if not (esdb / "scowl.db").exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        if not esdb.exists():
            print(f"Downloading ESDB {ESDB_COMMIT[:8]} ...", file=sys.stderr)
            data = urllib.request.urlopen(ESDB_URL).read()
            with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tf:
                tf.extractall(CACHE)
        print("Building ESDB database (about 20 s) ...", file=sys.stderr)
        subprocess.run(["make"], cwd=esdb, check=True, capture_output=True)
    return esdb


def word_list(esdb: Path, size: int, spellings: str, extra=()) -> list[str]:
    cmd = [
        sys.executable, "scowl", "--db", "scowl.db", "word-list",
        str(size), spellings, "1",
        "--wo-poses=abbr",   # no abbreviations
        "--categories=",     # no roman numerals / hacker slang
        *extra,
    ]
    res = subprocess.run(cmd, cwd=esdb, check=True, capture_output=True, text=True)
    return res.stdout.split("\n")


def levels(esdb: Path, spellings: str) -> dict[str, int]:
    """Map each lowercase a-z word to the smallest ESDB size containing it."""
    out: dict[str, int] = {}
    for size in SIZES:
        if size > ANSWER_MAX_SIZE:
            break
        for line in word_list(esdb, size, spellings):
            if re.fullmatch(r"[a-z]+", line) and line not in out:
                out[line] = size
    return out


def offensive(esdb: Path) -> set[str]:
    """Words ESDB itself marks as offensive or vulgar (any strength)."""
    flags = ["--nosuggest",
             "vulgar-1,vulgar-2,vulgar-3,offensive-1,offensive-2,offensive-3"]
    bad = set()
    for line in word_list(esdb, ANSWER_MAX_SIZE, ALL_SPELLINGS, flags):
        if line.endswith("/!"):
            w = line[:-2].lower()
            if re.fullmatch(r"[a-z]+", w):
                bad.add(w)
    return bad


def key(word: str) -> str:
    """Canonical form: letters sorted. Equal keys <=> permutations."""
    return "".join(sorted(word))


def difficulty(word: str, answers: list[str], lvl: dict[str, int]) -> str:
    """Heuristic tier from word length and how findable the best answer is."""
    best = min(lvl[a] for a in answers)
    score = {4: 0, 5: 0, 6: 1, 7: 2, 8: 3}[len(word)]
    score += 0 if best <= 40 else (1 if best <= 50 else 2)
    score += 0 if len(answers) >= 3 else 1
    if score <= 1:
        return "easy"
    if score <= 3:
        return "medium"
    return "hard"


def main() -> None:
    esdb = ensure_esdb()
    profanity.load_censor_words()
    blocked = {str(b).lower() for b in profanity.CENSOR_WORDSET}
    blocked |= offensive(esdb)
    blocked |= set(EXTRA_BLOCK.read_text(encoding="utf-8").split())

    lvl_all = levels(esdb, ALL_SPELLINGS)   # accepted answers
    lvl_us = levels(esdb, AMERICAN)         # puzzle words (American only)

    groups: dict[str, list[str]] = defaultdict(list)
    for w in lvl_all:
        if MIN_LEN <= len(w) <= MAX_LEN:
            groups[key(w)].append(w)

    puzzles = []
    n_classes_multi = 0
    for members in groups.values():
        if len(members) < 2:
            continue
        n_classes_multi += 1
        members.sort()
        for w in members:
            if w not in lvl_us or lvl_us[w] > PUZZLE_MAX_SIZE or w in blocked:
                continue
            answers = [m for m in members if m != w and m not in blocked]
            # Fairness: at least one reasonably common AMERICAN answer, so a
            # puzzle is never solvable only by a spelling variant (liter/litre).
            if not any(
                a in lvl_us and lvl_us[a] <= FAIR_ANSWER_MAX_SIZE for a in answers
            ):
                continue
            answers.sort(key=lambda a: (lvl_all[a], a))  # most common first
            puzzles.append(
                {"word": w, "answers": answers,
                 "difficulty": difficulty(w, answers, lvl_all)}
            )

    puzzles.sort(key=lambda p: (len(p["word"]), p["word"]))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(puzzles, separators=(",", ":")), encoding="utf-8")

    by_diff = defaultdict(int)
    by_len = defaultdict(int)
    for p in puzzles:
        by_diff[p["difficulty"]] += 1
        by_len[len(p["word"])] += 1
    lines = [
        f"source: ESDB commit {ESDB_COMMIT}",
        f"accepted words (size<={ANSWER_MAX_SIZE}, a-z): {len(lvl_all)}",
        f"anagram classes with >=2 members (len {MIN_LEN}-{MAX_LEN}): {n_classes_multi}",
        f"puzzles: {len(puzzles)}",
        f"by difficulty: {dict(by_diff)}",
        f"by length: {dict(sorted(by_len.items()))}",
        f"output size: {OUT.stat().st_size} bytes",
        f"params: len {MIN_LEN}-{MAX_LEN}, puzzle size<={PUZZLE_MAX_SIZE}, "
        f"answer size<={ANSWER_MAX_SIZE}, fair answer size<={FAIR_ANSWER_MAX_SIZE}",
    ]
    REPORT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
