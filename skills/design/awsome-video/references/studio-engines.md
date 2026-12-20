# Studio production engines: vetted recipes and technical stacks

Pick the exact engine that matches the brief. Every recipe below is deterministic, offline-safe once assets are staged, and vetted against our security audit.

## 1. Cinematic 3D & Shaders (Three.js r186 + PBR + Selective Bloom + GLSL)

Best for: 3D product reveals, lit architectural worlds, 3D title sequences, hardware/emblem showcases, procedural GLSL horizon films.

- **Renderer setup:** `THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })`, `renderer.toneMapping = THREE.ACESFilmicToneMapping`, `renderer.toneMappingExposure = 1.05`, `renderer.outputColorSpace = THREE.SRGBColorSpace`.
- **Studio lighting rig (never flat ambient):**
  - Key light (`DirectionalLight` or `RectAreaLight` softbox) at 45 degrees off camera, casting crisp soft shadows (`PCFSoftShadowMap`).
  - Cool rim light behind the hero mesh to carve silhouette separation from dark backgrounds.
  - Subtle environment map (`PMREMGenerator` + `RoomEnvironment`) so metallic/glass surfaces carry real reflections.
- **Post-processing chain (strict order):**
  1. `EffectComposer` with `HalfFloatType` render target (`samples: 4` MSAA).
  2. `RenderPass(scene, camera)`
  3. Linear effects: `UnrealBloomPass` (subtle: `strength: 0.45 to 0.85`, `radius: 0.35`, `threshold: 0.82` so only emissive highlights bloom, NEVER white body text; use selective bloom layers when text shares the 3D scene) and/or `BokehPass` shallow DOF.
  4. `SMAAPass()`
  5. `OutputPass()` (always last, applies ACES tone mapping + sRGB conversion once).
- **Deterministic seek contract:** Drive camera spline (`CatmullRomCurve3.getPointAt(u)`), shader uniform `uTime`, rain/particle positions (seeded PRNG), and mesh rotations purely from `window.seek(t)` or HyperFrames `hf-seek` event. Zero `requestAnimationFrame` delta drift during export.
- **Locked-horizon procedural worlds (GLSL):** Keep a single mathematical horizon curve fixed across cuts, render procedural sky ramps + `fbm`/`voronoi` terrain relief + directional sunlight shadows in fragment shaders, and accelerate hard cuts on whole frames into one clean serif title.

## 2. Living UI & Kinetic Openers (GSAP + HyperFrames / Bang Motion Rig)

Best for: SaaS launch films, Apple keynote notch/glass promos, interactive product walkthroughs.

- **Single shared camera rig (`#world`):** Place all elements inside a 3D perspective stage (`perspective: 1400px; transform-style: preserve-3d`) controlled by one paused GSAP timeline on `window.__timelines`.
- **Rebuilt live UI (not static PNGs):**
  - Recreate the hero product component in crisp HTML/SVG/CSS with the app's exact fonts, colors, radii, and spacing.
  - Animate real user actions: cursor enters (`0.38 s`, `power2.out`) -> types into a real input box -> button depresses (`scale: 0.93`, `0.09 s`) -> spring rebound (`back.out(2)`) + ripple ring -> component smoothly morphs or expands into the live result (chart bars via `scaleX`, SVG petals unfolding, checklist ticking).
- **Real footage integration:** When showing actual screen recordings, follow `~/.claude/references/video-zoom-flow.md` (1.25x gentle push, 40% centre bias, hold 0.9 s, slower blurred pull-out) and `~/.claude/references/video-kinetic-edit.md` (3D tilted glass stage, SVG directional `feGaussianBlur` whip-pans, macro presses, rolling odometer counters). Never apply CSS `filter: blur()` to a full-viewport layer in Chromium (causes tiled mosaic artifacts); always use SVG `<feGaussianBlur>`.
- **Deterministic export:** Run `npx hyperframes check` (zero errors across lint, runtime, layout, contrast, and audio) then `npx hyperframes render`.

## 3. Vox Editorial Collage & Documentary Explainer

Best for: Category explainers, investigative product stories, documentary shorts, educational essays.

