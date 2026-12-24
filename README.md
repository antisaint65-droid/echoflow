# EchoFlow DAW

A mobile-first music studio that runs entirely in the browser, with on-device AI. Built for a landscape phone (developed on a Samsung Galaxy S24 Ultra with S Pen).

- **Live app:** https://antisaint65-droid.github.io/echoflow/
- **Repo:** https://github.com/antisaint65-droid/echoflow (public, deployed with GitHub Pages through GitHub Actions)
- **Owner:** Shaun (GitHub `antisaint65-droid`)

---

## Quick start

1. Open the link in **Chrome on Android**.
2. Tap **⋮ → Add to Home screen** (or *Install app*) so it opens like a regular app (upright, with the studio drawn sideways).
3. A demo song loads the first time. Press play, then make it yours.

**Updating:** new versions arrive on their own. Close the app completely and open it twice (the first open downloads the update, the second uses it). Reinstall from the home screen only if full screen misbehaves (Android reads the install settings once, at install time).

## Your data and sharing

- Everything is stored **only on the device** (browser storage). There is no account, EchoFlow server, telemetry or cloud sync. The one exception is a Studio server you connect yourself: takes you approve are sent to it.
- Sharing the link gives each person their own separate studio. Nobody can see or change anyone else's songs.
- App updates reach everyone who uses the link; they never touch saved songs.
- Clearing Chrome's site data or uninstalling the app erases projects. **Export** songs you care about (Projects → export JSON, or WAV export for audio).
- AI models download to each phone separately and run there.

Browser storage keys: `echoflow.v1` (current song), `echoflow.projects.v2` (project list and *Recently deleted*), `echoflow.packages.v1` (your saved plugin packages), `echoflow.ui` (layout, zoom, gesture and screen settings), `echoflow.labs.v1`, `echoflow.security.v1`. Recorded audio, model files and the audit log live in IndexedDB.

## What's inside

- **DAW** — multi-track timeline (audio, drums, MIDI synth), piano roll, step sequencer, touch keyboard and drum pads, mixer, parametric EQ and effects, undo/redo, projects, WAV export.
- **AI Labs** — each model has its own page. Models download once from Hugging Face, are cached on the device, and run locally in Web Workers (no server):
  - **MusicGen Audio Lab** — `Xenova/musicgen-small`. WebGPU fp16, with WASM q8 fallback. 4–12 s stems, guidance, temperature, seed, tempo/key injection, and "match my riff" (reads key and tempo from a recorded take).
  - **Mistral Lyric Lab** — `mistralai/Ministral-3-3B-Instruct-2512-ONNX` (WebGPU, q4f16 decoder), with automatic fallback to `onnx-community/Qwen2.5-1.5B-Instruct` (mid-size) or `onnx-community/Qwen2.5-0.5B-Instruct` (Lite). If a phone's GPU returns garbled text, the Lab reruns on the CPU. 1–4 line guardrails, AABB/ABAB/ABCB/Free rhyme schemes, syllable counts, Continue/Rhyme/Rewrite.
  - **Whisper Transcription Lab** — `Xenova/whisper-tiny.en` or `Xenova/whisper-base`. 16 kHz mono, chunked, with timestamps that become lyric markers on the timeline.
- **Every Lab** has live recording (mic or a guitar through a USB-C interface: input gain, monitoring, count-in, click, live waveform), clip editing (trim, split, crop, fades, normalize, undo/redo, loop), a studio FX rack (EQ with cuts/shelves/bell, compressor with gain-reduction meter, amp & cab, ping-pong delay with damping, Hall/Plate/Room/Shimmer reverb, limiter with true-peak check) and **Move to DAW**.
- **Files on your phone (every Lab):**
  - **Open files** (Takes card) loads songs, voice memos and videos from the phone — MP3, M4A, AAC, WAV, OGG, Opus, FLAC, WebM, MP4, 3GP — several at once, up to 15 minutes and 300 MB each. Use it to transcribe a memo or video in the Whisper Lab, or to "match my riff" in MusicGen.
  - **Save to phone / Share** turns the active take into a WAV (with the FX rack if *Bake FX* is on, trims and fades included). Save goes to Downloads; Share opens Android's share sheet (Files, Drive, messages…).
  - **Lyric Lab:** open a lyrics file (.txt, .lrc, .srt, .vtt — timestamps are stripped; the booth takes the first 4 lines) and save or share the booth as .txt.
  - **Whisper Lab:** save the transcript as plain text (.txt), synced lyrics (.lrc) or subtitles (.srt), or share it.
