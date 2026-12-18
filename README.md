# EchoFlow DAW

A mobile-first music studio that runs entirely in the browser, with on-device AI.

**Open it:** https://antisaint65-droid.github.io/echoflow/ (GitHub Pages must use *Source: GitHub Actions*) (Chrome on Android works best; tap ⋮ → *Add to Home screen* to install it like an app).

## What's inside

- **DAW** — multi-track timeline (audio, drums, MIDI synth), piano roll, step sequencer, touch keyboard and drum pads, mixer, parametric EQ and effects, undo/redo, projects, WAV export.
- **AI Labs** — each model has its own page. Models download once from Hugging Face, are cached on the device, and run locally in Web Workers (no server):
  - **MusicGen Audio Lab** — `Xenova/musicgen-small`. WebGPU fp16, with WASM q8 fallback. 4–12 s stems, guidance, temperature, seed, tempo/key injection, and "match my riff" (reads key and tempo from a recorded take).
  - **Mistral Lyric Lab** — `mistralai/Ministral-3-3B-Instruct-2512-ONNX` (WebGPU, q4f16 decoder), with automatic fallback to `onnx-community/Qwen2.5-0.5B-Instruct`. 1–4 line guardrails, AABB/ABAB/ABCB/Free rhyme schemes, syllable counts, Continue/Rhyme/Rewrite.
  - **Whisper Transcription Lab** — `Xenova/whisper-tiny.en` or `Xenova/whisper-base`. 16 kHz mono, chunked, with timestamps that become lyric markers on the timeline.
- **Every Lab** has live recording (mic or a guitar through a USB-C interface: input gain, monitoring, count-in, click, live waveform), clip editing (trim, split, crop, fades, normalize, undo/redo, loop), a studio FX rack (EQ with cuts/shelves/bell, compressor with gain-reduction meter, amp & cab, ping-pong delay with damping, Hall/Plate/Room/Shimmer reverb, limiter with true-peak check) and **Move to DAW**.
- **Arrangement assistant** in the DAW's AI Co-Writer tab: the lyric model reads your tracks and suggests a song layout.

## Security

See [SECURITY.md](SECURITY.md). Short version: models run only in sandboxed workers, can't touch your data or the network except approved, version-pinned model downloads, and every download/delete needs your approval. You can run a live self-test under *Settings → Security & privacy*.

## How it's built

Plain HTML, CSS and ES modules. The only build step (GitHub Actions) installs `@huggingface/transformers` 3.8.1 with verified registry signatures and bundles it into `/vendor`, so the live site loads no third-party scripts.

```
index.html            Page shell with a strict Content Security Policy
js/daw.js             DAW (timeline, editors, mixer, projects) + bridge for the Labs (window.EF)
js/security.js        Audit log, authorization prompts, settings, self-test
workers/guard.js      Deny-by-default network gateway for AI workers
scripts/build.mjs     Verified build: vendors the inference engine, writes integrity.json
js/labs.js            Lab pages: recorder, editor, FX rack UI, AI panels, Move to DAW
js/fx.js              FX chain used live and for offline bounces
js/models.js          Model registry, capability detection, ModelLifecycleManager (LRU unload under a memory budget)
js/db.js              EchoFlowCacheDB (IndexedDB): recorded audio and the model download manifest
workers/*.worker.js   One dedicated worker per model, plus a riff analyzer
sw.js                 Offline app shell
```

Notes:
- Everything runs client-side in the browser: no cloud APIs, no inference server, no backend. Models download once from Hugging Face and are cached on the device.
- `Ministral-3B-Instruct-2410` was never released as open weights (API-only), so there is no ONNX/browser build of it; the Lyric Lab uses Mistral's official browser-ready `Ministral-3-3B-Instruct-2512-ONNX` instead. There is no Transformers.js build of Mistral 7B, and at ~4–5 GB it wouldn't fit a phone's memory anyway.
- Workers are plain `.js` ES modules (not `.ts`) so the app runs on GitHub Pages with no build step.
- GitHub Pages can't send the cross-origin isolation headers needed for multi-threaded WASM, so the CPU fallback runs single-threaded. WebGPU is unaffected.
- MusicGen Small can't take audio as input; "match my riff" works by putting the detected key and tempo into the prompt.
