# EchoFlow Studio Server — runs bigger audio models on a GPU (Google Colab or your own PC) for the EchoFlow app.
# Jobs: MusicGen text-to-music, riff continuation, melody-following, Demucs guitar isolation and stem splitting.
# Only requests that carry the passcode are served, only the EchoFlow app's web address may call it from a browser,
# one job runs at a time, and nothing you send is kept: inputs and results live in memory and are dropped after use.
import base64, hmac, io, os, secrets, threading, time, traceback, uuid
import numpy as np, soundfile as sf, torch, torchaudio
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

KEY = os.environ.get('ECHOFLOW_KEY') or secrets.token_urlsafe(12)
ORIGINS = [o for o in os.environ.get('ECHOFLOW_ORIGINS', 'https://antisaint65-droid.github.io').split(',') if o]
MAX_UPLOAD = 100 * 1024 * 1024
DEV = 'cuda' if torch.cuda.is_available() else 'cpu'
DT = torch.float16 if DEV == 'cuda' else torch.float32

app = FastAPI(title='EchoFlow Studio Server', docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=['GET', 'POST', 'DELETE'], allow_headers=['X-EchoFlow-Key', 'Content-Type'], max_age=600)

def check(key):
    if not key or not hmac.compare_digest(key.encode(), KEY.encode()):
        raise HTTPException(401, 'wrong passcode')

# ---------- models (loaded on first use, kept while the server runs) ----------
_models, _lock = {}, threading.Lock()
def musicgen(kind):
    name = {'medium': 'facebook/musicgen-medium', 'melody': 'facebook/musicgen-melody'}[kind]
    if name not in _models:
        from transformers import AutoProcessor, MusicgenForConditionalGeneration, MusicgenMelodyForConditionalGeneration
        cls = MusicgenMelodyForConditionalGeneration if kind == 'melody' else MusicgenForConditionalGeneration
        m = cls.from_pretrained(name, torch_dtype=DT).to(DEV).eval()
        m.audio_encoder.to(torch.float32)  # EnCodec in half precision crackles and distorts; the decoder stays fast in fp16
        _models[name] = (AutoProcessor.from_pretrained(name), m)
    return _models[name]
def demucs():
    if 'demucs' not in _models:
        from demucs.pretrained import get_model
        _models['demucs'] = get_model('htdemucs_6s').to(DEV).eval()
    return _models['demucs']

# ---------- audio helpers ----------
def load(raw, sr_out, mono):
    x, sr = sf.read(io.BytesIO(raw), dtype='float32', always_2d=True)  # (n, ch)
    t = torch.from_numpy(x.T.copy())
    if sr != sr_out: t = torchaudio.functional.resample(t, sr, sr_out)
    if mono: t = t.mean(0, keepdim=True)
    elif t.shape[0] == 1: t = t.repeat(2, 1)
    return t[:2]
def wav_bytes(t, sr):
    a = t.detach().float().cpu().numpy()
    a = np.clip(a / max(1.0, float(np.abs(a).max()) / 0.98), -1, 1).T
    b = io.BytesIO(); sf.write(b, a, sr, format='WAV', subtype='PCM_16'); return b.getvalue()

def prep(inp):  # the riff audio goes to EnCodec (fp32); chroma and text features go to the fp16 decoder
    return {k: (v.to(DEV, torch.float32 if k == 'input_values' else DT) if v.dtype.is_floating_point else v.to(DEV)) for k, v in inp.items()}

# ---------- jobs ----------
JOBS, QUEUE, CV = {}, [], threading.Condition()
def run(job):
    p, raw = job['params'], job.pop('raw', None)
    kind, prompt = job['kind'], (p.get('prompt') or '').strip()[:300]
    secs = float(min(30, max(2, float(p.get('seconds', 10)))))
    guidance = float(min(10, max(1, float(p.get('guidance', 3)))))
    temp = float(min(1.5, max(.5, float(p.get('temperature', 1)))))
    out = {}
    if kind in ('generate', 'continue'):
        proc, m = musicgen('medium'); sr = m.config.audio_encoder.sampling_rate
        if kind == 'continue':
            a = load(raw, sr, True)[0][: int(sr * 10)].numpy()  # up to 10 s of the riff
            inp = proc(audio=a, sampling_rate=sr, text=[prompt or 'continue this guitar riff'], padding=True, return_tensors='pt')
        else:
            inp = proc(text=[prompt or 'acoustic guitar'], padding=True, return_tensors='pt')
        inp = prep(inp)
        with torch.inference_mode():
            y = m.generate(**inp, do_sample=True, guidance_scale=guidance, temperature=temp, max_new_tokens=int(secs * 50))
        out['audio'] = wav_bytes(y[0], sr)
    elif kind == 'melody':
        proc, m = musicgen('melody'); sr = m.config.audio_encoder.sampling_rate
        a = load(raw, sr, True)[0][: int(sr * 30)].numpy()
        inp = proc(audio=a, sampling_rate=sr, text=[prompt or 'full band arrangement'], padding=True, return_tensors='pt')
        inp = prep(inp)
        with torch.inference_mode():
            y = m.generate(**inp, do_sample=True, guidance_scale=guidance, temperature=temp, max_new_tokens=int(secs * 50))
        out['audio'] = wav_bytes(y[0], sr)
    elif kind in ('isolate', 'stems'):
        from demucs.apply import apply_model
        m = demucs(); sr = m.samplerate
        x = load(raw, sr, False)[:, : sr * 600]
        ref = x.mean(0); mu, sd = ref.mean(), ref.std() + 1e-8
        with torch.inference_mode():
            s = apply_model(m, ((x - mu) / sd)[None].to(DEV), shifts=1, split=True, overlap=.25, progress=False)[0]
        s = s * sd + mu
        want = ['guitar'] if kind == 'isolate' else [n for n in m.sources if n in (p.get('stems') or m.sources)]
        out['stems'] = {n: wav_bytes(s[m.sources.index(n)], sr) for n in want}
        if kind == 'isolate' and p.get('denoise'):
            import noisereduce as nr
            g = s[m.sources.index('guitar')].float().cpu().numpy()
            out['stems']['guitar'] = wav_bytes(torch.from_numpy(nr.reduce_noise(y=g, sr=sr, stationary=True, prop_decrease=.8)), sr)
    else:
        raise ValueError('unknown job')
    return out

