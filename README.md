# dsh-W-ppt

**A scenario-first PowerPoint effect coach for DeepSeek Harness.** It turns 77 evidence-audited recipes from the Chinese video channel **感觉鹿PPT** into actionable design guidance — and recommends only when the request, the available assets, and the hard constraints genuinely fit.

`dsh` is a Host-only plugin: it runs locally, calls no external services, and never edits your files. The tool name is **`dsh_w_ppt`**.

## Why this exists

Most “PPT magic” lists are just searchable tips. This library is different:

- **Situation before effect.** It identifies the page job, the design problem, the desired style, the assets available, and the constraints before ranking any technique.
- **No random fallback.** When the request is vague or self-contradictory, it returns `needs_info` and asks the exact questions needed to choose responsibly.
- **Hard constraints are real filters.** “Static only”, “no animation”, “no video”, “native PowerPoint only”, and “only one photo” actually remove incompatible recipes instead of burying them in a warning.
- **Recommendations are explainable.** Every candidate says why it fits; excluded near-misses say why they were withheld; warnings cover assets, add-ins, difficulty, and evidence strength.
- **Honest limits.** A sales-data table is not forced onto the sole table trick (a text-gradient mask). When nothing fits, the tool returns `no_safe_match`.

## Try it

Once installed and enabled, describe the real situation to DSH:

- “Use **dsh-W-ppt** to turn this photo into a premium people-introduction slide. I only have one narrow portrait and don't want it stretched.”
- “Call `dsh_w_ppt`: six team members, want to spotlight the presenter, smooth transitions are fine.”
- “The slide is too crowded and the text is hard to read. Static only, no animation — choose an effect and guide me through it.”
- “A cinematic opening, but only native PowerPoint, no add-ins. What works?”

> **Language:** the tool parses Chinese briefs and structured values, and returns Chinese recipes. Translate English requirements into Chinese keywords/values first. This README is the English project introduction; [`README.zh-CN.md`](README.zh-CN.md) is the original Chinese guide.

## Tool actions

| Action | What it does | Key arguments |
|---|---|---|
| **`recommend`** (preferred) | Diagnosis, ranked candidates, reasons, cautions, and why other options were excluded — without flooding the chat with full steps. | `brief` or structured fields; `maxSkills` defaults to 3 |
| **`plan`** | Everything `recommend` does, plus the **complete** steps, parameters, pitfalls, and acceptance checks for each returned recipe. | `brief` or structured fields; `maxSkills` defaults to 3 |
| `search` | Literal keyword lookup only; not a suitability judgement. | `query`, optional `limit` / `category` |
| `get` | Read the full recipe for 1–5 specific IDs. | `ids`, e.g. `["GJL-056"]` |
| `list` | Browse the catalogue by page or category. | optional `category`, `cursor`, `limit` |

### Structured input

`brief` accepts natural language. When you already know specifics, pass `pageType`, `style`, `assets`, and/or `constraints` too. Values shown below are Chinese because that is the tool's input language.

```json
{
  "action": "recommend",
  "brief": "团队有6个人，要突出主讲人，可以加平滑切换",
  "pageType": "团队介绍",
  "assets": ["多张团队照"],
  "constraints": ["可以加平滑切换"],
  "maxSkills": 3
}
```

```json
{
  "action": "plan",
  "brief": "画面太满，文字看不清，只要静态，不要动画",
  "style": ["简约现代"],
  "maxSkills": 2
}
```

### Three possible outcomes

- **`ready`** — direction is clear and no blocking question remains. Candidates are ordered by fit; follow their reasons and cautions.
- **`needs_info`** — key information is missing or requirements conflict. You get specific follow-up questions and **no recipe suggestions**.
- **`no_safe_match`** — every relevant recipe is excluded by a hard constraint, or the task is outside the library's scope. The response explains which constraint blocked what and suggests a safe next step.

## Representative behaviour

These are actual kinds of outcomes the deterministic rules produce:

| Situation | Outcome |
|---|---|
| One-photo premium business cover, animation allowed | `ready` → dynamic cover recipes first, including a scored overall favourite and easier entry-level alternatives |
| Content page with many points, revealed one by one, one background image | `ready` → **GJL-073**, the stepwise diagonal-mask reveal |
| Tight text, unreadable copy, static only, no animation | `ready` → static/light-motion solutions that address readability; animation-dependent recipes are excluded |
| Multi-photo carousel but animation is forbidden | `no_safe_match` — the relevant carousel recipes all depend on animation or transitions |
| “I'm a beginner, make a cover” | `needs_info` — style and animation permission are still unknown; beginner is a difficulty preference, not a style choice |
| “Make a timeline” | `needs_info` — a page type alone does not confirm motion or desired style |
| Sales data table with many fields; “make text clear” | `no_safe_match` — GJL-077 is not data-table formatting |
| iSlide or external cut-out tool forbidden | dependent recipes are excluded with the dependency named |
| A single photo is mentioned | recorded as a single asset, never misread as “many photos” |

## How the judgement works

