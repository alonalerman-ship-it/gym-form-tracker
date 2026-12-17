# Form Check — M1

Vite + TypeScript PWA for bench and shoulder press, created in this directory. No project code was copied. No deployment or git commit was made.

## Structure

- `src/analysis/`: pure TypeScript landmark cleanup, gap filling, smoothing, side/facing selection, normalization, hysteresis segmentation, quality gate, scoring, cue grouping and fatigue comparison.
- `src/exercises/bench.ts`: bench signal, thresholds, rule weights and measurements. New exercise configs implement `Exercise` in one file and plug into `analyze`; bench and shoulder press are enabled; other exercise buttons remain disabled until their configs exist.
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

## Shoulder press — 2026-12-17

Added `shoulder` alongside default `bench`; select it on home or run:

```sh
npm run analyze -- /absolute/video.mp4 --exercise shoulder --dump /tmp/shoulder.json
```

One simultaneous two-arm mode covers seated/standing and dumbbell/barbell/machine pressing. Recommended camera: about 45° front-side, shoulder height seated or chest height standing, 2–3 m away; head, hands, elbows, hips and feet visible, steady phone, start a few seconds early. Front component reveals wrist-height asymmetry and lateral elbow drift; side component reveals dynamic torso lean and projected fore/aft elbow drift. Shoulder-width/torso-length ratio estimates view: >=0.32 front component, <=0.60 side component. Front rules additionally require both arms in >=70% of cleaned frames. Unavailable rules are skipped and explained in results (including quality failures).

The signal averages visible wrist-minus-shoulder y coordinates, exported in torso-length units. Bottom-start clips invert the signal into the shared bench hysteresis segmenter, then label pressing/lowering correctly; top-start clips preserve the initial lowering/pressing cycle. Shared 5th–95th percentiles, 0.3/0.7 bands, >=0.15 TL excursion, 0.8–8 s cycles, short-gap tolerance and explicitly estimated cropped ending remain intact. To prevent setup hands in the lap from defining the bottom band, shoulder segmentation excludes signal >0.35 TL and acquires three overhead samples (<−0.50 TL), retaining a two-second lead-in. Angle availability on successful sets uses the tracked rep interval. Top-start cycles use the lowering then pressing convention so the supplied demo retains both reps. Phase times are hysteresis-based estimates, not exact biomechanical turning points. Minimum two reps; visible-side shoulder/elbow/wrist/hip missing in >30% of raw frames fails quality. A hidden far arm permits visible-arm analysis and disables symmetry/flare rather than rejecting pure-side footage. This is the deliberate exception to requiring both arms, to support the requested side-angle fallback.

Eight rules and starting values (also documented in `src/exercises/shoulder.ts`):

| Rule | Threshold | Weight |
| --- | --- | --- |
| Lockout | top wrist less than 0.65 TL overhead **and** elbow angle <150° | 15 |
| Bottom depth | wrist >0.40 TL above shoulder **and** elbow >0.15 TL above shoulder at bottom | 20 |
| Symmetry | wrist height difference >0.30 TL | 15 |
| Sideways flare | bottom elbow lateral offset >0.70 TL, front component only | 10 |
| Forward/back elbow drift | bottom projected elbow offset >0.60 TL, side component only | 10 |
| Lean | torso tilt >20° and increases >12° above rep baseline | 20 |
| Lowering tempo | lowering <0.65 s with at least three tracked phase frames | 15 |
| Wrist path | horizontal wrist/shoulder offset changes >0.45 TL from rep median | 10 |

Geometric rules require three consecutive faulty samples and a 75th-percentile check. Top/bottom bands use the outer 25% of robust per-rep range; lean baseline uses the 15th percentile. Score and cue grouping match bench: subtract weights, clamp to 0–100; Good >=85, Needs work >=65, otherwise Fix this. Six-plus reps compare first/last thirds: phase speeds (20%), range (10%), overhead height (0.12 TL), lean (10° when measurable), fault count. Alternating wrist-height differences of both signs >0.45 TL in >12% of paired frames trigger an unsupported-alternating warning, even if averaged motion is flat.

