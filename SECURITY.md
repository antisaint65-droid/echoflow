# EchoFlow security architecture

EchoFlow is a static, browser-only app. There is no EchoFlow server, account, telemetry or analytics. This file records the threat model, the controls that are actually implemented, how they were tested, and the limits we can't remove. Nothing here claims the app is invulnerable.

## What the AI models can and cannot do

The models (MusicGen, Ministral/Qwen, Whisper) are **weights executed by ONNX Runtime inside Web Workers**. They are not code with tools: they receive text or audio and return text or audio. They have no access to the page, the DOM, storage, the filesystem, other tabs, the clipboard, the microphone, or application functions. Everything they return is treated as untrusted data: text is length-capped and inserted with escaping or `textContent`; audio is clamped and checked for NaN. Generated text is never executed.

| Operation | AI models | How it is enforced |
|---|---|---|
| Read/analyze data the user sends them | Allowed | Main thread passes only the specific text/audio for the task |
| Generate text/audio | Allowed | Output validated before use |
| Read host filesystem, other apps, other tabs, cookies, history | Denied | Browser sandbox; workers have no such APIs |
| Network requests | Denied except pinned model files | CSP `connect-src` allowlist (inherited via blob-wrapped workers) **and** the in-worker gateway (`workers/guard.js`) |
| WebSocket / XHR / EventSource / WebRTC in workers | Denied | Removed from the worker global scope; also blocked by CSP |
| Delete/modify/export user data | Denied | Models have no handle to any data; only trusted UI buttons can do this |
| Download/delete models | User approval | `authorize()` prompt in `js/security.js` |
| Change permissions or security settings | Denied | Settings are changed only by the user in the Security & privacy panel |

## Studio server (optional, user-run)

The user can connect their own GPU server (the Colab notebook in `notebooks/`, running `server/studio_server.py`, or their own PC) to use bigger models. This is the only path by which user audio leaves the phone, and it is off by default.

- Connecting requires the user to approve a prompt naming the server; the server must answer as an EchoFlow server. The link and passcode are stored only on that device (`echoflow.studio.v1`).
- Each job shows an approval naming the take, its length and size, the prompt and the server; offline mode blocks all sends. Sends are audit-logged.
- Requests are made from the page (never from AI workers, whose gateway still allows only Hugging Face). CSP `connect-src` allows only `https://*.trycloudflare.com` for this; the client also rejects any non-HTTPS or non-tunnel address. Requests send no cookies or referrer.
- The server requires the passcode (constant-time comparison), allows browser calls only from the app's origin (CORS), runs one job at a time, drops each result after handing it over (or after 10 minutes), and stores nothing on disk.
- Responses are treated as untrusted: size and length limits, decoded only as audio, non-finite samples zeroed.
- Limits: a quick Cloudflare tunnel address is public — the passcode is the protection, so share it only with people you trust. Whoever runs the server can see the audio sent to it.

## Phone AI app (optional, on this phone)

Lyric Lab can use a bigger model running in a separate app on the same phone (for example OlliteRT with Gemma 4), outside the browser's per-tab memory limit. It is off until the user picks "Phone AI app" in Lyric Lab's Model menu and connects.

- Only loopback addresses are accepted: `http://127.0.0.1:<port>` or `http://localhost:<port>` (ports 1024–65535). CSP `connect-src` allows only `http://127.0.0.1:*` and `http://localhost:*` for this, and `js/phoneai.js` rejects any other address, so lyrics never leave the phone.
- Connecting requires the user to approve a prompt naming the address, and is audit-logged. The address, the chosen model and an optional bearer token are stored only on that device (`echoflow.phoneai.v1`).
- Requests are made from the page (never from AI workers), with no cookies or referrer, and use `targetAddressSpace: 'loopback'` so Chrome shows its Local Network Access prompt. The app must allow EchoFlow's origin (CORS).
- Only the lyric booth's lines, mood and rhyme scheme are sent. Replies are treated as untrusted text: capped at 8,000 characters, `<think>` blocks removed, cleaned to 1–4 lines of at most 90 characters, and shown as text only.
- If the app isn't running or doesn't allow EchoFlow, Lyric Lab falls back to the in-browser Qwen2.5 Lite.
- Limit: any app on the phone could listen on a loopback port. Connect only to an AI app you installed yourself.

## Controls

**Content Security Policy** (meta tag in `index.html`): `default-src 'none'`; scripts only from this origin (plus `'wasm-unsafe-eval'` for WebAssembly); no inline scripts, no `eval`; `connect-src` only this origin, Hugging Face, Cloudflare tunnels (Studio server) and loopback (phone AI app); `object-src`, `frame-src`, `form-action`, `base-uri` all `none`; `upgrade-insecure-requests`. No third-party scripts or fonts are loaded.

**Worker isolation**: every AI worker is started from a tiny `blob:` wrapper that imports the real worker. Tested in Chrome: a worker loaded directly from its URL does **not** inherit a meta CSP, while a blob-wrapped one does. The gateway (`workers/guard.js`) is imported before the inference engine and denies by default. It allows only `GET` requests to `https://huggingface.co/<approved repo>/resolve/<pinned 40-char commit>/<file>` where the file is `.onnx`, `.onnx_data`, `.json`, `.txt`, `.model` or `.jinja`. Pickle/`.bin`/`.pt` files are refused. Requests are sent without credentials or referrer. In **offline mode** every download is refused.

