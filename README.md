# Permute

Play it: https://zipfilehumiliate.github.io/permute/

A word game: you get a real word and a time limit to rearrange its letters
into a different real word. Static site, hosted on GitHub Pages.

## Layout

- `QWEN_INSTRUCTIONS.md` – staged build spec for the coding agent
- `data/puzzles.json` – generated puzzle data (do not edit by hand)
- `tools/build_dictionary.py` – generates the data (see below)
- `src/`, `tests/`, `index.html`, `styles.css` – the game (built from the spec)

## Rebuilding the dictionary

```
pip install -r tools/requirements.txt
python tools/build_dictionary.py
```

The first run downloads the English Speller Database (ESDB, formerly SCOWL) at
a pinned commit into `tools/.cache/` (git-ignored) and builds it (about 20 s).
Words are grouped by their sorted letters (two words are permutations of each
other iff their sorted letters match). Puzzle words must be common (ESDB size
<= 40, American spelling) and have at least one reasonably common answer.
Accepted answers come from ESDB size <= 70 in American, British and Canadian
spellings. ESDB's own offensive/vulgar tags, the `better-profanity` list and
`tools/extra_blocklist.txt` are excluded. Tunable parameters are at the top of
the script. Add words to `tools/extra_blocklist.txt` to exclude them.

Current build: 5,274 puzzles (2,070 easy, 2,360 medium, 844 hard), about 350 KB.

## Data sources and licensing

- Word data: English Speller Database (ESDB / SCOWL) by Kevin Atkinson, MIT-like
  licence permitting use, modification, distribution and sale provided the
  notice is kept. The notice is in `NOTICE-ESDB.txt` and must stay with
  `data/puzzles.json`. Only lists of size <= 70 without Australian English are
  used, for which the main notice is all the upstream Copyright file requires.
- `better-profanity` (MIT) is used at build time only, to exclude words.
- This is not legal advice; read upstream `Copyright` if you change the sizes or
  add Australian English.
