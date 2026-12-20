# Vetted community sources and security audit record

Audited on 2026-12-20 before synthesizing `/awsome-video`. Every candidate GitHub repository was cloned shallowly into an isolated scratch folder (no `npm install`, no code executed) and scanned across all 2,183 files for:
- Malicious npm/Python lifecycle hooks (`preinstall`, `postinstall`, `prepare`) and non-registry dependencies
- Malicious URLs, URL shorteners, webhooks, and data exfiltration endpoints
- Shell pipe-to-exec (`curl | sh`), credential harvesting (`~/.ssh`, `~/.aws`, keychain), and obfuscated `eval` payloads
- Hidden Unicode tag blocks (`U+E0000..U+E007F`) and bidirectional override prompt-injection attacks

## GitHub repository audit table (11 repos, 2,183 files, 0 critical findings)

| Repository | Files | Audit verdict | Notes | Studio capability adopted |
|---|---|---|---|---|
| `bangtutorial/bang-motion` | 45 | CLEAN (0 crit, 0 high) | 1 benign localhost URL `127.0.0.1:5178` in Playwright frame exporter | Structural Anti-PPT laws, 16+ concept frameworks, structural fingerprint, living camera rig |
| `CK42BB/vox-explainer-skill` | 6 | CLEAN (0 crit, 0 high) | Official Atlas Cloud docs URLs only | VO-first 6-stage documentary pipeline, style-anchor frame lock, subtle 2D cutout parallax |
| `cloveric/claude-drawing-skill` | 449 | CLEAN (0 crit, 0 high) | Pure Python numpy/Pillow procedural art; zero suspicious links | Procedural code painting across editorial, gouache, riso, pastel UI, and blueprint looks |
| `LottieFiles/motion-design-skill` | 21 | CLEAN (0 crit, 0 high) | Official LottieFiles docs only | 3-layer motion model, 4 Motion Personality archetypes, asymmetric enter/exit timing tables |
| `CloudAI-X/threejs-skills` | 15 | CLEAN (0 crit, 0 high) | 13 modular Three.js r186 skills; official threejs.org + jsdelivr only | PBR studio lighting, `EffectComposer` pass ordering, selective `UnrealBloomPass`, MSAA |
| `Vincentwei1021/video-shotcraft` | 1,235 | REVIEW -> SAFE (0 crit) | `prepare` hook runs local `workbench/scripts/gen-index.mjs` (manually inspected: builds static local index only, zero network/exfil); no third-party scripts copied | 124 shot-recipe grammar, beat-locked Remotion workflow, contact-sheet QA |
| `omkamal/animated-diagrams-skill` | 121 | CLEAN (0 crit, 0 high) | Iconify + GSAP + HyperFrames; zero red flags | 5-act semantic SVG choreography, DrawSVG edges with separate arrowheads, MotionPath pulses |
| `cth9191/animate` | 114 | CLEAN (0 crit, 0 high) | Local HTML5 canvas + Chromium/FFmpeg export | Deterministic frame-pure `<canvas>` animation export pattern |
| `charlie947/motion-graphics-skills` | 35 | CLEAN (0 crit, 0 high) | 15 focused motion skills; zero scripts/hooks | Apple Keynote notch spring morph, 3D title sequence review laws, first-10-second proof gate |
| `artemnovitckii/claude-animation-skills` | 109 | CLEAN (0 crit, 0 high) | 16 animation style skills; official ElevenLabs/GSAP/Three.js CDN only | Locked-horizon GLSL procedural shader worlds, accelerating whole-frame hard cuts |
| `haidrrrry/claude-remotion-skill` | 33 | CLEAN (0 crit, 0 high) | Official Remotion/Anthropic docs only | Remotion caption sync, B-roll timing, and deterministic React composition patterns |

## Analyzed benchmark reels (via Obscura + frame-by-frame inspection)

| Benchmark reel | Creator | Duration | Capabilities distilled |
|---|---|---|---|
| `https://www.instagram.com/reels/DhHUWn9OQtt/` | ToggleOps | 77.6 s | 3D perspective architectural keybed, directional blur whip-pans, macro button depression + ripple, live prompt bar, Z-stacked problem cards, curved comparison bars, rolling odometer stat slam |
| `https://www.instagram.com/reels/DhFPY3lA3Xq/` | Nick Saraev | 60.5 s | Meta Muse Video 2 simple director-prompt live-action cinema, 35mm film-strip sprocket framing, blueprint grid backdrops, live path-tracing diagrams, hand-brushed keyword highlights, evidence polaroid cards |
| `https://www.instagram.com/reels/Dg1CoMAon1B/` | Mr. Pynk | 63.1 s | Three-repo studio motion stack (Vox Explainer + Claude Drawing Skill + Bang Motion kinetic openers with real camera swing, push-in, and 3D tilt) |
