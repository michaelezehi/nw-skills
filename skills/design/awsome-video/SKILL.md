---
name: awsome-video
description: Directs studio agency product launches, 3D title sequences, Vox editorial explainers, living UI demos, procedural code animations, and live action commercial hybrids from one brief. Enforces anti slide laws, 16 film frameworks, a 3 second thumb stop proof gate, and deterministic Three.js, GSAP, HyperFrames, and Remotion rendering. Use on /awsome-video or for agency quality films.
---

# /awsome-video: studio-agency video direction and production

Built by combining the highest-craft open-source motion-design systems (11 security-audited GitHub repos and 3 benchmark commercial reels) into one opinionated director pipeline. Every film produced by this skill must look like a hired motion studio built it, never like an auto-playing PowerPoint deck.

## Non-negotiable studio laws

Read `references/anti-slide-laws.md` before writing a single line of scene code. Failing any one rule below requires rebuilding before showing the user:

1. **Zero slide decks.** Three or more `<section>` boxes toggling opacity with eyebrow + headline + body text + static screenshot in a black browser frame is an automatic reject. Scenes change because the camera or physical world moves (dolly, orbit, push-through, object wipe, match-cut, UI component morph), never because one card fades out and another fades in.
2. **Max two text levels per beat.** One short punchy line (5 words or fewer) or one headline number, plus at most one diegetic world label. No kickers, no body paragraphs, no badge piles, no package URLs.
3. **Never paste passive static screenshots.** Product UI must either be rebuilt as live interactive components (typing into a real input box, cursor clicking with spring depression, charts or blooms drawing live, panels expanding into results) or real recorded footage bound deterministically to the timeline (`clip()`) with motivated shot-size changes (wide to close-up to wide).
4. **Never reuse a template or previous film skin.** Every project picks a fresh concept from `references/concept-frameworks.md` and records a 5-part structural fingerprint (`concept | shot count | hero object | opener | closer`). At least 3 of 5 elements must differ from the previous film.
5. **Three motion layers on every shot.** Every frame carries Primary action (what the eye tracks), Secondary motion (responsive shadows, follow-through, micro-physics), and Ambient life (living surface texture, slow gradient/light drift, depth particles). Flat motion means a layer is missing.
6. **Voice and sound are part of the edit, never an afterthought.** Generate voiceover BEFORE animating so spoken word timestamps drive the master clock. Carve the music bed under narration, add sparse tactile hits on hero actions, and allow a clean beat of silence before the final mark lands.
7. **Deterministic frame-pure render.** Every visual, particle, counter, shader, and camera transform is a pure function of timeline time `t` (`window.__timelines` or `window.seek(t)`). Zero `Math.random()`, zero `Date.now()`, zero `repeat: -1`, zero full-viewport CSS `filter: blur()`.
8. **Zero slop.** Pass every spoken line and on-screen caption through `unslop`: no em dashes, no en dashes, no filler buzzwords, plain product language, and no invented prices, stats, or testimonials.

## Routing: pick the right studio engine for the brief

Never force one flat HTML layout onto every request. Match the user's goal to the exact engine in `references/studio-engines.md`:

| User wants | Primary engine | Reference recipe |
|---|---|---|
| Cinematic 3D product reveal, moody lit world, 3D title sequence, hardware or orb centerpiece | **Three.js r186 + EffectComposer + Selective UnrealBloomPass + PBR Studio Lighting** (or Blender Python GPU pass when photoreal meshes are needed) | `references/studio-engines.md` §1 |
| High-converting SaaS launch film, Apple keynote notch / liquid-glass UI, kinetic opener, living UI walkthrough | **Living World GSAP + HyperFrames** (16 non-template concepts, continuous camera rig, rebuilt interactive UI) | `references/studio-engines.md` §2 |
| Documentary / Vox-style editorial explainer, torn-paper collage, halftone charts, film-strip framing, hand-brushed callouts | **Vox Style-Anchor + 2D Parallax Collage Pipeline** (VO-first master clock, locked anchor frame, subtle 2D cutout parallax, burned editorial captions) | `references/studio-engines.md` §3 |
| Stylized hand-painted illustration, 83 art styles in code, technical architecture or maze/path-tracing diagram | **Procedural Code Painting + Semantic SVG DrawSVG / MotionPath** (6 camera rigs, draw-on strokes, data pulses) | `references/studio-engines.md` §4 |
| Photorealistic commercial shots, human actors, real-world film sets, behind-the-scenes cinema B-roll | **Director-Prompt Live-Action Hybrid** (Meta Muse Video 2 on Higgsfield / Veo / Kling simple director prompts + film grain + studio motion overlays) | `references/studio-engines.md` §5 |
| Programmatic data-driven React video, 100+ reusable shot recipes, multi-language SaaS promo | **Remotion + Shotcraft 124-Card Library** (beat-locked cuts, Motion Workbench, SVG `BlurLayer`) | `references/studio-engines.md` §6 |

