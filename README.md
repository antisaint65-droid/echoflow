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

## Studio layout (landscape phones)

- **Landscape only, full screen.** The first tap goes full screen (turn it off in Settings). In portrait you get a "turn your phone sideways" screen. Installed from the home screen it always opens full screen in landscape.
- **Left side bar = pages:** Instrument, MIDI, Effects, Plugins, Co-Writer. Tap to open a docked panel, tap again (or ×) to close it. Drag its edge to resize.
- **Right side bar = settings & tools:** Settings, Library, Projects, Mixer, S Pen & gestures, Theme, Split, Quantize. These slide in over the timeline.
- **Zoom:** pinch sideways for time, up/down for track height, − / Fit / + in the top bar, and a song overview strip under the timeline you can drag. Zoom is a CSS variable, so it doesn't re-render the song while you pinch.
- **Sections & Focus:** tap Mark (⟦⟧) and drag, or drag across the ruler with the S Pen, to mark a section. Hold a section → **Focus** lifts just that part (and the tracks playing in it) into an uncluttered, looped workspace. **Done** puts it back at the same bars with your edits; **Cancel** restores it exactly.
- **Gestures (configurable):** double-tap a clip to edit, triple-tap to duplicate, four taps to Focus; triple-tap a section to duplicate it. S Pen side-button taps have their own actions. Hold anything for a quick menu that opens out of the way; drag its top bar to move it, × closes it.

## Look & fonts

The UI follows the SonoGraph matte-black hardware design tokens (matte chassis, warm glowing rotary rings, backlit pads, vertical-bar waveforms, arc VU meter). Section titles use **Array** (Indian Type Foundry, ITF Free Font License, self-hosted as permitted) and everything else uses **Red Hat Display** (SIL Open Font License). License texts are in `fonts/`. The AI Labs switch to portrait.

## Plugins

All plugins are original Web Audio code (no third-party code, samples or impulse responses). Names are our own; each one lists the classic sound it's styled after.

- **Instruments:** Concert Grand (modeled piano), Tines EP (FM electric piano), Nova Wavetable, Sub Station (808 / reese / acid / analog bass), Atmos Pads (strings, choir, drones), String Theory (physical-model guitar, harp, koto), Drawbar Organ (with rotary speaker), Beat Lab (808, 909, boom bap, acoustic, lo-fi, trap).
- **Effects:** Prism EQ, Iron FET, Velvet Opto, Glue Bus, Ceiling, Pocket Multi, Heat, Tape Echo, Halo Verb (incl. Bloom and Shimmer), Soft Chorus, Orbit Phaser, Flux Filter, Mountain Fuzz, Green Drive, Amp Room, Dust Box, Auto Swell, Pulse Trem, Wide Doubler, Vox Shift.
- **Sound Finder:** pick what you're working on and how it should feel; it ranks ready-made packages and single plugins.
- **Packages:** 34 editable plugin chains (some include an instrument). Apply one, tweak any knob, then save it as your own package. Packages also work on the master bus.

## Security

See [SECURITY.md](SECURITY.md). Short version: models run only in sandboxed workers, can't touch your data or the network except approved, version-pinned model downloads, and every download/delete needs your approval. You can run a live self-test under *Settings → Security & privacy*.

## How it's built

Plain HTML, CSS and ES modules. The only build step (GitHub Actions) installs `@huggingface/transformers` 3.8.1 with verified registry signatures and bundles it into `/vendor`, so the live site loads no third-party scripts.

```
index.html            Page shell with a strict Content Security Policy
js/daw.js             DAW (timeline, editors, mixer, projects) + bridge for the Labs (window.EF)
js/plugins.js         Plugin engine: effects, instruments, presets, packages, Sound Finder data
js/dsp-worklet.js     AudioWorklet DSP: plucked-string model and auto-swell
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