1. **Extract facts without inventing them.** Page type, concrete pain point, style, available assets, explicit constraints, and difficulty preference. Counts matter: one photo is singular; two or more are plural. “Not only one” is understood as plural.
2. **Filter real conflicts.** Static-only removes animated and interactive core effects. Native-only removes recipes requiring iSlide; missing video removes video-driven recipes; one photo removes multi-photo setups. “Beginner” is a *preference*: advanced options are down-ranked with explicit warnings and a stated difficulty gap when no beginner option fits.
3. **Score fit.** Page task + pain-point memberships + desired mood + concrete technique terms contribute to the score. A generic word like “PPT” is not evidence of relevance.
4. **Explain each result.** Reasons cite only matches that are true for that individual recipe. A technique word is claimed only when it appears in both the request and that recipe's own content.
5. **Stop when direction is insufficient.** If any unresolved question could change the first choice — missing style, pain point, motion permission, or conflicting constraints — return `needs_info`. A clear pain point can drive selection without naming a page type.

The rules are deterministic: tagged situation profiles for all 77 recipes plus explicit language and constraint handling. No random picker, no hidden LLM call.

## What's inside

- **77/77 works covered**, numbered `GJL-001`–`GJL-077` in channel order, with original title, topic, source, category, steps, parameters, pitfalls, and verification.
- **8 categories:** Animation & Transitions 20, Covers & Endings 16, Cut-outs 16, People & Teams 7, Layout 7, Gradients & Light 5, Image Carousels 5, Tables 1.
- **Evidence grading:**
  - 73 recipes reconstructed from subtitle steps;
  - 1 mixed-evidence card, **GJL-031**, whose missing subtitle passage is marked as reconstructed from the finished demo;
  - 3 demo-observation cards — **GJL-010, GJL-013, GJL-023** — with no narrated step-by-step source. Parameters for these are explicitly lower-confidence and require testing.
- **Independent content audit:** every card was checked against the original OCR subtitles. 17 cards had omissions, misread parameters, or invented-looking precision; all 17 were corrected and passed an independent re-audit. Unreadable OCR values are left as “adjust to the demo”, never filled with a made-up number.
- **Scene tags:** `data/scenario-profiles.json` stores the page, mood, motion, and dependency profile for every ID.

### Known evidence and scope limits

The source is burned-in Chinese subtitle OCR of public videos, not audio transcription. OCR ambiguity is handled conservatively and flagged. Third-party videos and their underlying creative work remain the property of the original creator; this repository ships no video files. Recipes are educational summaries, not copies of the source assets.

## What this plugin is not

- **Not a PPT generator.** It does not create or modify `.pptx` files. It tells an agent how to choose assets, build shapes, set gradients/shadows, and animate them.
- **Not a guarantee for every office suite.** The source videos use PowerPoint. WPS and older versions may expose shape operations, morph transitions, or animation panes differently; verify in your actual app.
- **Not a data-table or chart designer.** GJL-077 uses a borderless table as a text-gradient mask. It is not about sales fields, headers, pivot tables, or charts.
- **Not a generic English prompt parser.** English requests must be translated into Chinese keywords/structured values first. The project README is English; the runtime interface remains Chinese-only.

## Repository layout

```text
dsh-W-ppt/
├─ index.js                    Host registration; exposes tool dsh_w_ppt
├─ lib/core.mjs                Retrieval, card access, recommendation formatting
├─ lib/scenario.mjs            Situation diagnosis, hard filters, ranking, explanations
├─ data/skills.json            77 structured recipe cards
├─ data/scenario-profiles.json Scene profiles for all 77 IDs
├─ docs/77技巧速查表.md          Chinese quick-reference index
├─ locale/{zh,en}.json         Display metadata (English locale states the Chinese-only boundary)
├─ test/core.test.mjs          Regression tests
├─ icon.svg                    Original icon
├─ cordis.patch.yml            DSH bundle patch
├─ README.md                   English introduction (this file)
└─ README.zh-CN.md             Original Chinese guide
```

## Install and develop

Install the local folder or release archive through **DeepSeek Harness → Plugins → Add plugin**, or let the agent call `plugin_manager install_bundle` with this directory.

Requirements: DeepSeek Harness compatible with the range in `package.json`; the tests use Node.js's built-in test runner. There are no runtime dependencies or network calls.

Run the test suite from this directory:

```powershell
node --test test/core.test.mjs
```

Latest packaged release (1.1.1) validation:

- **23/23** bundled regression tests passed;
- independent adversarial re-test passed **59/59 protocol cases**, with 0 failures; 3 English-direct cases were skipped as declared out of contract.

## Provenance

Recipes were distilled from 77 publicly visible works on the WeChat Channels account **感觉鹿PPT** viewed on 2026-12-25. Chinese OCR transcripts and audit notes stay outside the installable package. The plugin is an independent educational tool and is not affiliated with or endorsed by the original creator or by DeepSeek.

## License

Original plugin code and documentation are released under the [MIT License](LICENSE). Third-party video titles, images, and covered techniques remain with their respective owners; no video or third-party media files are included.