Hybrid films are encouraged: for example, open with a 4-second Three.js 3D title sequence, cut into a living-UI kinetic product demo, weave a 2-second live-action Muse 2 B-roll cut, and land on an editorial logo build-on.

## Studio production workflow (mandatory 2-gate loop)

Cheap creative judgements happen BEFORE full production. Never burn a full render on an unapproved direction.

### Stage 1: Brand and facts intake
Read the project's brand tokens, logo SVG, fonts, and product code (or ask for hex codes, display font, logo file, target aspect ratio, and verified facts list). Never invent claims, numbers, or generic dark-blue default palettes.

### Stage 2: Gate A (Director's Style Brief + 3 concepts)
Before writing any animation code, write a concise **Director's Style Brief** containing:
- **3 candidate concepts** from `references/concept-frameworks.md` (one sentence each naming the product) and the **1 recommended pick** based on what is most convincing to SEE.
- **Structural fingerprint:** `concept | beat count | hero object | opener | closer`.
- **Engine + Motion Personality** (`Playful`, `Premium`, `Corporate`, or `Energetic` from `references/motion-craft.md`).
- **Palette (with hex + source)**, **display + UI font pairing**, **surface treatment (2+ layers)**, **signature motion move**, and **the one expensive hero moment**.
- **Audio plan:** voiceover script (VO-first), music mood/tempo, and sparse sound marks.

Show Gate A to the user (or proceed directly if the user explicitly said "just build it" / autonomous mode).

### Stage 3: Audio master clock
Generate voiceover clips first (using the project's approved voice or ElevenLabs `with-timestamps` so every word has exact millisecond start/end times). Measure exact clip durations with `ffprobe`. Narration drives beat lengths; never squeeze spoken sentences into arbitrary timers.

### Stage 4: Gate B (First-10-Second Hero Proof)
Build ONLY the opening 3 to 10 seconds first and capture stills at `0.5 s`, `2.0 s`, `4.0 s`, and `8.0 s`. Inspect them with your own eyes against the **Thumb-Stop Checklist**:
- Does frame 1 already feel like a real film, not a slide?
- Can the eye find the focal point in 0.2 seconds?
- Is there zero static screenshot paste and zero 3-tier text clutter?
- Would a stranger stop scrolling in the first 3 seconds?

If the answer to any question is no, throw away the opener and rebuild it before building the rest of the film.

### Stage 5: Full build, sound mix, and deterministic render
Build the remaining beats inside one continuous camera world. Verify with:
- Mechanical anti-slide grep check (`references/anti-slide-laws.md`).
- `npx hyperframes check` (0 lint, runtime, layout, contrast, or audio errors) or Remotion still + blackdetect/scene-spike scan.
- Audio mix: carve music bed under voiceover, place sparse hits on macro actions only, land the final chord cleanly.
- Render final MP4 (`H.264 yuv420p CRF 18 to 21, AAC 160k to 192k, +faststart`) + best-frame poster `.webp` + contact sheet visual QA before handoff.

## Reference files

| File | When to read |
|---|---|
| `references/anti-slide-laws.md` | Always, before authoring any scene or reviewing frames |
| `references/concept-frameworks.md` | At Stage 2, to pick 3 candidate concepts and lock a fresh structural fingerprint |
| `references/studio-engines.md` | At Stage 2 and Stage 4, for concrete code recipes across all 6 engines |
| `references/motion-craft.md` | Before choreographing timing, easing, 3-layer depth, camera shot sizes, and sound |
| `references/vetted-sources.md` | Audit record of the 11 security-scanned GitHub repos and 3 benchmark reels |
