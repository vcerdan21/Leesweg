#!/usr/bin/env python3
"""Herramienta de textos de Leesweg.

  python3 leesweg.py comprobar historia.json [--app CARPETA]
      Revisa que el texto esté completo y bien formado. Con --app (la carpeta de la app)
      también dice qué palabras son nuevas respecto a los textos que ya tiene la app.

  python3 leesweg.py crear historia.json [--app CARPETA] [--voz MODELO.onnx] [--salida CARPETA]
      Comprueba, graba el audio que falte con Piper y crea <id>.leesweg.json:
      el archivo que se abre en la app con «Añadir texto».

  python3 leesweg.py integrar paquete.leesweg.json CARPETA_APP
      Mete el texto de forma fija en la app (data/historias.js, data/audio.js y audio/).
      Si ya existe un texto con el mismo id, lo sustituye.

  python3 leesweg.py comprobar-app CARPETA_APP
      Revisa todos los textos que ya están en la app (y que el índice de audio cuadre).

  python3 leesweg.py sellar CARPETA_APP
      Recalcula data/audio.js (la huella de cada paquete de audio). «integrar» ya lo hace solo;
      úsalo si cambias a mano algún MP3 de audio/.

Necesita: node (para leer los archivos .js de la app), y para el audio:
pip install piper-tts, ffmpeg y la voz neerlandesa de Piper nl-rdh-medium
(https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-nl-rdh-medium.tar.gz).
"""
import argparse, base64, datetime, hashlib, json, os, re, shutil, subprocess, sys, tempfile, wave

LVLS = ['A1', 'A2', 'B1', 'B2']          # niveles que la app sabe mostrar
WRE = re.compile(r"[’']s(?=\s)|[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[’'][A-Za-zÀ-ÖØ-öø-ÿ]+)*")   # igual que en js/app.js
PUNCT = re.compile(r'[“”«»"!?¿¡.,;:()…]')
VOZ_DEF = os.environ.get('LEESWEG_VOZ', os.path.expanduser('~/voices/nl-rdh-medium.onnx'))


def key_of(t):
    return str(t).lower().replace('’', "'")


def aud_key(t):  # igual que audKey() en data/audio.js
    t = PUNCT.sub(' ', str(t).lower().replace('’', "'"))
    return re.sub(r'\s+', ' ', t).strip()


def toks(t):
    return WRE.findall(str(t))


def sentences(st):
    return [s for par in st['p'] for s in par]


def texts(st):
    return [st['title']] + [s[0] for s in sentences(st)] + [t[0] for t in st.get('tf', [])]


def dict_entry(st, k):
    v = st.get('dict', {}).get(k)
    if v is None:
        return None
    v = list(v) + [''] * (6 - len(v))
    return {'es': v[0], 'en': v[1], 'l': v[2], 'les': v[3], 'len': v[4], 'pl': v[5]}


def multi_keys_in_text(keys, st):
    """Claves de varias palabras que aparecen juntas en el texto (como las busca la app)."""
    found = set()
    for t in texts(st):
        tk = [key_of(x) for x in toks(t)]
        for n in (2, 3):
            for i in range(len(tk) - n + 1):
                k = ' '.join(tk[i:i + n])
                if k in keys:
                    found.add(k)
    return found


# ---------- leer la app ----------
NODE_READ = r"""
const fs=require('fs'),path=require('path');const dir=process.argv[1];const out={};
const rd=f=>{const p=path.join(dir,f);return fs.existsSync(p)?fs.readFileSync(p,'utf8'):''};
eval(rd('data/historias.js')+';out.STORIES=typeof STORIES!=="undefined"?STORIES:[];');
eval(rd('data/diccionario.js')+';out.DICT_SRC=typeof DICT_SRC!=="undefined"?DICT_SRC:"";');
eval(rd('data/audio.js')+';out.AUDIO_PACKS=typeof AUDIO_PACKS!=="undefined"?AUDIO_PACKS:[];');
process.stdout.write(JSON.stringify(out));
"""