Replay, skeleton, cue/rep jumps and coloured timeline are shared. Rep lists now show lowering and pressing seconds (one decimal) for both exercises. Debug includes exercise id, normalized signal, phase times and per-rep shoulder metrics. Model, WASM and all emitted app assets remain relative and precached; subpath/offline smoke includes the shoulder picker.

Limits: shoulder-width view detection is a rough projection heuristic affected by body shape, camera roll and tracking. 2D horizontal displacement cannot separate sideways and forward movement in a mixed view; elbow drift/path cues are conservative proxies. Torso tilt is a lean proxy, not a direct measure of lumbar arch. Neck/shrug scoring was omitted because it is not robust here. Far-arm occlusion disables symmetry; alternating/single-arm, talking, camera cuts and setup footage are outside clean-set assumptions. No edit detector or equipment tracking. No clips are uploaded or retained by the app. Browser headless dumps in `/tmp` are explicitly requested local validation artifacts.

Validation results (local Chromium/software GPU; wall times include initialization, not a device benchmark):

| Clip | Expected / inspected | Final reps | Score / cues | Inference wall time |
| --- | --- | --- | --- | --- |
| shoulder `demo.mp4` | 2, starts overhead | 2 | 100; none | 46.975 s |
| shoulder `gym.mp4` | ~3–4 supplied estimate; contact sheet shows ~3 presses after setup/cuts | 2 | 100; none; lean/forward-back drift unavailable from angle | 161.003 s |
| shoulder `home.mp4` | supplied as unsupported alternating demo; no count target | 3 | 100; none; two-arm-only notice and lean angle limitation | 204.056 s |
| `bench-demo.mp4` | 2 | 2 (cropped final press retained) | 100; none | 46.536 s |

All four browser inference runs had zero console errors and zero external requests. Shoulder final counts/scores above were reevaluated with final pure TypeScript analysis on those exact saved raw browser landmarks after the setup-filter/angle fixes; no second inference pass was needed. Initial gym/home runs found zero reps because setup/lap positions dominated percentile normalization. Demo stayed at 2 throughout. Dumps are `/tmp/shoulder-{demo,gym,home}.json` (initial inference), `/tmp/shoulder-{demo,gym,home}-final.json` (final analysis on identical raw input) and `/tmp/bench-final.json`.

Contact sheets inspected via ffmpeg: gym every 2 s, demo every 0.5 s, home every 1 s from 27 s plus whole-clip every 3 s. Gym contains camera cuts and setup until roughly 14–15 s in this supplied file, with overhead positions near 17, 23 and 28 s. The first press has a ~1 s gap in wrist/shoulder signal at 16.1–16.9 s plus earlier gaps; the shared gap policy deliberately excludes that cycle. Two clean later cycles are within one rep of the observed ~3. No gap was bridged to manufacture a rep. The small cleaned gym signal fixture locks in setup filtering and this conservative count. Home’s sampled late frames show both wrists moving together, and neither raw wrist-height difference exceeds 0.45 TL for sustained opposite signs; the alternation detector therefore does not label this particular file as alternating. It remains outside clean-set validation, and every shoulder result explains that alternating/single-arm presses are unsupported; synthetic alternating sequences exercise the explicit detector and flat-signal gate.

Final checks: `npm run build`, all **20** unit tests, `git diff --check`, and `node scripts/smoke.mjs` pass. Smoke verifies both pickers, shoulder angle text, About, relative `/gym-form-tracker/` hosting, offline reload, 13 cached assets including model and both WASM binaries, and no page errors. Existing bench code/thresholds are unchanged; dumped-demo and gap regression tests still pass. No commit, push or deployment.
