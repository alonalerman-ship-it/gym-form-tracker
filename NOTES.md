# Form Check — M1

Bench-only Vite + TypeScript PWA, created in this directory. No project code was copied. No deployment or git commit was made.

## Structure

- `src/analysis/`: pure TypeScript landmark cleanup, gap filling, smoothing, side/facing selection, normalization, hysteresis segmentation, quality gate, scoring, cue grouping and fatigue comparison.
- `src/exercises/bench.ts`: bench signal, thresholds, rule weights and measurements. New exercise configs implement `Exercise` in one file and plug into `analyze`; home buttons are intentionally disabled until those configs exist.
- `src/pipeline.ts`: local object-URL video decoding/seeking at 15 fps, 640px sampling, person selection, bundled MediaPipe VIDEO inference with GPU initialization and CPU fallback, progress and cancellation. Main-thread inference yields between frames for Safari compatibility.
- `src/main.ts`, `src/style.css`: screens, local replay, interpolated skeleton, rep timeline/jumps, debug download and privacy/tips.
- `public/`: lite model, matching npm-package WASM, manifest, generated PNG icons and handwritten service worker. Build generates a content-versioned cache list for all emitted assets. Relative base and URLs support subpath hosting. Model originally downloaded from the PRD's Google MediaPipe URL; MediaPipe runtime is supplied by `@mediapipe/tasks-vision`.

## Run

```sh
npm install
npm run dev
npm run build
npm test
npm run preview
```

For real in-browser analysis of a local video (build first):

```sh
npx playwright install chromium
npm run analyze -- /absolute/path/to/video.mp4
```

The runner starts/stops Vite preview, loads the built app in Chromium, passes a browser File to `window.__formcheck.analyzeFile`, runs the actual 15 fps pipeline, blocks external requests, and prints quality result, rep count, score, cues, fatigue, wall time and console errors. Browser codecs must support the supplied clip; Safari supports iPhone HEVC MOV where Linux Chromium may not. ffmpeg is installed here; the runner uses browser frame seeking rather than duplicate ffmpeg extraction.

`node scripts/smoke.mjs [optional-video-path]` checks a `/gym-form-tracker/` subpath, mobile-sized home/picker/about navigation, complete model/WASM caching, offline reload, and optionally actual inference while offline. `node scripts/icons.mjs` regenerates the icons.

## Passed

- `npm run build`: TypeScript and production bundle, including model/WASM and generated service-worker precache.
- `npm test`: seven tests: eight reps, flat-video gate, late flare cue naming reps 5–8 plus fatigue, missing wrists, short/long gaps, consecutive fault persistence, labels/grouping.
- Real Chromium MediaPipe inference on a generated two-second black H.264 clip: zero reps and expected quality failure, ~8.8 s including initialization, zero console errors and zero external requests.
- Mobile-sized Chromium smoke: subpath navigation, offline reload and actual offline MediaPipe inference passed (~8.8 s on the blank clip); 13 app/model/WASM cache entries, no page errors.
- npm audit: zero vulnerabilities after updating the test dependency.

## Untested / limits

At initial M1 delivery no actual bench videos were supplied. The real-clip fix pass below now validates rep count and cue tuning on one repeated demo; baseline choices and skeleton alignment across diverse real lifts remain unvalidated. Synthetic tests establish deterministic behavior, not coaching accuracy. Real iPhone Safari 17+, HEVC/rotation, installation, portrait/landscape clips, memory usage, GPU-to-CPU fallback on device, cancel responsiveness during synchronous inference and 60-second clip performance need device testing. Main-thread inference cannot be interrupted mid-frame. The model is lite only; full was not needed for this implementation. Short bottom dwell is estimated at 15 fps, and true elbow flare, symmetry, grip width and the bar itself cannot be measured reliably from this side view. Clips are not persisted; app assets are cached. Debug export is explicitly user initiated.

## Real-clip fix pass — 2026-12-16

