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

No actual bench videos were supplied: rep count accuracy, cues, baseline choices, threshold tuning and skeleton alignment on real lifts remain unvalidated. Synthetic tests establish deterministic behavior, not coaching accuracy. Real iPhone Safari 17+, HEVC/rotation, installation, portrait/landscape clips, memory usage, GPU-to-CPU fallback on device, cancel responsiveness during synchronous inference and 60-second clip performance need device testing. Main-thread inference cannot be interrupted mid-frame. The model is lite only; full was not needed for this implementation. Short bottom dwell is estimated at 15 fps, and true elbow flare, symmetry, grip width and the bar itself cannot be measured reliably from this side view. Clips are not persisted; app assets are cached. Debug export is explicitly user initiated.
