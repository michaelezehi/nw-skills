# Kinetic 3D video editing: motion grammar for product and instruction films

Companion to `video-zoom-flow.md`. Where zoom flow governs calm camera moves over flat screen recordings, kinetic 3D editing turns product walkthroughs, explainers, and 60 to 90 second launch journeys into high-energy motion graphics without losing readability.

Tuned for deterministic HyperFrames (single paused GSAP timeline) and Remotion renders at 1920x1080, 30 fps.

## Six core moves

Use 3 to 5 of these per film. Hold every readable line at least 0.8 s settled (or about 0.3 s per word). Fast in, then hold. Never flash text away before the viewer finishes reading.

### 1. 3D perspective stage and curved viewport

Place UI cards and screen captures inside a shared 3D camera rig over a textured architectural floor (isometric dot grid, soft tiled bed, or subtle keybed with calm accent pulses). Tilt the stage gently so screens feel physical instead of pasted flat.

- Perspective: `perspective: 1400px` on the outer stage, `transform-style: preserve-3d` on the camera wrapper.
- Hero tilt ranges: `rotateX(6deg to 14deg)`, `rotateY(-12deg to 12deg)`, `rotateZ(-3deg to 3deg)`. Keep prose-heavy UI shots under `8deg` so small text stays crisp.
- Curved widescreen sweep: rotate the viewport container from `rotateY(10deg)` to `rotateY(-8deg)` across 3 to 4 seconds as feature cards glide past inside `overflow: hidden`.
- Floor bed: tilted plane (`rotateX(62deg) translateZ(-260px)`) with a repeating CSS grid or dot pattern and 4 to 8 slow accent tiles synced to the timeline (never `repeat: -1`; key every pulse on the paused timeline).

```js
// HyperFrames GSAP: enter a 3D-tilted UI frame, settle readable, then sweep out
tl.fromTo(
  '#stage-card',
  { rotationY: 16, rotationX: 10, scale: 0.86, z: -180, autoAlpha: 0 },
  { rotationY: -4, rotationX: 4, scale: 1, z: 0, autoAlpha: 1, duration: 0.65, ease: 'power3.out' },
  t0
);
```

### 2. Whip-pan and snap-zoom transitions with directional blur

Move between scenes or UI states with short, high-velocity sweeps instead of slow crossfades. Blur exists only during the peak of the move; every settled frame is razor sharp.

- Duration: `0.30 s to 0.42 s` (`power4.inOut` or `expo.inOut`).
- Outgoing card travels `-320 px` to `-540 px` on X (or diagonally) while scaling slightly down (`0.92`); incoming card arrives from `+420 px` with `power4.out`.
- Motion blur: use SVG directional `feGaussianBlur stdDeviation="14 0"` (horizontal) or `0 14` (vertical) on the moving card wrapper, ramping from `0` to peak at mid-transition and back to `0` on arrival. Never apply CSS `filter: blur()` to a full-viewport layer in Chromium (causes tiled mosaic frames).

```js
// Directional blur helper on an SVG feGaussianBlur node (#whip-blur)
function whipBlur(tl, blurEl, startT, dur, peakX = 14, peakY = 0) {
  const state = { k: 0 };
  const half = dur / 2;
  tl.to(state, {
    k: 1, duration: half, ease: 'power2.in',
    onUpdate: () => blurEl.setAttribute('stdDeviation', `${(peakX * state.k).toFixed(2)} ${(peakY * state.k).toFixed(2)}`),
  }, startT);
  tl.to(state, {
    k: 0, duration: half, ease: 'power2.out',
    onUpdate: () => blurEl.setAttribute('stdDeviation', `${(peakX * state.k).toFixed(2)} ${(peakY * state.k).toFixed(2)}`),
  }, startT + half);
}
```

### 3. Macro button-press punch-in

When a key action happens (Lock profile, Sign agreement, Start round, Approve item), cut or snap-zoom tightly onto that exact control so the press feels tactile.

- Arrival: cursor glides in over `0.38 s` (`power2.out`) to the exact button centre.
- Press: button scales to `0.93` over `0.09 s`, releases to `1.0` over `0.16 s` (`back.out(2)`).
- Ripple and state flip: concentric ring expands from `scale(0.5)` to `scale(2.1)` while fading out over `0.42 s`; button label and chip flip cleanly on release.
- Frequency: at most 2 to 3 macro presses per 90 s film (1 per short explainer clip).

### 4. Voice-synced live command and caption bar

Anchor a compact top-left or bottom-left command pill (`> ...`) that types or reveals short key phrases locked to speech word timestamps (`with-timestamps`).

- Keep each phrase to 4 to 9 words so the eye scans it in one glance.
- Drive character or word reveal from precomputed timestamp arrays, never from timers or `setInterval`.
- Keep the bar small and high-contrast, pinned outside the UI focal zone so it never covers buttons or cards.

### 5. 3D depth-stacked problem cascade and verdict stamps

Open the problem beat with 3 to 5 symptom cards fanning out in Z-depth (`translateZ(-80px * i)`, staggered slight rotations) as the narrator names each failure mode.

- Each card lands with a crisp status tag (`Missed handoff`, `Assumed owner`, `Stalled decision`) over `0.24 s` (`power3.out`).
- At the turn to the solution, sweep the whole stack out together (`y: -140, rotationX: 18, autoAlpha: 0, stagger: 0.04`) so the working product lands cleanly in an uncluttered frame.

### 6. Side-by-side comparison bars, hero centerpiece, and odometer stat slam

Close the middle proof beat and the finale with visual proof that moves cleanly:

- **Comparison bars:** two side-by-side columns (for example Intended vs Lived, or Before vs After) with horizontal fill bars animating via `scaleX` (`transform-origin: left center`, `power3.out`, `0.55 s`). Never animate `width`.
- **Hero orbital centerpiece:** one 3 to 5 s brand centerpiece moment between heavy UI scenes to give the eye a rhythmic breather.
- **Rolling odometer stat slam:** shallow-depth macro tilt-up on 2 to 3 headline numbers using digit strips (`translateY`) rather than text swaps, followed by a crisp 3D emblem tumble (`rotationY: -180 -> 0`, `scale: 0.7 -> 1`) into a clean brand lockup with a tight two-line close.

## Brand and craft guardrails

- **Respect host brand tokens.** Match the product's own palette and surfaces. On light-paper brands, reserve dark ink floors for high-contrast hook and finale bookends or keep a bright dot-grid stage with solid ink and accent pills.
- **Zero slop.** Pass every on-screen word and narration line through `unslop`: no em dashes, no en dashes, sentence case, plain product language.
- **Deterministic render contract.** One paused GSAP timeline on `window.__timelines`, precomputed pixel coordinates, transform aliases (`x`, `y`, `z`, `scale`, `scaleX`, `rotationX`, `rotationY`, `rotationZ`, `autoAlpha`) only, no `Math.random`, no `Date.now`, no `repeat: -1`.
- **Sound discipline.** Carve the music bed under narration (ducked to roughly 0.12 to 0.16 under voice), place soft tactile SFX on macro button presses and stat slams only (about one accent every 2 to 3 scenes, never a loud whoosh on every cut).