def read_app(appdir):
    if not os.path.exists(os.path.join(appdir, 'data/historias.js')):
        sys.exit(f'No encuentro {appdir}/data/historias.js: ¿es la carpeta de la app?')
    r = subprocess.run(['node', '-e', NODE_READ, appdir], capture_output=True, text=True)
    if r.returncode:
        sys.exit('No se pueden leer los archivos de la app:\n' + r.stderr[-2000:])
    app = json.loads(r.stdout)
    D = {}
    for line in app['DICT_SRC'].strip().split('\n'):
        f = line.split('|')
        if f and f[0]:
            D[f[0]] = f
    app['DICT'] = D
    return app


def known_words(app, skip_id=None):
    """Formas y formas base que ya salen en la app (diccionario general + diccionarios de cada texto)."""
    known = set()
    def add(k, base):
        known.add(k)
        if base:
            known.add(key_of(re.sub(r'^(de|het) ', '', base, flags=re.I)))
    for k, f in app['DICT'].items():
        add(k, f[3] if len(f) > 3 else '')
    for s in app['STORIES']:
        if s.get('id') == skip_id:
            continue
        for k, v in (s.get('dict') or {}).items():
            add(k, v[2] if len(v) > 2 else '')
    return known


# ---------- comprobar ----------
def check(st, app=None):
    E, W, I = [], [], []   # errores, avisos, información
    req = {'id': str, 'lvl': str, 'title': str, 'es': str, 'en': str, 'desc': str, 'hue': str,
           'p': list, 'keys': list, 'ch': list, 'tf': list, 'dict': dict}
    for f, ty in req.items():
        if not isinstance(st.get(f), ty):
            E.append(f'Falta el campo «{f}» o no es del tipo correcto.')
    if E:
        return E, W, I
    if not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', st['id']):
        E.append(f'id «{st["id"]}»: solo minúsculas, números y guiones (p. ej. «de-verjaardag»).')
    if st['lvl'] not in LVLS:
        E.append(f'lvl «{st["lvl"]}»: tiene que ser uno de {", ".join(LVLS)}.')
    if not re.fullmatch(r'#[0-9A-Fa-f]{6}', st['hue']):
        E.append('hue: color en formato #RRGGBB.')
    D = st['dict']
    for k, v in D.items():
        if k != key_of(k) or k != k.strip() or '  ' in k:
            E.append(f'dict «{k}»: la clave va en minúsculas, con apóstrofo recto (\') y sin espacios de más.')
        if not isinstance(v, list) or not 2 <= len(v) <= 6 or not all(isinstance(x, str) for x in v):
            E.append(f'dict «{k}»: tiene que ser [español, inglés, forma base, español base, inglés base, plural] (mínimo los dos primeros).')
            continue
        if not v[0].strip() or not v[1].strip():
            E.append(f'dict «{k}»: falta la traducción al español o al inglés.')
        v = v + [''] * (6 - len(v))
        base, les, len_, pl = v[2], v[3], v[4], v[5]
        art = re.match(r'^(de|het) (.+)$', base)
        if base and not (art and key_of(art.group(2)) == k) and not (les.strip() and len_.strip()):
            E.append(f'dict «{k}»: forma base «{base}» sin su traducción (campos 4 y 5).')
        if pl and not art:
            E.append(f'dict «{k}»: tiene plural pero la forma base no lleva artículo («de …» / «het …»).')
        if art and not pl:
            W.append(f'dict «{k}»: sustantivo sin plural (sexto campo).')
        if len(k.split(' ')) > 3:
            E.append(f'dict «{k}»: la app solo reconoce expresiones de 2 o 3 palabras seguidas.')
    sents = sentences(st)
    for i, s in enumerate(sents):
        if not isinstance(s, list) or not 3 <= len(s) <= 4 or not all(isinstance(x, str) and x.strip() for x in s[:3]):
            E.append(f'Frase {i + 1}: tiene que ser [neerlandés, español, inglés] o [neerlandés, español, inglés, nota].')
    if E:
        return E, W, I
    # cada palabra del texto tiene traducción
    missing = {}
    for where, t in [('título', st['title'])] + [(f'frase {i + 1}', s[0]) for i, s in enumerate(sents)] + \
                    [(f'pregunta {i + 1}', q[0]) for i, q in enumerate(st['tf'])]:
        for w in toks(t):
            if key_of(w) not in D:
                missing.setdefault(key_of(w), where)
    for k, where in missing.items():
        E.append(f'Palabra sin traducción en dict: «{k}» ({where}).')
    used = set(key_of(w) for t in texts(st) for w in toks(t))
    multi = {k for k in D if ' ' in k}
    used_multi = multi_keys_in_text(multi, st)
    for k in D:
        if ' ' in k and k not in used_multi:
            W.append(f'dict «{k}»: esas palabras no salen seguidas en el texto, la app no la usará.')
        elif ' ' not in k and k not in used:
            W.append(f'dict «{k}»: no sale en el texto.')
    # bloques
    if len(st['ch']) != len(sents):
        E.append(f'ch: hay {len(st["ch"])} líneas y {len(sents)} frases; tiene que haber una línea por frase, en orden.')
    else:
        for i, (line, s) in enumerate(zip(st['ch'], sents)):
            parts = line.split(' | ')
            chunk_toks = []
            for c in parts:
                f = c.split('=')
                if len(f) != 3 or not all(x.strip() for x in f):
                    E.append(f'ch, frase {i + 1}: el bloque «{c}» tiene que ser «neerlandés=español=inglés».')
                    continue
                n = toks(f[0])
                if not n:
                    E.append(f'ch, frase {i + 1}: el bloque «{c}» no tiene palabras en neerlandés.')
                chunk_toks += [key_of(x) for x in n]
            sent_toks = [key_of(x) for x in toks(s[0])]
            if chunk_toks != sent_toks:
                E.append(f'ch, frase {i + 1}: los bloques no reproducen la frase palabra por palabra.\n'
                         f'      frase:   {" ".join(sent_toks)}\n      bloques: {" ".join(chunk_toks)}')
            if len(parts) < 2 and len(sent_toks) > 6:
                W.append(f'ch, frase {i + 1}: frase larga en un solo bloque; mejor dividirla.')
    # palabras clave
    alltext = ' '.join(s[0] for s in sents)
    if not 4 <= len(st['keys']) <= 12:
        W.append(f'keys: hay {len(st["keys"])}; lo normal son 6–10.')
    for k in st['keys']:
        if not isinstance(k, list) or len(k) != 4 or not all(isinstance(x, str) and x.strip() for x in k):
            E.append(f'keys: {k} tiene que ser [forma de diccionario, forma en el texto, español, inglés].')
            continue
        if not re.search(r"(^|[^A-Za-zÀ-ÖØ-öø-ÿ’'])" + re.escape(k[1]) + r"(?=$|[^A-Za-zÀ-ÖØ-öø-ÿ’'])", alltext, re.I):
            E.append(f'keys «{k[0]}»: la forma «{k[1]}» no aparece tal cual en el texto.')
        g = dict_entry(st, key_of(k[1]))
        if g and g['l'] and key_of(g['l']) != key_of(k[0]):
            W.append(f'keys «{k[0]}»: en dict la forma base de «{k[1]}» es «{g["l"]}»; deberían coincidir.')
        if g and not g['l'] and key_of(k[0]) != key_of(k[1]) and len(k[0].split()) == 1:
            W.append(f'keys «{k[0]}»: en dict «{k[1]}» no tiene forma base.')
    # preguntas
    if not 3 <= len(st['tf']) <= 6:
        W.append(f'tf: hay {len(st["tf"])} preguntas; lo normal son 4.')
    for i, q in enumerate(st['tf']):
        if not isinstance(q, list) or len(q) < 5 or not isinstance(q[3], bool) or not all(isinstance(x, str) and x.strip() for x in q[:3]):
            E.append(f'tf {i + 1}: tiene que ser [neerlandés, español, inglés, true/false, "párrafo.frase"].')
            continue
        m = re.fullmatch(r'(\d+)\.(\d+)', str(q[4]))
        if not m or int(m.group(1)) >= len(st['p']) or int(m.group(2)) >= len(st['p'][int(m.group(1))]):
            E.append(f'tf {i + 1}: la referencia «{q[4]}» no apunta a ninguna frase (se cuenta desde 0).')
    if st['tf'] and all(q[3] for q in st['tf'] if isinstance(q, list) and len(q) > 3) or \
       st['tf'] and not any(q[3] for q in st['tf'] if isinstance(q, list) and len(q) > 3):
        W.append('tf: mezcla verdaderas y falsas.')
    # resumen
    nwords = sum(len(toks(s[0])) for s in sents)
    I.append(f'{len(sents)} frases, {nwords} palabras, {len(st["keys"])} palabras clave, {len(st["tf"])} preguntas, {len(D)} entradas en dict.')
    if app:
        if any(s.get('id') == st['id'] for s in app['STORIES']):
            I.append(f'Ya hay un texto con id «{st["id"]}» en la app: «integrar» lo sustituirá.')
        known = known_words(app, skip_id=st['id'])
        new = []
        for k in sorted(used):
            g = dict_entry(st, k)
            lemma = key_of(re.sub(r'^(de|het) ', '', g['l'], flags=re.I)) if g and g['l'] else k
            if k not in known and lemma not in known and not (g and g['es'][:1].isupper() and not g['l']):
                new.append(lemma)
        new = sorted(set(new))
        I.append(f'Palabras nuevas respecto a la app ({len(new)}): {", ".join(new) if new else "ninguna"}')
        gm = {k for k in app['DICT'] if ' ' in k and k not in D}
        hit = multi_keys_in_text(gm, st)
        for k in sorted(hit):
            I.append(f'La expresión «{k}» del diccionario general se reconocerá junta en este texto '
                     f'(«{app["DICT"][k][1]}»). Si en este contexto no encaja, añádela a dict con el sentido correcto.')
    return E, W, I