- **VO-first 6-stage pipeline:** `1. Script (beat-by-beat JSON) -> 2. Voiceover (measure exact durations via ffprobe) -> 3. Style-Anchor Keyframes -> 4. Subtle 2D Motion / Parallax -> 5. Instrumental Score -> 6. Local FFmpeg Assembly`.
- **Style-anchor consistency:** Generate beat 1 as the master visual anchor (paper texture, cutout white border width, halftone dot scale, 1 bold brand accent color, generous margins). Every subsequent visual references that exact anchor so palette, grain, and collage framing never drift.
- **Editorial motion grammar (from Vox + Nick Saraev reels):**
  - Subtle 2D camera push/pull, parallax drift between cutout foreground and paper background, archival cards sliding in with crisp shadows.
  - Optional 35mm film-strip sprocket rails framing embedded video evidence.
  - Hand-brushed highlighter swooshes (`stroke-dashoffset`) under 1 to 2 keywords on key headlines.
  - Evidence mini-cards (polaroids, search `0 found` proofs, stat stamps) popping in synced to exact spoken phrases.
- **Explicit motion guardrails:** When animating collage stills via image-to-video, forbid camera shake, 3D face morphing, warped typography, and style drift; keep elements as crisp flat paper cutouts.

## 4. Procedural Code Illustration & Animated Diagrams

Best for: Stylized editorial artwork without image-model artifacts, architecture flows, sequence diagrams, concept mazes, and technical walkthroughs.

- **Procedural painting in code:** Render rich painterly textures (gouache, dry-brush blocks, halftone newsprint, risograph, isometric 2.5D, pastel UI, Flexoki paper, blueprint) directly via Python (`numpy` + `Pillow`) or HTML5 `<canvas>` so draw-on frames and animated loops stay 100% crisp and deterministic.
- **Semantic SVG diagram choreography (5 acts):**
  1. **Establish:** Blueprint or editorial grid appears with gentle focal lighting.
  2. **Build:** Nodes (`#node-*`) enter with staggered spring/ease momentum matching style personality.
  3. **Connect:** Edges (`#edge-*`) draw along their path (`stroke-dasharray` / `stroke-dashoffset` or `DrawSVG`), with separate `.edge-head` arrows popping cleanly at arrival (never `marker-end`, which breaks draw-on).
  4. **Flow & Focus:** Data pulses travel along paths (`MotionPath`) while the camera rig executes guided-tour pan/zoom onto the critical bottleneck.
  5. **Resolve:** Pull back to full system view and hold at least 1.2 s.

## 5. Photorealistic Live-Action Director Hybrid (Muse Video 2 / Higgsfield / Veo / Kling)

Best for: Commercials requiring believable human actors, real environments, film-set behind-the-scenes, or cinematic emotional bookends.

- **Simple director-prompt principle (Meta Muse Video 2 grammar):** Short, concrete scene intent beats bloated 80-word prompt soup. State subject, era/setting, and camera intent cleanly (for example: *"Shoot a 6-second commercial opening of two tired startup founders in a glass conference room at dusk, 35mm film grain, warm practical lamps, slow dolly in"*). Let the director model compose natural acting, continuity, and readable real-world signage.
- **Hybrid assembly:** Cut 2 to 4 second live-action clips tightly against living UI and kinetic typography in HyperFrames or Remotion so real human emotion anchors the software proof. Always conform frame rate (30 fps), color temperature, and subtle grain across live-action and motion-graphic cuts so the seam disappears.

## 6. Programmatic React Video (Remotion + Shotcraft 124-Card Library)

Best for: Multi-language SaaS video suites, personalized data videos, complex React component animations, or pipelines using `video-shotcraft` shot recipe cards.

- **Workflow:** `Understand -> Styleframe -> Shot Map Table (# | time | shot card | copy | asset) -> Capture -> Build Shots (verify each via remotion still) -> Sound -> Contact Sheet QA -> Deliver`.
- **macOS rendering discipline:** Pass system Chrome executable, keep `--concurrency=1` to prevent Chromium GPU mosaic corruption, use SVG `BlurLayer` instead of CSS `filter: blur()` on full-frame layers, and run `blackdetect` plus scene-spike QA on every final render.
