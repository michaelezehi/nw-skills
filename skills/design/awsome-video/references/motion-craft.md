# Motion craft, camera choreography, and sound design

Synthesized from LottieFiles universal motion design, Bang Motion camera choreography, and studio post-production standards.

## Three motion layers (every shot)

A shot looks flat when only one thing moves. Layer three independent speeds:
1. **Primary layer:** The hero subject or action the viewer's eye tracks (card landing, button pressing, 3D emblem rotating, path tracing).
2. **Secondary layer:** Reactive detail that gives physical weight (contact shadow tightening as a card lands, icon nudging on click, ripple expanding, subtitle snapping).
3. **Ambient layer:** Quiet environmental life so no frame ever looks frozen (slow light sweep, subtle dot-grid breath, gentle dust/bokeh drift, film grain). Ambient never competes with Primary for contrast.

## Motion personality archetypes (pick ONE per film)

| Archetype | Base duration | Signature curve | Overshoot | Use for |
|---|---|---|---|---|
| **Premium** | 380 to 650 ms | `cubic-bezier(0.22, 1, 0.36, 1)` (`power3.out` / `power4.out`) | 0% | Flagship SaaS, luxury, executive, editorial |
| **Corporate / Crisp** | 220 to 400 ms | `cubic-bezier(0.2, 0, 0, 1)` (`power3.out`) | 0 to 3% | B2B dashboards, analytics, clarity tools |
| **Energetic** | 140 to 280 ms | `expo.out` / `power4.out` | 12 to 22% | Launch trailers, social reels, kinetic type |
| **Playful** | 180 to 340 ms | `back.out(1.7)` | 10 to 18% | Consumer apps, games, hand-drawn cartoons |

**Asymmetric enter/exit law:** Entrances are 30% to 50% longer than exits (`0.65 to 1.1 s` ease-out in; `0.30 to 0.45 s` ease-in out). Symmetrical timing feels robotic.

**Distance scaling:** Larger travel takes longer (100 px = 1.0x duration, 250 px = 1.3x, 500 px = 1.6x).

## Shot-size camera choreography

Vary shot size across consecutive beats like a real cinematographer:
- **Establishing Wide (`scale: 1.0`):** Orient the viewer in the world or full interface.
- **Medium Close-Up (`scale: 1.35 to 1.6`):** Isolate one panel, comparison, or conversation beat.
- **Macro Close-Up (`scale: 1.8 to 2.4`):** Lock onto a button press, a rolling counter, a signature stamp, or a single metric that would be too small at full frame.
- **Pull-Back Reveal (`scale: 1.8 -> 1.0`):** Pull out slower than you pushed in (`0.75 to 0.95 s`, `power2.inOut`) to reveal how that single action transformed the whole workspace.

Keep screen-space captions and progress indicators outside the zooming `#world` layer so camera pushes never crop readable text.

## Readability holds

High energy comes from decisive moves and tight cuts, NEVER from flashing text too fast to read:
- Short label (1 to 3 words): hold settled at least `0.8 s`.
- Full beat phrase (4 to 7 words): hold settled `0.5 s + 0.3 s per word`.
- Closing CTA and domain: hold at least `2.5 to 3.0 s`.

## Studio sound design

- **Voiceover leads:** Generate VO first with word-level timestamps. Let every cut and visual reveal land on natural phrase boundaries (0.05 to 0.12 s anticipation before the spoken keyword).
- **Carved music bed:** Never just drop an un-carved music track underneath speech. Apply EQ vocal carving (cut 160 Hz to 2.5 kHz by 4 to 8 dB while speech is active) plus ducking (`0.12 to 0.16` under voice, `0.32 to 0.45` on open/close bookends).
- **Sparse tactile SFX:** Place subtle sounds on roughly 1 in 3 beats (a soft mechanical click on a macro button press, a low sub-thump on a headline stat slam, a clean chime on completion). Never put loud whooshes on every cut.
- **Deliberate silence:** Dropping the bed for 0.3 to 0.6 s right before the final logo lands makes the close feel twice as expensive.