- **Clean-up (MusicGen and Whisper Labs):** works on the active take, and Undo reverses it. Plain signal processing on the phone (`js/cleanup.js`), no AI model.
  - **Remove noise:** a spectral gate. It learns hiss, hum and room noise from the take's quietest moments, then turns that noise down by 6–30 dB while keeping anything that rises above it; *Sensitivity* sets how strict it is. If the take has no quiet moment, it changes nothing and asks for a second of silence before playing.
  - **Tighten timing:** finds each strum (spectral flux, refined on the waveform), fits the beat grid at the song's tempo (or a detected/typed tempo) and nudges each strum part of the way toward its grid line — never more than 80 ms — with short crossfades. Grid: 1/4, 1/8 or 1/16 notes; *Strength* 10–100%. It doesn't fix wrong notes.
- **Studio server (MusicGen Lab, optional):** bigger models on a free Google Colab GPU, or later your own PC. Open `notebooks/EchoFlow_Studio_Server.ipynb` in Colab (button in the app), tap ▶, then tap **Connect EchoFlow**. The notebook installs `server/studio_server.py` (FastAPI) and opens a temporary HTTPS Cloudflare tunnel with a random passcode.
  - **From prompt only:** MusicGen Medium from the text prompt alone (does not hear the take), up to 30 s.
  - **Continue my riff:** sends the last 10 s of the take; MusicGen Medium keeps playing from it.
  - **Follow my melody:** MusicGen Melody arranges around the tune of up to 30 s of the take.
  - **Isolate guitar:** Demucs (htdemucs_6s) guitar stem, optionally with stationary noise reduction (up to 3 min).
  - **Split into stems:** drums, bass, guitar, piano, vocals, other (up to 1 min).
  - Every send is approved first and blocked in offline mode; the server needs the passcode, only accepts browser calls from the app's address, runs one job at a time and keeps nothing after returning the result. The connection is saved on that phone only; other users of the app have nothing connected unless they run their own notebook or you give them your link and passcode.
- **Arrangement assistant** in the DAW's AI Co-Writer tab: the lyric model reads your tracks and suggests a song layout.

## Studio layout (landscape)

- **Upright phone, sideways studio.** Android keeps the phone in portrait the whole time; the studio is drawn turned 90° so it fills the screen the way you hold the phone. That way the AI Labs and other upright pages never have to rotate. *Settings → Screen → Studio turn*: **Auto** follows how you hold the phone (top to the left or right), or pick a side, or **Off (classic)** to let Android rotate the screen as before. Touch positions, element sizes and the window size are translated so every gesture works in the studio's own landscape coordinates. Known limits: Android's own pop-ups (drop-down lists, the keyboard) still appear upright.
- **Full screen is optional.** The installed app shows Android's status and navigation bars normally, so you can always get out. The **lock button** in the top bar (or *Auto full screen* in Settings, off by default) hides them; if Android brings them back, the app doesn't grab full screen again.
- **Side bars stay hidden** until you need them. Small tabs on the screen edge pop them out; they follow your finger and slide away with a swipe toward their edge. While a bar is out, the timeline is dimmed and shielded so it can't move; tap the dimmed area to close.
- **Side placement follows the phone:** the bars go on the side away from Android's navigation bar, and switch when you turn the phone around. Settings → Screen can force *Left* or *Right*.
- **Pages bar:** Instrument, MIDI, Effects, Plugins, Co-Writer. Opens as a panel you can resize by dragging its edge.
- **Tools bar:** Settings, Library, Projects, Mixer (bottom sheet), S Pen & gestures, Theme, Split, Quantize.
- **Top bar:** project menu, undo/redo, play/stop, record, metronome, loop, position, tempo, key, zoom (− / Fit / +), Mark, AI status, full-screen lock.
- **Zoom:** pinch sideways for time, up/down for track height; − / Fit / + buttons; a song overview strip under the timeline that you can drag. Zoom uses CSS variables, so pinching doesn't re-render the song.