def report(E, W, I):
    for x in I:
        print('·', x)
    for x in W:
        print('AVISO:', x)
    for x in E:
        print('ERROR:', x)
    print('OK: el texto está completo.' if not E else f'{len(E)} errores por corregir.')
    return not E


# ---------- audio ----------
def audio_jobs(st):
    """Qué hay que grabar, en el mismo orden y con las mismas claves que usa la app."""
    jobs, w, f = {}, [], []
    def job(cat, text):
        k = aud_key(text)
        if not k:
            return None
        if k not in jobs:
            jobs[k] = {'key': k, 'cat': cat, 'text': re.sub(r'[“”«»"]', '', str(text)).strip()}
        return k
    def add(lst, k):
        if k and k not in lst:
            lst.append(k)
    for t in texts(st):
        add(f, job('s', t))
    for line in st['ch']:
        for c in line.split(' | '):
            add(f, job('f', c.split('=')[0]))
    D = st['dict']
    seen = []
    for t in texts(st):
        for x in toks(t):
            k = key_of(x)
            if k not in seen:
                seen.append(k)
    seen += sorted(multi_keys_in_text({k for k in D if ' ' in k}, st))
    for k in seen:
        g = dict_entry(st, k)
        if not g:
            continue
        add(w, job('w', re.sub(r"^'s", '’s', k)))
        if g['l']:
            add(w, job('w', g['l']))
        if g['pl']:
            add(w, job('w', g['pl']))
    for k in st['keys']:
        add(w, job('w', k[0]))
    return jobs, w, f