def worker():
    while True:
        with CV:
            while not QUEUE: CV.wait()
            jid = QUEUE.pop(0)
        job = JOBS.get(jid)
        if not job or job['state'] == 'cancelled': continue
        job.update(state='running', started=time.time())
        try:
            job['result'] = run(job); job['state'] = 'done'
        except Exception as e:
            traceback.print_exc(); job['state'] = 'error'; job['error'] = str(e)[:300]
            if DEV == 'cuda': torch.cuda.empty_cache()
        job['finished'] = time.time()
threading.Thread(target=worker, daemon=True).start()

def sweeper():  # results are dropped 10 minutes after they finish, even if never collected
    while True:
        time.sleep(30); now = time.time()
        for k in [k for k, j in JOBS.items() if j.get('finished') and now - j['finished'] > 600]: JOBS.pop(k, None)
threading.Thread(target=sweeper, daemon=True).start()

@app.get('/health')
def health(x_echoflow_key: str = Header(None)):
    check(x_echoflow_key)
    gpu = torch.cuda.get_device_name(0) if DEV == 'cuda' else 'CPU only'
    return {'ok': True, 'app': 'echoflow-studio', 'version': 1, 'gpu': gpu, 'queue': len(QUEUE), 'jobs': ['generate', 'continue', 'melody', 'isolate', 'stems']}

@app.post('/jobs')
async def submit(kind: str = Form(...), params: str = Form('{}'), audio: UploadFile = File(None), x_echoflow_key: str = Header(None)):
    check(x_echoflow_key)
    import json
    if kind not in ('generate', 'continue', 'melody', 'isolate', 'stems'): raise HTTPException(400, 'unknown job')
    raw = await audio.read(MAX_UPLOAD + 1) if audio else None
    if raw is not None and len(raw) > MAX_UPLOAD: raise HTTPException(413, 'file too big')
    if kind != 'generate' and not raw: raise HTTPException(400, 'this job needs audio')
    try: p = json.loads(params)
    except Exception: raise HTTPException(400, 'bad params')
    jid = uuid.uuid4().hex
    JOBS[jid] = {'kind': kind, 'params': p if isinstance(p, dict) else {}, 'raw': raw, 'state': 'queued', 'created': time.time()}
    with CV: QUEUE.append(jid); CV.notify()
    return {'id': jid, 'position': len(QUEUE)}

@app.get('/jobs/{jid}')
def status(jid: str, x_echoflow_key: str = Header(None)):
    check(x_echoflow_key)
    j = JOBS.get(jid)
    if not j: raise HTTPException(404, 'no such job')
    r = {'state': j['state'], 'kind': j['kind']}
    if j['state'] == 'queued': r['position'] = QUEUE.index(jid) + 1 if jid in QUEUE else 0
    if j['state'] == 'running': r['elapsed'] = round(time.time() - j['started'], 1)
    if j['state'] == 'error': r['error'] = j.get('error')
    if j['state'] == 'done':
        res = j.pop('result', {}) or {}; JOBS.pop(jid, None)  # handed over once, then forgotten
        if 'audio' in res: r['audio'] = base64.b64encode(res['audio']).decode()
        if 'stems' in res: r['stems'] = {k: base64.b64encode(v).decode() for k, v in res['stems'].items()}
    return JSONResponse(r)

@app.delete('/jobs/{jid}')
def cancel(jid: str, x_echoflow_key: str = Header(None)):
    check(x_echoflow_key)
    j = JOBS.get(jid)
    if j and j['state'] == 'queued':
        j['state'] = 'cancelled'
        with CV:
            if jid in QUEUE: QUEUE.remove(jid)
    JOBS.pop(jid, None) if j and j['state'] != 'running' else None
    return Response(status_code=204)