Added `npm run analyze -- /path/to/clip.mp4 --dump /tmp/out.json`. The dump includes raw landmarks, cleaned landmarks, per-frame raw and smoothed wrist-minus-shoulder signals in pixels, side/TL, per-rep timings, faults and diagnostic metrics (`footMotion`, `flareAngle`, `shakyRms`). Baseline/final dumps for this pass are `/tmp/bench-{demo,x3}-{before,after}.json`; the small demo signal fixture is stored under `src/analysis/fixtures/` for repeatable tests without inference.

Findings and segmentation:

- Selected left side, TL ~77 px; signal direction is correct (smaller = top). Demo has no missing signal samples. Its initial bottom is correctly ignored until the first top. Percentile normalization and hysteresis find one full cycle; the final press reaches only about the middle of the global range before the clip ends. The original failed quality gate returns an empty `reps` array even though its reason says one complete rep was found.
- Preserve state across up to three missing samples (~0.27 s between valid samples); larger gaps reset acquisition. Interpolation still follows PRD section 5 (up to three missing frames). Normal reps retain 5th–95th normalization, 0.3/0.7 hysteresis and 0.8–8 s duration.
- Explicit terminal exception to strict top–bottom–top completion: after a real top and bottom, accept a cropped final press returning at least 45% of the global range and 0.15 TL, with the usual duration bounds and no long missing tail. Mark it `endEstimated: true`, shown as “Clip ends during press” in the rep list. This is an estimate, not evidence of full lockout. Do not count the initial bottom-to-top partial press. Loop jump cuts can join cycles; there is no edit detector, so timings/fatigue on this artificial loop should not be interpreted as real fatigue.

Cue measurements and deterministic tuning (documented in `bench.ts`):

- Old ankle/foot OR displacement peaks 0.80–1.51 TL (per-rep medians 0.13–0.23 TL), consistent with unstable distal landmarks. Seven-frame median coordinates, ankle AND foot corroboration, and a rep-median requirement retain the 0.15 TL threshold. Revised medians ~0.06–0.10 TL on the five original spans.
- Old hip-rise maxima 0.143–0.151 TL exceeded 0.10 TL. Use seven-frame medians, a set-wide 75th-percentile planted y baseline, and a documented 0.20 TL threshold above this localization drift. Revised maxima on original spans ~0.18–0.19 TL; three consecutive samples still required.
- Bottom median upper-arm/torso angles ~82–99 degrees: 75 degrees is inside normal geometry for this side-ish projection. Use median bottom angle >100 degrees plus three consecutive bottom samples >100. The existing synthetic late-flare test still fires. This remains a limited 2D proxy, not a measurement of true lateral flare.
- Old local second-difference wrist RMS has per-rep 75th percentiles 0.042–0.051 TL, already above 0.04 TL during normal motion. Replace it with two-axis residuals from a seven-frame median motion trend, five-frame RMS, then require both the rep's 75th percentile >0.04 TL and three consecutive RMS samples >0.04 TL. On original spans revised 75th percentiles are ~0.004–0.012 TL. This retains sensitivity to sustained wobble in either axis and rejects isolated turning-point/cut artifacts.

Validation: production build and all ten unit tests pass (original seven plus dumped-demo/short-gap, long-gap and insufficient-terminal-press regressions). Final browser inference uses installed local assets only; no deployment.

Final real-browser results (analysis wall time includes model initialization; local software GPU, timings are observations rather than a speed benchmark):

| Clip | Before | Before wall time | After | After wall time |
| --- | --- | --- | --- | --- |
| `bench-demo.mp4` | 1 detected cycle; quality gate fails (runner displays 0 returned reps) | 64.183 s | 2 reps, including 1 explicitly estimated terminal press; quality passes; score 100; no cues | 48.500 s |
| `bench-x3.mp4` | 5 reps; score 57; feet/flare/shaky on 1–5, hips on 2–4 | 159.028 s | 6 reps, including 1 explicitly estimated terminal press; quality passes; score 100; no cues | 141.239 s |

Both final runs had zero console errors and zero external requests. The loop's fatigue text reports faster pressing in the last two reps; jump cuts and the estimated ending make that comparison unreliable. This pass validates count targets and removes the four reported repeated cues on this demo, not general coaching accuracy across subjects or camera angles.