def record(st, workdir, voz, appdir=None):
    jobs, wkeys, fkeys = audio_jobs(st)
    clips = os.path.join(workdir, 'clips')
    os.makedirs(clips, exist_ok=True)
    fname = lambda j: os.path.join(clips, hashlib.md5(j['key'].encode()).hexdigest()[:10] + '-' + j['cat'] + '.mp3')
    reused = 0
    if appdir:   # lo que ya está grabado en la app se reutiliza tal cual: suena igual en todos los textos
        app = read_app(appdir)
        for pk in app['AUDIO_PACKS']:
            path = os.path.join(appdir, 'audio', pk['n'])
            if not os.path.exists(path):
                continue
            data = None
            for k, o, l in pk['k']:
                if k in jobs and not jobs[k].get('reused') and jobs[k]['cat'] in ('w', 'f', 's'):
                    data = data or open(path, 'rb').read()
                    open(fname(jobs[k]), 'wb').write(data[o:o + l])
                    jobs[k]['reused'] = True
                    reused += 1
    todo = [j for j in jobs.values() if not os.path.exists(fname(j))]
    print(f'Audio: {len(jobs)} clips ({reused} reutilizados de la app), {len(todo)} por grabar.')
    if todo:
        if not os.path.exists(voz):
            sys.exit(f'No encuentro la voz {voz}. Descárgala y descomprímela (ver la ayuda del script) o usa --voz.')
        import warnings
        warnings.filterwarnings('ignore')
        from piper import PiperVoice, SynthesisConfig
        v = PiperVoice.load(voz)
        trim = ('silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.04,'
                'areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse')
        tmp = tempfile.mkdtemp()
        for n, j in enumerate(todo, 1):
            word = j['cat'] == 'w'
            text = j['text'] + '.' if word else j['text']
            short = word and len(j['key'].replace(' ', '')) <= 4
            takes = 3 if short else 1    # las palabras cortas a veces salen cortadas: se graban 3 tomas y se queda la más larga
            best = None
            for t in range(takes):
                wav = os.path.join(tmp, f'{n}-{t}.wav')
                cfg = SynthesisConfig(length_scale=(1.25 if short else 1.12) if word else 1.05,
                                      noise_scale=0.667 if t == 0 else 0.5 + 0.12 * t)
                with wave.open(wav, 'wb') as wf:
                    v.synthesize_wav(text, wf, syn_config=cfg)
                mp3 = wav[:-4] + '.mp3'
                subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-af', trim, '-ac', '1',
                                '-ar', '22050', '-b:a', '40k', mp3], check=True)
                if best is None or os.path.getsize(mp3) > os.path.getsize(best):
                    best = mp3
            shutil.move(best, fname(j))
            if n % 25 == 0 or n == len(todo):
                print(f'  {n}/{len(todo)}')
        shutil.rmtree(tmp, ignore_errors=True)
    packs = []
    for suffix, keys in (('w', wkeys), ('f', fkeys)):
        data, idx = bytearray(), []
        for k in keys:
            b = open(fname(jobs[k]), 'rb').read()
            idx.append([k, len(data), len(b)])
            data += b
        packs.append({'n': f'{st["id"]}-{suffix}.mp3', 'k': idx, 'data': bytes(data)})
    return packs