**Trusted model registry** (`js/models.js`): publisher, repository, immutable commit, license and size for each model. Models never update silently: a new version requires an app update that changes the pinned commit. A model is downloaded only after the user approves a prompt showing the publisher, source, version, license and size.

**Model integrity**: each weight file is SHA-256 fingerprinted as it downloads (streamed, `js/sha256.js`, verified against Node's crypto in tests). Before every load (setting on by default), the cached files are re-hashed and compared; any mismatch is **fail-closed** (the model is not loaded) and logged. Limitation: the first download is trusted on the basis of HTTPS plus the pinned commit — these models don't ship publisher signatures.

**Supply chain** (`.github/workflows/pages.yml`, `scripts/build.mjs`): the inference engine (`@huggingface/transformers` 3.8.1 and its ONNX Runtime) is installed in GitHub Actions with install scripts disabled. Registry signatures and provenance are checked with `npm audit signatures`, and the build fails on critical vulnerabilities. The engine is bundled into `/vendor` on this origin, and an SHA-384 manifest (`vendor/integrity.json`), a CycloneDX SBOM (`sbom.cdx.json`) and the resolved lockfile are published with the site.

**Authorization**: destructive or sensitive actions (model download/delete, take delete, permanent project delete) go through `authorize()`, a trusted modal that names the exact resource and consequence. Irreversible actions require typing `DELETE`. The approval applies to that one operation only, and model text can never produce an approval.

**Recovery**: deleted projects go to *Recently deleted* and can be restored; permanent deletion is separate and irreversible-confirmed. Projects can be exported/imported as JSON. Imports are size-limited and strictly validated (known fields only, clamped numbers, sanitized strings, safe colours/ids). Undo/redo covers DAW and Lab edits.

**Audit log**: append-only, SHA-256 hash-chained entries in IndexedDB (model installs/loads/deletes, integrity results, blocked network requests, approvals and denials, deletions, exports, microphone permission, resource stops, setting changes). Its chain is verified in the panel. No passwords, tokens or file contents are logged.

**Resource limits**: a user-set AI memory budget (least-recently-used models unload first; models above the budget are refused), a per-task time limit and a stall watchdog that terminate the worker, cancellation buttons, capped generation lengths (MusicGen ≤12 s, LLM ≤512 tokens and ≤4 lyric lines, Whisper ≤10 min audio), and idle models auto-unload after 2 minutes.

**Privacy**: no telemetry, analytics, trackers, cookies or third-party fonts. `Referrer-Policy: no-referrer`. The only outbound traffic is approved model downloads from Hugging Face, which reveal the device's IP address and browser to Hugging Face, and never user content. The microphone is requested only when the user taps Record or turns on monitoring, and it is released when leaving a Lab.

**Clickjacking**: the app refuses to run inside a frame (JavaScript check; see limits).

## Known limits (can't be fixed on GitHub Pages, or deliberately accepted)

- GitHub Pages can't send HTTP headers, so there is no `Permissions-Policy`, no `frame-ancestors` (replaced by a JS frame check), no COOP/COEP. Without COOP/COEP there is no `SharedArrayBuffer`, so the CPU fallback runs single-threaded. WebGPU is unaffected. A meta CSP also can't use reporting.
- `style-src 'unsafe-inline'` is required by the UI's inline styles. Mitigation: all user/model text is escaped, colours are validated, and scripts remain strictly same-origin.
- `'wasm-unsafe-eval'` is required to compile WebAssembly. JavaScript `eval` stays blocked.
- A Web Worker is not a complete security boundary. Protection relies on the browser's process sandbox, CSP, the gateway, and the fact that models are data, not code.
- Data at rest is stored in the browser's origin-isolated storage, unencrypted by the app. No passwords, keys or credentials are stored, and Android's device encryption applies. App-level encryption would need a user passphrase, which is not implemented.
- The audit log is tamper-evident, not tamper-proof: someone with physical access and developer tools can clear site data.
- GitHub Actions are pinned to major-version tags, not commit SHAs, and the lockfile is generated at build time and published (`/package-lock.json`). Committing that lockfile and SHA-pinning the actions are recommended follow-ups.
- Malicious browser extensions and compromised browsers/OS are out of scope for a web page.

## Tests run (headless Chrome, Dec 2026)

In-app self-test (*Security & privacy → Run self-test*): CSP active; no inline scripts; page blocked from example.com (CSP violation observed); `eval` blocked; not framed; AI workers inherit CSP (raw worker fetch blocked); gateway refuses unapproved host, unapproved repo, unpinned `main` revision, `.bin` files and POST; offline mode refuses an approved file; no WebSocket/XHR/EventSource in workers; audit hash chain verifies. Result: all security checks passed. Storage persistence is informational.

End-to-end: download prompt appears before any model fetch; declining leaves nothing downloaded; take deletion requires approval (cancel keeps it); permanent project deletion is disabled until `DELETE` is typed; trash restore works; the audit log recorded each event. SHA-256 implementation matched Node's `crypto` on 12 sizes (0 B to 3 MB, random chunking).

Not yet tested: real model downloads and inference (the build sandbox can't reach Hugging Face), and the GitHub Actions build itself. These will be verified on the first deploy.

## Reporting

Open an issue on this repository. Please don't include personal data.