## Sections and Focus

- Tap **Mark** and drag (or drag across the ruler with the S Pen) to mark a section. Sections are colored bars above the ruler.
- Hold a section → **Focus** lifts just that part, and the tracks playing in it, into an uncluttered, looped workspace. Edits stay inside the section.
- **Done** puts it back at the same bars with your changes. **Cancel** restores it exactly as it was.

## Gestures (all configurable under S Pen & gestures)

| Target | 2 taps | 3 taps | 4 taps | S Pen button tap | S Pen button double |
|---|---|---|---|---|---|
| Clip | Edit | Duplicate | Focus | Split | Delete |
| Section | Zoom to it | Duplicate section | Focus | Loop it | — |
| Empty lane | New clip | Paste | — | Mark | — |

**Hold** anything to highlight it and open a quick menu out of the way of your work. Drag the menu by its top bar to move it (it remembers where you put it); it closes only with the **×** in its top-right corner.

## Plugins

All plugins are original Web Audio code (no third-party code, samples or impulse responses). Names are our own; each one lists the classic sound it's styled after.

- **Instruments:** Concert Grand (modeled piano), Tines EP (FM electric piano), Nova Wavetable, Sub Station (808 / reese / acid / analog bass), Atmos Pads (strings, choir, drones), String Theory (physical-model guitar, harp, koto), Drawbar Organ (with rotary speaker), Beat Lab (808, 909, boom bap, acoustic, lo-fi, trap).
- **Drum kit:** every drum track has a playable kit of drums and cymbals. *Record loop* counts in and repeats a 1, 2 or 4 bar beat while you tap more pieces into it; *Layer* takes back the last pass, *Erase* wipes one drum. *Edit kit* adds, swaps, moves, tunes and removes pieces (up to 16, 26 sounds in `js/drums.js`).
- **Keyboard:** plays several keys at once, and each finger can slide from key to key.
- **Effects:** Prism EQ, Iron FET, Velvet Opto, Glue Bus, Ceiling, Pocket Multi, Heat, Tape Echo, Halo Verb (incl. Bloom and Shimmer), Soft Chorus, Orbit Phaser, Flux Filter, Mountain Fuzz, Green Drive, Amp Room, Dust Box, Auto Swell, Pulse Trem, Wide Doubler, Vox Shift.
- **Sound Finder:** pick what you're working on and how it should feel; it ranks ready-made packages and single plugins.
- **Packages:** 34 editable plugin chains (some include an instrument). Apply one, tweak any knob, then save it as your own package. Packages also work on the master bus.

## Mixer

Bottom sheet with one strip per track (pan knob, LED meter, fader, mute/solo) and a master strip with a needle VU meter. Each track has its own insert chain; the master bus has its own chain plus a safety limiter.

## Security

Full details in [SECURITY.md](SECURITY.md). Summary:

- Static, browser-only app: no server, account, telemetry, analytics, cookies or third-party scripts and fonts.
- Strict Content Security Policy; AI models run only in sandboxed Web Workers behind a deny-by-default network gateway.
- Models are pinned to exact versions, SHA-256 checked before loading (fail-closed), and downloaded or deleted only after you approve a prompt.
- Destructive actions need confirmation (irreversible ones need you to type `DELETE`); deleted projects go to *Recently deleted* first.
- Hash-chained audit log and a live self-test under *Settings → Security & privacy*.
- The app is not claimed to be invulnerable; SECURITY.md lists the known limits.

## Look and fonts

The look follows the free *Studio Records* "DAW Studio Recording UI Pack" community kit on Figma:

- Charcoal surfaces: page `#16171B`, panels `#1B1C20`, cards `#202125`, raised `#26272C`, hairlines `rgba(255,255,255,.1)`.
- White controls (sliders, knobs, selected tabs and chips) with a soft green glow `rgba(1,176,117,.3)`.
- Track colors as card edges: vocal purple `#9747FF`, drums red `#FF5555`, keys/synth lime `#B3FF00`, bass amber `#F1B732` (plus `#FF8A3D`, `#1FC77E`, `#4FB3F6`, `#E356E3`). Older projects are recolored automatically.
- Red record button `#FE4938`; meters go green `#01B075` → amber → red; filled grey waveforms; light grey MIDI notes.
- Font: **Lato** for all text (SIL Open Font License, self-hosted; license in `fonts/`).
- Layout is EchoFlow's own; only the look comes from the kit. The kit's landscape screen puts the transport at the bottom — EchoFlow keeps it at the top.

## Troubleshooting

- **A bar stays at the top in full screen:** uninstall the home-screen app and add it again from Chrome.
- **Can't get out of the app:** swipe in from the edge to bring back Android's bars, then go Home. The app won't fight you for full screen.
- **Changes don't show up:** close the app fully and open it twice.
- **AI Lab is slow:** without WebGPU the models run on the CPU, single-threaded (GitHub Pages can't send the headers multi-threading needs). Lower the length or use the smaller model.
- **No sound:** check the phone isn't on silent and tap play once (browsers need a tap before audio starts).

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
js/capture-worklet.js AudioWorklet that captures mic/interface input for recording
fonts/                Lato (woff2) + SIL OFL license
```

Notes:
- Everything runs client-side in the browser: no cloud APIs, no inference server, no backend. Models download once from Hugging Face and are cached on the device.
- `Ministral-3B-Instruct-2410` was never released as open weights (API-only), so there is no ONNX/browser build of it; the Lyric Lab uses Mistral's official browser-ready `Ministral-3-3B-Instruct-2512-ONNX` instead. There is no Transformers.js build of Mistral 7B, and at ~4–5 GB it wouldn't fit a phone's memory anyway.
- Workers are plain `.js` ES modules (not `.ts`) so the app runs on GitHub Pages with no build step.
- GitHub Pages can't send the cross-origin isolation headers needed for multi-threaded WASM, so the CPU fallback runs single-threaded. WebGPU is unaffected.
- MusicGen Small can't take audio as input; "match my riff" works by putting the detected key and tempo into the prompt.

**Deploying:** push to `main` → the *Verified build and deploy* workflow builds `/vendor` and publishes to GitHub Pages. Bump `VERSION` in `sw.js` with each release so phones pick up the update.

**Testing (development):** serve the folder locally (`python3 -m http.server`) and drive it with Playwright in a phone-sized landscape viewport; touch swipes are simulated with Chrome DevTools touch events. Offline renders check every plugin preset for silence, clipping and NaNs.

## History (oldest first)

- Started as a Claude artifact; moved to GitHub Pages. AI Labs (MusicGen, Mistral/Qwen lyrics, Whisper) running on the phone.
- Zero-trust security architecture (CSP, worker gateway, pinned and hashed models, approvals, audit log).
- Landscape studio overhaul — hidden side bars, smooth zoom, Sections & Focus, S Pen and tap gestures, floating hold menu, plugin engine (8 instruments, 20 effects, 34 packages, Sound Finder).
- Full-screen and orientation handling (bars kept away from Android's system bars, lock button, never trapping the user); AI Labs open in portrait.
- Visual redesigns (iZotope-style, then a matte-hardware look) and finally the *Studio Records* Figma kit with Lato. The Array font was removed and purged from the repo history.

## Licenses

- EchoFlow code and plugins: original work by the owner.
- Lato: SIL Open Font License 1.1 (`fonts/Lato-OFL.txt`).
- `@huggingface/transformers` and ONNX Runtime: Apache 2.0 (bundled at build time; see `sbom.cdx.json` on the live site).
- AI model weights keep their own licenses, shown before each download.