def build_package(st, packs, out):
    pkg = {'app': 'leesweg', 'tipo': 'texto', 'v': 1, 'creado': datetime.date.today().isoformat(),
           'historia': st,
           'audio': [{'n': p['n'], 'k': p['k'], 'b64': base64.b64encode(p['data']).decode()} for p in packs]}
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump(pkg, fh, ensure_ascii=False, separators=(',', ':'))
    return out


def load_story(path):
    with open(path, encoding='utf-8') as fh:
        d = json.load(fh)
    if d.get('app') == 'leesweg' and d.get('tipo') == 'texto':
        return d['historia'], d
    return d, None


# ---------- integrar en la app ----------
def js_str(s, q="'"):
    s = str(s).replace('\\', '\\\\').replace(q, '\\' + q).replace('\n', '\\n')
    return q + s + q


def js_val(v):
    if isinstance(v, bool):
        return 'true' if v else 'false'
    if isinstance(v, (int, float)):
        return json.dumps(v)
    if isinstance(v, str):
        return js_str(v)
    if isinstance(v, list):
        return '[' + ','.join(js_val(x) for x in v) + ']'
    if isinstance(v, dict):
        return '{' + ','.join(f'{js_str(k)}:{js_val(x)}' for k, x in v.items()) + '}'
    raise TypeError(type(v))


def story_js(st):
    """Una historia con el mismo estilo que data/historias.js."""
    head = ','.join(f'{k}:{js_val(st[k])}' for k in ('id', 'lvl', 'title', 'es', 'en', 'hue'))
    L = ['{' + head + ',', f' desc:{js_val(st["desc"])},', ' p:[']
    for pi, par in enumerate(st['p']):
        rows = [js_val(s) for s in par]
        L.append('  [' + ',\n   '.join(rows) + ']' + (',' if pi < len(st['p']) - 1 else ''))
    L.append(' ],')
    keys = [js_val(k) for k in st['keys']]
    L.append(' keys:[' + ',\n  '.join(keys) + '],')
    L.append(' ch:[\n  ' + ',\n  '.join(js_str(c, '"') for c in st['ch']) + '],')
    L.append(' tf:[' + ',\n  '.join(js_val(t) for t in st['tf']) + '],')
    items = [f'{js_str(k)}:{js_val(v)}' for k, v in st['dict'].items()]
    L.append(' dict:{\n  ' + ',\n  '.join(items) + '}}')
    return '\n'.join(L)


