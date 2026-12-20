# Anti-slide laws: mechanical checks that stop PowerPoint output

Technical correctness (clean HTML, zero console errors, smooth 30 fps) still fails completely if the video feels like a narrated slide deck. Video does not explain with paragraphs; it states one visual punch per beat and lets camera movement, living UI, and sound carry the emotion.

## Mechanical code checks (run before every render)

1. **Opacity-swapped sections = slide deck.**
   Check your HTML for 3 or more `<section>` or `.scene` wrappers toggled via `opacity`/`autoAlpha`. If scenes appear and disappear in place instead of transitioning through camera movement (dolly, whip, push-through, object wipe, UI morph, or locked-horizon cut), rebuild the camera rig.
2. **Three-tier text hierarchy = slide deck.**
   Count visible text tiers in any frame: eyebrow/kicker + headline + subtitle/body + badge chips is a corporate slide. Cap every beat at **2 tiers maximum**: one big statement (5 words or fewer) or headline number, plus at most one compact diegetic label.
3. **Static screenshot in a chrome box = slide deck.**
   A flat PNG sitting inside a fake browser bar while text sits beside it never sells a product. Rebuild the UI surface as live interactive components (typing, clicking, scrubbing, state flipping, charts drawing) OR animate real screen footage inside a motivated shot-size camera move (wide -> macro close-up on the action -> pull back to the outcome).
4. **Ken Burns 1.0 to 1.05 drift = slide deck.**
   Tiny 3% to 5% breathing scales read as motionless. Real camera motion changes **shot size** clearly: wide establishing view -> medium close-up (`1.4x to 2.2x`) on the active control or reveal -> pull back to show context.
5. **Same transition on every cut = video editor preset.**
   Fade + scale bump, or light leak on every cut, screams template. Choose 2 to 3 purposeful transitions per film: 3D push-through into a UI container, object wipe passing close to the lens, card flip/morph carried by the UI itself, or clean hard cut on the audio beat. Never reveal empty black canvas edges during a whip-pan.
6. **Flat single-color canvas = unfinished.**
   Every backdrop needs at least 2 surface layers from the brand palette: textured paper + dot matrix, horizon glow + vignette, subtle grain + ambient geometric light, or architectural 3D floor + depth fog.
7. **Repeated template skeleton = forgettable.**
   Never default to `hook text zooming left -> 3 feature tiles -> typed search box -> promise -> logo + CTA` on back-to-back projects. Keep at most 2 canonical UI tropes per film, and only when the chosen concept demands them.

## Real violations and their studio fixes

| Violation | Studio fix |
|---|---|
| Eyebrow "STEP 01" + 2-line title + 3-line body + 4 pills beside a static PNG | One 4-word line centered over a live animated UI component executing the real interaction |
| Typewriter reveal on headlines | Typewriter belongs ONLY inside a real product input/prompt box; headlines use clean masked rises, split-word momentum, or bold hard cuts |
| 4-layer neon glow on all text | Crisp solid text with subtle shadow; reserve bloom and glow strictly for hero 3D objects and light sources |
| Symmetrical fade-in / fade-out (0.5 s in, 0.5 s out) | Asymmetric studio rhythm: decisive entrance (`0.65 to 1.1 s`, `power4.out`), brisk exit (`0.30 to 0.45 s`, `power2.in`) |
| Tiny labels unreadable on a phone | Headlines 64 to 132 px on 1080p, supporting labels at least 28 to 34 px; treat real app UI chrome as visual texture, not body text |
| Random camera shake or jitter | Deterministic sinusoidal micro-motion driven strictly from `t` (never `Math.random()`), and zero wobble on still reading beats |
| Showing package names, long URLs, or fake metrics | Strip all metadata; show only short memorable domains and verified product facts |

## The 4-question frame audit (inspect stills before full render)

Capture stills at `0.5 s`, `2.5 s`, midpoint, and final frame, then ask honestly:
1. Could this frame be pasted into a corporate pitch deck without changing a pixel? If yes, rebuild.
2. Does my eye know where to look within 0.2 seconds? If no, cut elements in half.
3. If every word of text were hidden, would the visuals and camera motion still look like a real film? Must be yes.
4. Would the first 3 seconds make a buyer stop scrolling on mute? If no, redo the opener before touching scenes 2 through N.