DICT_NOTE = ('   dict = (opcional) traducción de cada palabra en ESTE texto: palabra: [español, inglés, forma base, '
             'español de la base, inglés de la base, plural]. Tiene prioridad sobre data/diccionario.js.')


def integrate(pkg, appdir):
    st = pkg['historia']
    app = read_app(appdir)
    E, W, I = check(st, app)
    if not report(E, W, I):
        sys.exit('No se integra: corrige antes los errores.')
    p = os.path.join(appdir, 'data/historias.js')
    src = open(p, encoding='utf-8').read()
    if 'dict = (opcional)' not in src:
        src = src.replace(' */\nconst STORIES=[', '\n' + DICT_NOTE + ' */\nconst STORIES=[', 1)
    starts = [m.start() for m in re.finditer(r"^\{id:'", src, re.M)]
    end = src.rindex('\n];')
    block = story_js(st)
    mine = [s for s in starts if src.startswith("{id:" + js_str(st['id']) + ",", s)]
    if mine:
        s0 = mine[0]
        nxt = [s for s in starts if s > s0]
        s1 = nxt[0] if nxt else end
        tail = src[s0:s1]
        sep = tail[len(tail.rstrip(',\n ')):]   # conserva «,\n\n» o nada
        src = src[:s0] + block + sep + src[s1:]
        print(f'Sustituido «{st["id"]}» en data/historias.js')
    else:
        before = src[:end].rstrip()
        src = before + (',\n\n' if before.endswith('}') else '\n') + block + src[end:]
        print(f'Añadido «{st["id"]}» a data/historias.js')
    open(p, 'w', encoding='utf-8').write(src)
    # audio
    os.makedirs(os.path.join(appdir, 'audio'), exist_ok=True)
    packs = [x for x in app['AUDIO_PACKS'] if not x['n'].startswith(st['id'] + '-')]
    new = []
    for a in pkg['audio']:
        open(os.path.join(appdir, 'audio', a['n']), 'wb').write(base64.b64decode(a['b64']))
        new.append({'n': a['n'], 'k': a['k']})
    common = [x for x in packs if x['n'] == 'comun.mp3']
    packs = [x for x in packs if x['n'] != 'comun.mp3'] + new + common
    write_audio_js(appdir, packs)
    print('Actualizado data/audio.js y audio/' + ', audio/'.join(a['n'] for a in pkg['audio']))
    # vuelve a leer todo para asegurarse de que la app carga
    app2 = read_app(appdir)
    ok = any(s['id'] == st['id'] for s in app2['STORIES'])
    for pk in app2['AUDIO_PACKS']:
        f = os.path.join(appdir, 'audio', pk['n'])
        size = os.path.getsize(f) if os.path.exists(f) else -1
        if size < 0 or any(o + l > size for _, o, l in pk['k']):
            ok = False
            print(f'ERROR: el paquete {pk["n"]} no cuadra con su índice.')
    print('OK: la app carga el texto.' if ok else 'ERROR: algo no ha ido bien.')
    return ok


AUDKEY_JS = ('function audKey(t){return String(t).toLowerCase().replace(/’/g,"\'").replace(/[“”«»"!?¿¡.,;:()…]/g,\' \')'
             '.replace(/\\s+/g,\' \').trim()}')


def pack_hash(path):
    return hashlib.md5(open(path, 'rb').read()).hexdigest()[:8]


def write_audio_js(appdir, packs):
    """data/audio.js: dónde está cada audio dentro de los paquetes, con la huella (h) de cada paquete."""
    out = []
    for pk in packs:
        f = os.path.join(appdir, 'audio', pk['n'])
        e = {'n': pk['n']}
        if os.path.exists(f):
            e['h'] = pack_hash(f)
        e['k'] = pk['k']
        out.append(e)
    ap = os.path.join(appdir, 'data/audio.js')
    old = open(ap, encoding='utf-8').read() if os.path.exists(ap) else ''
    m = re.search(r'^function audKey\(t\).*$', old, re.M)
    head = ('/* Archivo generado por tools/leesweg.py: no editar a mano.\n'
            '   Cada paquete de audio/ junta los MP3 de una historia; aquí está dónde empieza y cuánto mide cada uno.\n'
            '   h = huella del paquete: si el audio cambia, cambia su dirección y la copia sin conexión se renueva. */\n'
            + (m.group(0) if m else AUDKEY_JS) + '\n')
    open(ap, 'w', encoding='utf-8').write(head + 'const AUDIO_PACKS=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')


def check_app(appdir):
    app = read_app(appdir)
    D = app['DICT']
    bad = 0
    for s in app['STORIES']:
        st = dict(s)
        gd = {k: [f[1], f[2]] + f[3:6] for k, f in D.items()}
        merged = dict(gd)
        merged.update(st.get('dict') or {})
        st['dict'] = merged
        E, W, I = check(st)
        W = [w for w in W if not w.startswith('dict «')]   # el diccionario general es compartido
        print(f'== {s["id"]} ({s["lvl"]}) ' + ('OK' if not E else f'{len(E)} errores'))
        for x in E:
            print('  ERROR:', x)
        for x in W:
            print('  AVISO:', x)
        bad += len(E)
    keys = {}
    for pk in app['AUDIO_PACKS']:
        for k, _, _ in pk['k']:
            keys[k] = 1
        f = os.path.join(appdir, 'audio', pk['n'])
        if not os.path.exists(f):
            print(f'ERROR: falta audio/{pk["n"]}'); bad += 1
        else:
            size = os.path.getsize(f)
            if any(o + l > size for _, o, l in pk['k']):
                print(f'ERROR: audio/{pk["n"]} no cuadra con su índice'); bad += 1
            if pk.get('h') and pk['h'] != pack_hash(f):
                print(f'ERROR: audio/{pk["n"]} ha cambiado y su huella no: ejecuta «sellar»'); bad += 1
            if not pk.get('h'):
                print(f'AVISO: audio/{pk["n"]} sin huella: ejecuta «sellar» (si no, la copia sin conexión no se renueva).')
    print(f'{len(app["STORIES"])} textos, {len(D)} palabras en el diccionario general, {len(keys)} audios.')
    return bad == 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    c = sub.add_parser('comprobar'); c.add_argument('historia'); c.add_argument('--app')
    c = sub.add_parser('crear'); c.add_argument('historia'); c.add_argument('--app'); c.add_argument('--voz', default=VOZ_DEF)
    c.add_argument('--salida')
    c = sub.add_parser('integrar'); c.add_argument('paquete'); c.add_argument('app')
    c = sub.add_parser('comprobar-app'); c.add_argument('app')
    c = sub.add_parser('sellar'); c.add_argument('app')
    a = ap.parse_args()
    if a.cmd == 'comprobar':
        st, _ = load_story(a.historia)
        sys.exit(0 if report(*check(st, read_app(a.app) if a.app else None)) else 1)
    if a.cmd == 'crear':
        st, _ = load_story(a.historia)
        if not report(*check(st, read_app(a.app) if a.app else None)):
            sys.exit('No se crea el archivo: corrige antes los errores.')
        work = os.path.dirname(os.path.abspath(a.historia))
        packs = record(st, work, a.voz, a.app)
        out = os.path.join(a.salida or work, st['id'] + '.leesweg.json')
        build_package(st, packs, out)
        print(f'Creado {out} ({os.path.getsize(out) / 1e6:.2f} MB)')
    if a.cmd == 'integrar':
        _, pkg = load_story(a.paquete)
        if not pkg:
            sys.exit('Eso no es un paquete .leesweg.json (falta el audio). Créalo antes con «crear».')
        sys.exit(0 if integrate(pkg, a.app) else 1)
    if a.cmd == 'comprobar-app':
        sys.exit(0 if check_app(a.app) else 1)
    if a.cmd == 'sellar':
        write_audio_js(a.app, read_app(a.app)['AUDIO_PACKS'])
        print('Actualizado data/audio.js')
        sys.exit(0 if check_app(a.app) else 1)


if __name__ == '__main__':
    main()
