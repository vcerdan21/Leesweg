/* ===== Índices ===== */
const DICT={};
DICT_SRC.trim().split('\n').forEach(l=>{const f=l.split('|');DICT[f[0]]={es:f[1],en:f[2],l:f[3]||'',les:f[4]||'',len:f[5]||''}});
const LVLS=['A1','A2','B1','B2'];
const HUES=['#2F64D6','#0E8466','#B9521A','#8A4FC7','#C2385A','#D9711A','#1F7A8C'];
const WRE=/[’']s(?=\s)|[A-Za-zÀ-ÖØ-öø-ÿ]+(?:[’'][A-Za-zÀ-ÖØ-öø-ÿ]+)*/g;
const keyOf=t=>String(t).toLowerCase().replace(/’/g,"'");
function prep(raw){const st=Object.assign({},raw);st.sents=[];
  st.paras=raw.p.map((par,pi)=>par.map((s,si)=>{const o={id:pi+'.'+si,nl:s[0],es:s[1]||'',en:s[2]||'',note:s[3]||''};st.sents.push(o);return o}));
  st.k=(raw.keys||[]).map(k=>({nl:k[0],form:k[1],es:k[2]||'',en:k[3]||''}));
  st.q=(raw.tf||[]).map((t,i)=>({id:'q'+i,nl:t[0],es:t[1]||'',en:t[2]||'',ok:!!t[3],ev:t[4]||'',note:t[5]||''}));
  st.keyForms=new Set(st.k.map(k=>keyOf(k.form)));
  st.words=st.sents.reduce((n,s)=>n+(s.nl.match(WRE)||[]).length,0);
  st.mins=Math.max(1,Math.round(st.words/80));
  st.gl=null;if(raw.dict){st.gl={};for(const [k,v] of Object.entries(raw.dict))st.gl[k]={es:v[0]||'',en:v[1]||'',l:v[2]||'',les:v[3]||'',len:v[4]||'',pl:v[5]||''}}
  return st}
const BASE=STORIES.map(prep);
let CUSTOM=[],ALL=BASE;
const lvlIx=s=>{const i=LVLS.indexOf(s.lvl);return i<0?9:i};
function refreshAll(){ALL=[...BASE,...CUSTOM].map((s,i)=>[s,i]).sort((a,b)=>lvlIx(a[0])-lvlIx(b[0])||a[1]-b[1]).map(x=>x[0])}
refreshAll();
const allStories=()=>ALL;
const getStory=id=>allStories().find(s=>s.id===id);
const gloss=(st,k)=>(st&&st.gl&&st.gl[k])||DICT[k]||null;
const getSent=(st,sid)=>st.sents.find(x=>x.id===sid)||st.q.find(x=>x.id===sid)||null;

/* ===== Estado ===== */
const KEY='leesweg-v1';
function fresh(){return {ts:0,lang:'es',words:{},stories:{},xpLog:{},streak:0,best:0,last:null,goal:20,cur:null,voice:'app',devVoice:'',tapSay:true,auto:true,size:'m',bi:false,tipSel:false,answered:0,correct:0,readWords:0}}
let S=null;try{S=JSON.parse(localStorage.getItem(KEY))}catch(e){}
S=Object.assign(fresh(),S||{});if(S.voice!=='device')S.voice='app';
function saveLocal(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function save(){S.ts=Date.now();saveLocal()}

const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>iso(new Date());
function addDays(s,n){const [y,m,d]=s.split('-').map(Number);return iso(new Date(y,m-1,d+n))}
function streakNow(){if(!S.last)return 0;return (S.last===today()||S.last===addDays(today(),-1))?S.streak:0}
const xpToday=()=>S.xpLog[today()]||0;
function gainXP(n){const t=today();S.xpLog[t]=(S.xpLog[t]||0)+n;if(S.last!==t){S.streak=(S.last===addDays(t,-1))?S.streak+1:1;S.last=t}S.best=Math.max(S.best,S.streak)}
const wordIds=()=>Object.keys(S.words);
const dueIds=()=>wordIds().filter(k=>S.words[k].due<=today()).sort((a,b)=>S.words[a].due.localeCompare(S.words[b].due)||S.words[a].box-S.words[b].box);
const INT=[0,1,2,4,8,16];

/* ===== Voz: audio grabado incluido en la app (paquetes por historia) y, si falta, la voz del móvil ===== */
const PACKS=typeof AUDIO_PACKS!=='undefined'?AUDIO_PACKS:[];
const AUD={};PACKS.forEach((p,pi)=>p.k.forEach(([k,o,l])=>(AUD[k]=AUD[k]||[]).push([pi,o,l])));
const akey=typeof audKey==='function'?audKey:(t=>String(t).toLowerCase());
const URLS=new Map(),LOADED={},LOADING={};
const player=typeof Audio!=='undefined'?new Audio():null;let playTok=0;
const canSpeak=typeof window!=='undefined'&&'speechSynthesis' in window;
let VOICES=[];
function loadVoices(){if(!canSpeak)return;try{VOICES=speechSynthesis.getVoices().filter(v=>/^nl/i.test(v.lang||'')).sort((a,b)=>(/nl[-_]NL/i.test(b.lang)-/nl[-_]NL/i.test(a.lang))||(/google|enhanced|premium|natural|neural/i.test(b.name)-/google|enhanced|premium|natural|neural/i.test(a.name)))}catch(e){VOICES=[]}
  if(typeof view!=='undefined'&&view==='home'&&tab==='progress')render()}
function devVoice(){if(S.devVoice){const v=VOICES.find(x=>x.voiceURI===S.devVoice);if(v)return v}return VOICES[0]||null}
function loadPack(pi){if(LOADED[pi])return Promise.resolve();if(LOADING[pi])return LOADING[pi];
  return LOADING[pi]=(PACKS[pi].buf?Promise.resolve(PACKS[pi].buf):fetch('audio/'+PACKS[pi].n+(PACKS[pi].h?'?v='+PACKS[pi].h:'')).then(r=>{if(!r.ok)throw new Error('audio');return r.arrayBuffer()})).then(buf=>{
    PACKS[pi].k.forEach(([k,o,l])=>{if(!URLS.has(k))URLS.set(k,URL.createObjectURL(new Blob([new Uint8Array(buf,o,l)],{type:'audio/mpeg'})))});LOADED[pi]=true})
    .catch(e=>{delete LOADING[pi];throw e})}
const packsOf=id=>PACKS.map((p,i)=>p.n&&p.n.startsWith(id+'-')?i:-1).filter(i=>i>=0);

/* ===== Textos añadidos desde un archivo .leesweg.json (se guardan en este dispositivo) ===== */
function idb(){return new Promise((res,rej)=>{try{const q=indexedDB.open('leesweg',1);q.onupgradeneeded=()=>q.result.createObjectStore('textos',{keyPath:'id'});q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)}catch(e){rej(e)}})}
function idbDo(mode,fn){return idb().then(db=>new Promise((res,rej)=>{const tx=db.transaction('textos',mode);const r=fn(tx.objectStore('textos'));
  tx.oncomplete=()=>{res(r&&r.result);db.close()};tx.onerror=tx.onabort=()=>{rej(tx.error);db.close()}}))}
function mountText(rec){const raw=rec.historia;if(BASE.some(b=>b.id===raw.id))return false;unmountText(raw.id);
  const st=prep(raw);st.imp=true;CUSTOM.push(st);
  (rec.audio||[]).forEach(a=>{const pi=PACKS.length;PACKS.push({n:a.n,k:a.k,buf:a.buf});a.k.forEach(([k,o,l])=>(AUD[k]=AUD[k]||[]).push([pi,o,l]))});
  refreshAll();return true}
function unmountText(id){const i=CUSTOM.findIndex(s=>s.id===id);if(i<0)return;CUSTOM.splice(i,1);
  PACKS.forEach((p,pi)=>{if(p.buf&&p.n.startsWith(id+'-')){p.k.forEach(([k])=>{if(AUD[k]){AUD[k]=AUD[k].filter(x=>x[0]!==pi);if(!AUD[k].length)delete AUD[k]}});PACKS[pi]={n:'',k:[]}}});
  URLS.forEach(u=>{try{URL.revokeObjectURL(u)}catch(e){}});URLS.clear();Object.keys(LOADED).forEach(k=>delete LOADED[k]);Object.keys(LOADING).forEach(k=>delete LOADING[k]);
  refreshAll()}
function loadAdded(){if(typeof indexedDB==='undefined')return;
  idbDo('readonly',s=>s.getAll()).then(list=>{let n=0;(list||[]).forEach(r=>{if(BASE.some(b=>b.id===r.id))idbDo('readwrite',s=>s.delete(r.id)).catch(()=>{});else if(mountText(r))n++});
    if(n&&view==='home')render()}).catch(()=>{})}
function b64buf(t){const bin=atob(t);const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u.buffer}
function importText(d){const h=d&&d.historia;
  if(!(d&&d.app==='leesweg'&&d.tipo==='texto'&&h&&typeof h.id==='string'&&typeof h.title==='string'&&Array.isArray(h.p)&&h.p.length&&Array.isArray(d.audio))){toast('Ese archivo no es un texto de Leesweg.');return}
  if(BASE.some(b=>b.id===h.id)){toast(`«${h.title}» ya viene incluido en la app.`);return}
  let rec;try{rec={id:h.id,historia:h,added:today(),audio:d.audio.map(a=>({n:a.n,k:a.k,buf:b64buf(a.b64)}))};prep(h)}catch(e){toast('El archivo está dañado: no se ha podido leer.');return}
  const had=CUSTOM.some(s=>s.id===h.id);mountText(rec);
  const done=msg=>{modal=null;view='home';tab='read';lvlFilter='all';R=null;render();window.scrollTo(0,0);toast(msg)};
  idbDo('readwrite',s=>s.put(rec)).then(()=>done(had?`«${h.title}» actualizado.`:`«${h.title}» añadido a tus textos.`))
    .catch(()=>done(`«${h.title}» añadido, pero este navegador no deja guardarlo: desaparecerá al cerrar la app.`))}
function readTextFile(input){const f=input.files&&input.files[0];if(!f)return;const r=new FileReader();
  r.onload=()=>{let d=null;try{d=JSON.parse(r.result)}catch(e){}importText(d)};r.onerror=()=>toast('No se ha podido abrir el archivo.');r.readAsText(f);input.value=''}
function prefetchStory(id){if(S.voice==='device')return;packsOf(id).forEach(pi=>loadPack(pi).catch(()=>{}))}
function prefetchWords(ids){const st=new Set();ids.forEach(id=>{const w=S.words[id];const s=w&&w.ctx&&(w.ctx.sid||(allStories().find(b=>b.title===w.ctx.src)||{}).id);if(s)st.add(s)});st.forEach(prefetchStory)}
function packFor(t){const e=AUD[akey(t)];if(!e)return -1;const cur=R&&R.st?packsOf(R.st.id):[];const hit=e.find(x=>LOADED[x[0]])||e.find(x=>cur.includes(x[0]))||e[0];return hit[0]}
const has=t=>!!AUD[akey(t)];
const splitSents=t=>String(t).split(/(?<=[.!?…»”])\s+/).map(x=>x.trim()).filter(Boolean);
function planAudio(list){if(list.every(has))return list;const flat=list.flatMap(splitSents);if(flat.every(has))return flat;
  if(list.length===1){const words=flat.join(' ').match(WRE)||[];if(words.length&&words.length<=6&&words.every(has))return words}return null}
function speak(t,slow){t=String(t).trim();if(!t)return;speakList([t],slow)}
function speakList(list,slow){list=list.map(x=>String(x).trim()).filter(Boolean);if(!list.length)return;
  if(S.voice!=='device'&&player){const plan=planAudio(list);
    if(plan){const urls=plan.map(t=>URLS.get(akey(t)));if(urls.every(Boolean))return playFiles(urls,slow);
      const tok=++playTok;try{if(canSpeak)speechSynthesis.cancel()}catch(e){}
      Promise.all([...new Set(plan.map(packFor))].map(loadPack)).then(()=>{if(tok!==playTok)return;const u=plan.map(t=>URLS.get(akey(t)));if(u.every(Boolean))playFiles(u,slow)}).catch(()=>{if(tok===playTok)deviceSpeak(list,slow)});return}}
  deviceSpeak(list,slow)}
function playFiles(urls,slow){const tok=++playTok;let i=0;try{if(canSpeak)speechSynthesis.cancel()}catch(e){}
  const rate=slow?0.7:1;
  const next=()=>{if(tok!==playTok||i>=urls.length)return;player.src=urls[i++];
    try{player.preservesPitch=true;player.webkitPreservesPitch=true}catch(e){}
    player.defaultPlaybackRate=rate;player.playbackRate=rate;
    player.onended=()=>setTimeout(next,urls.length>1?180:0);player.onerror=()=>{if(tok===playTok)next()};
    const p=player.play();if(p&&p.catch)p.catch(()=>{})};
  next()}
function deviceSpeak(list,slow){if(!canSpeak)return;++playTok;try{player&&player.pause()}catch(e){}
  const go=()=>{try{speechSynthesis.resume()}catch(e){}const v=devVoice();
    list.flatMap(splitSents).forEach(t=>{const u=new SpeechSynthesisUtterance(t.replace(/[“”«»"]/g,''));u.lang=v?v.lang:'nl-NL';if(v)u.voice=v;u.rate=slow?0.65:0.95;speechSynthesis.speak(u)})};
  try{if(speechSynthesis.speaking||speechSynthesis.pending){speechSynthesis.cancel();setTimeout(go,80)}else go()}catch(e){}}
const hasAudio=()=>(S.voice!=='device'&&!!player&&PACKS.length>0)||canSpeak;
function stopSpeech(){++playTok;try{player&&player.pause()}catch(e){}try{if(canSpeak)speechSynthesis.cancel()}catch(e){}}

/* ===== Utilidades ===== */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const escRe=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
function fmtNl(t){const m=String(t).match(/^(de|het) (.+)$/i);return m?`<span class="art art-${m[1].toLowerCase()}">${esc(m[1])}</span> ${esc(m[2])}`:esc(t)}
const isNoun=t=>/^(de|het) /i.test(t);
const nrm=s=>String(s).toLowerCase().replace(/[’'`]/g,"'").replace(/[¿¡!?.,;:«»"“”()]/g,' ').replace(/\s+/g,' ').trim();
const strip=x=>x.normalize('NFD').replace(/[̀-ͯ]/g,'');
function lev(a,b){const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=1;j<=b.length;j++)d[0][j]=j;
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length]}
const plural=(n,a,b)=>n===1?a:b;
const L=()=>S.lang;
const meanOf=(o)=>o[L()]||o.es||o.en||'';
function blankRe(form){return new RegExp('(^|[^A-Za-zÀ-ÖØ-öø-ÿ’\'])('+escRe(form)+')(?=$|[^A-Za-zÀ-ÖØ-öø-ÿ’\'])','i')}
function markForm(nl,form,cls,fill){const m=form?String(nl).match(blankRe(form)):null;if(!m)return esc(nl);const i=m.index+m[1].length;
  const mid=cls==='blank'?`<span class="blank ${fill&&fill.cls||''}">${fill&&fill.t?esc(fill.t):'&nbsp;'.repeat(7)}</span>`:`<mark>${esc(m[2])}</mark>`;
  return esc(nl.slice(0,i))+mid+esc(nl.slice(i+m[2].length))}
let toastT=null;
function toast(msg){document.querySelectorAll('.toast').forEach(x=>x.remove());const d=document.createElement('div');d.className='toast';d.setAttribute('role','status');d.textContent=msg;document.body.appendChild(d);clearTimeout(toastT);toastT=setTimeout(()=>d.remove(),2200)}

/* Palabras tocables: busca primero expresiones de 3 y 2 palabras */
function tapHTML(text,st,sid){text=String(text);let ti=0;
  const parts=[];let last=0;text.replace(WRE,(m,off)=>{if(off>last)parts.push({w:0,t:text.slice(last,off)});parts.push({w:1,t:m});last=off+m.length;return m});
  if(last<text.length)parts.push({w:0,t:text.slice(last)});
  let out='';
  for(let i=0;i<parts.length;i++){const p=parts[i];if(!p.w){out+=esc(p.t);continue}
    let took=false;
    for(let n=3;n>=2&&!took;n--){const idx=[];let ok=true;
      for(let k=0;k<n;k++){const j=i+2*k;if(!parts[j]||!parts[j].w||(k>0&&parts[j-1].t!==' ')){ok=false;break}idx.push(j)}
      if(!ok)continue;const key=idx.map(j=>keyOf(parts[j].t)).join(' ');
      if(gloss(st,key)){out+=tw(parts.slice(i,idx[n-1]+1).map(x=>x.t).join(''),key,st,sid,ti,n);ti+=n;i=idx[n-1];took=true}}
    if(!took){out+=tw(p.t,keyOf(p.t),st,sid,ti,1);ti++}}
  return out}
function idFor(st,k){const g=gloss(st,k);return (g&&g.l?g.l:k).toLowerCase()}
const tw=(surf,k,st,sid,ti,tn)=>{const id=idFor(st,k);return `<span data-ti="${ti}" data-tn="${tn}" class="tw${st.keyForms&&st.keyForms.has(k)?' key':''}${S.words[id]?' saved':''}" role="button" tabindex="0" data-act="w" data-k="${esc(k)}" data-s="${sid}" data-id="${esc(id)}">${esc(surf)}</span>`};

const I={
 flame:'<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c1 3.5-1.5 5-1.5 7.5 0 1.3.9 2.3 2 2.3 1.6 0 2.3-1.4 2-3.3 2.3 1.6 4 4.3 4 7.2A7 7 0 0 1 5 15.5C5 10.5 9.5 8 12 2z"/></svg>',
 bolt:'<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
 check:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
 x:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
 back:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
 sound:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
 turtle:'<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M2.5 15.5c0-4.4 3.5-7.5 8-7.5s8 3.1 8 7.5z"/><circle cx="20.3" cy="13.2" r="2.3"/><rect x="4.5" y="15" width="3.2" height="4" rx="1.4"/><rect x="13.3" y="15" width="3.2" height="4" rx="1.4"/></svg>',
 book:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 6c-2-1.5-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5c-3-.5-6 0-8 1.5zM12 6v14.5"/></svg>',
 cards:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="6" width="13" height="15" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v13"/></svg>',
 chart:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/></svg>',
 refresh:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
 play:'<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12-7.5z"/></svg>',
 plus:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
 down:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
 lang:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h9M8.5 3v2M6 5c.5 3 3 6 6 7.5M11 5c-.7 3.4-3 6.5-6.5 8M13 21l4-9 4 9M14.5 18h5"/></svg>',
 paste:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/></svg>',
 spark:'<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 5.6L19.5 9l-5.7 1.6L12 16l-1.8-5.4L4.5 9l5.7-1.4zM19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z"/></svg>',
 hand:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5c0 3.6-2.4 6.5-6 6.5-2.5 0-4-1.2-5.3-3.2L4.4 14a1.5 1.5 0 0 1 2.5-1.7L9 15"/><path d="M3 4h3M3 4l1.5-1.5M3 4l1.5 1.5"/></svg>',
 trash:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>'
};
const audioBtns=(t,size)=>`<button class="spk ${size||''}" data-act="say" data-v="${esc(t)}" aria-label="Escuchar">${I.sound}</button><button class="spk soft ${size||''}" data-act="sayslow" data-v="${esc(t)}" aria-label="Escuchar despacio" title="Más lento">${I.turtle}</button>`;
const strengthName=b=>b>=4?'Sólida':b>=3?'En marcha':b>=1?'Frágil':'Nueva';
const meter=b=>`<span class="meter ${b<=2?'low':''}" title="${strengthName(b)}" aria-label="Dominio: ${strengthName(b)}">${[1,2,3,4,5].map(k=>`<i class="${k<=b?'f':''}"></i>`).join('')}</span>`;
const langSeg=()=>`<div class="seg" role="group" aria-label="Traducir a">${[['es','ES'],['en','EN']].map(([v,n])=>`<button class="${S.lang===v?'on':''}" data-act="lang" data-v="${v}" aria-pressed="${S.lang===v}">${n}</button>`).join('')}</div>`;

/* ===== Guardar palabras ===== */
function findCtx(st,form){const re=blankRe(form);return st.sents.find(s=>re.test(s.nl))||st.sents[0]}
function addWord(o){if(S.words[o.id])return false;
  S.words[o.id]={nl:o.nl,es:o.es,en:o.en,form:o.form,ctx:o.ctx,box:0,due:today(),r:0,w:0,added:today()};return true}
function entryFromTap(st,k,surf,sent){const g=gloss(st,k);const proper=g&&!g.l&&(/^[A-ZÁÉÍÓÚÑ]/.test(g.es)||['nederlands','koningsdag'].includes(k));
  const nl=g&&g.l?g.l:proper?surf:surf.toLowerCase();
  const es=g?(g.l?(g.les||g.es):g.es):'',en=g?(g.l?(g.len||g.en):g.en):'';
  return {id:idFor(st,k),nl,es,en,form:surf,ctx:{nl:sent.nl,es:sent.es||'',en:sent.en||'',src:st.title,sid:st.id}}}
function entryFromKey(st,k){const s=findCtx(st,k.form);return {id:k.nl.toLowerCase(),nl:k.nl,es:k.es,en:k.en,form:k.form,ctx:{nl:s.nl,es:s.es,en:s.en,src:st.title,sid:st.id}}}
function markSaved(id){document.querySelectorAll('.tw').forEach(b=>{if(b.dataset.id===id)b.classList.add('saved')})}

/* ===== Vistas ===== */
const app=document.getElementById('app'),sheetEl=document.getElementById('sheet');
let view='home',tab='read',lvlFilter='all',wFilter='all',query='',openWord=null,R=null,Q=null,RES=null,modal=null;

/* ===== Sin conexión: copia de la app y del audio en el móvil (sw.js) ===== */
const SW_OK='serviceWorker' in navigator&&window.isSecureContext&&!!window.caches;let SW_FAIL=false;
function offlineInfo(){const el=document.getElementById('offst');if(!el)return;
  if(!SW_OK||SW_FAIL){el.textContent='No disponible aquí: funciona al abrir la app desde su web (GitHub Pages).';return}
  if(!navigator.serviceWorker.controller){el.textContent='Preparando la copia… vuelve a abrir la app en un momento.';return}
  caches.open('leesweg-v1').then(c=>c.keys()).then(ks=>{const have=new Set(ks.map(r=>new URL(r.url).pathname.split('/').pop()));
    const need=PACKS.filter(p=>p.n&&!p.buf);const ok=need.filter(p=>have.has(p.n)).length;
    el.textContent=ok>=need.length?'Lista: la app y el audio de todos los textos están guardados en este móvil.':`Guardando el audio… (${ok} de ${need.length} archivos). Deja la app abierta con conexión.`;
    if(ok<need.length)setTimeout(offlineInfo,3000)}).catch(()=>{el.textContent='No se ha podido comprobar.'})}
function startOffline(){if(!SW_OK)return;const fail=()=>{SW_FAIL=true;offlineInfo()};try{navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).then(reg=>{if(reg.active)reg.active.postMessage('sync')}).catch(fail)}catch(e){fail()}}
function render(){if(view!=='reader')closeSheet(true);document.body.classList.toggle('on-band',view==='home');
  if(view==='reader')renderReader();else if(view==='review')renderReview();else if(view==='results')renderResults();else renderHome();
  if(modal)app.insertAdjacentHTML('beforeend',modal())}

function renderHome(){const ds=streakNow(),xp=xpToday(),safe=S.last===today(),due=dueIds().length;
  const body=tab==='read'?libraryView():tab==='words'?wordsView():progressView(ds);
  app.innerHTML=`<header class="top"><div class="wrap top-in">
    <div class="brand"><span class="logo" aria-hidden="true">L</span><div><b>Leesweg</b><small>Neerlandés leyendo</small></div></div>
    <div class="stats"><span class="pill streak ${safe?'on':''}" title="Racha de días">${I.flame}<b>${ds}</b></span><span class="pill xp" title="XP de hoy">${I.bolt}<b>${xp}</b></span></div></div></header>
  <main class="wrap main">${body}</main>
  <nav class="tabs"><div class="wrap tabs-in">${[['read','Leer',I.book,0],['words','Palabras',I.cards,due],['progress','Progreso',I.chart,0]].map(([k,n,ic,d])=>`<button class="tab ${tab===k?'on':''}" data-act="tab" data-v="${k}">${ic}${n}${d?`<span class="dot" aria-label="${d} para repasar">${d}</span>`:''}</button>`).join('')}</div></nav>`;
  if(tab==='words')fillWords();if(tab==='progress')offlineInfo()}

function storyStatus(st){const s=S.stories[st.id];if(s&&s.done)return {c:'done',t:`${I.check} Leído${s.total?` · ${s.score}/${s.total}`:''}`};if(s&&s.opened)return {c:'reading',t:'Leyendo'};return {c:'new',t:'Nuevo'}}
function tileArt(st){const c=`var(--${LVLS.includes(st.lvl)?st.lvl:'A2'})`;const ch=esc((st.title.match(/[A-Za-zÀ-ÿ]/)||['L'])[0].toUpperCase());
  return `<svg class="tile-art" viewBox="0 0 72 72" aria-hidden="true"><rect x="1" y="1" width="70" height="70" rx="9" fill="var(--surface)" stroke="${c}" stroke-width="2"/>
    <rect x="6" y="6" width="60" height="60" rx="5" fill="none" stroke="${c}" stroke-width="1.2" opacity=".55"/>
    <g fill="${c}" opacity=".9"><path d="M6 6h11a11 11 0 0 1-11 11z"/><path d="M66 6v11A11 11 0 0 1 55 6z"/><path d="M6 66V55a11 11 0 0 1 11 11z"/><path d="M66 66H55a11 11 0 0 1 11-11z"/></g>
    <circle cx="36" cy="36" r="17" fill="${c}"/><circle cx="36" cy="36" r="17" fill="none" stroke="var(--surface)" stroke-width="1.5" stroke-dasharray="2 3" transform="scale(.82)" transform-origin="36 36"/>
    <text x="36" y="43" text-anchor="middle" font-family="Literata, Georgia, serif" font-size="21" font-weight="600" fill="var(--surface)">${ch}</text></svg>`}
function cardHTML(st){const ss=storyStatus(st);
  return `<button class="card" data-act="open" data-id="${esc(st.id)}">${tileArt(st)}
    <div class="card-top"><span class="lvl lvl-${esc(st.lvl)}">${esc(st.lvl)}</span><span class="status ${ss.c}">${ss.t}</span></div>
    <h3 lang="nl">${esc(st.title)}</h3>${st[L()]?`<span class="sub">${esc(st[L()])}</span>`:''}
    ${st.desc?`<p class="desc">${esc(st.desc)}</p>`:''}
    <div class="meta"><span>${st.words} palabras</span><span>≈ ${st.mins} min</span>${st.k.length?`<span>${st.k.length} palabras clave</span>`:''}${st.imp?'<span>Añadido por ti</span>':''}</div></button>`}
function libraryView(){const xp=xpToday(),pct=Math.min(100,Math.round(xp/S.goal*100)),due=dueIds().length,ds=streakNow(),safe=S.last===today();
  const cur=S.cur&&getStory(S.cur)&&!(S.stories[S.cur]||{}).done?getStory(S.cur):null;
  const msg=xp>=S.goal?'Objetivo de hoy cumplido. Lo que leas ahora es extra.':safe?`Racha a salvo. Te faltan ${S.goal-xp} XP para tu objetivo.`:ds>0?`Lee un texto o repasa para mantener tu racha de ${ds} ${plural(ds,'día','días')}.`:'Lee tu primer texto para empezar la racha.';
  const quick=[cur?`<button class="quick-btn" data-act="open" data-id="${esc(cur.id)}"><span class="qi">${I.play}</span><div><b>Seguir leyendo</b><small lang="nl">${esc(cur.title)}</small></div></button>`:'',
    due?`<button class="quick-btn alt" data-act="review"><span class="qi">${I.refresh}</span><div><b>Repasar ${due} ${plural(due,'palabra','palabras')}</b><small>Las que estás a punto de olvidar</small></div></button>`:''].join('');
  const list=allStories().filter(s=>lvlFilter==='all'||s.lvl===lvlFilter);
  const lvls=LVLS.filter(l=>allStories().some(s=>s.lvl===l));
  return `<section class="today"><div class="today-head"><h2>Hoy</h2><span class="mono muted">${xp} / ${S.goal} XP</span></div>
    <div class="bar ${xp>=S.goal?'done':''}"><i style="width:${pct}%"></i></div><p>${msg}</p>${quick?`<div class="quick">${quick}</div>`:''}</section>
  <section class="sec-head"><h2>Textos</h2><span class="note">Toca cualquier palabra mientras lees</span></section>
  <div class="chips">${[['all','Todos'],...lvls.map(l=>[l,l])].map(([k,n])=>`<button class="chip ${lvlFilter===k?'on':''}" data-act="lvl" data-v="${k}">${n}</button>`).join('')}</div>
  <div class="cards">${list.map(cardHTML).join('')||'<div class="empty">No hay textos con este filtro.</div>'}</div>
  <label class="addtext"><input type="file" data-addtext accept=".json,application/json" hidden><span class="add-ic">${I.plus}</span><div><b>Añadir un texto</b><small>Abre un archivo .leesweg.json</small></div></label>`}

function wordsView(){const n=wordIds().length,due=dueIds().length;
  if(!n)return `<div class="empty"><b style="color:var(--ink);font-family:var(--f-display);font-size:1.15rem">Aún no has guardado palabras</b>Mientras lees, toca una palabra y pulsa «Guardar palabra». También puedes guardar las palabras clave de cada texto.<button class="btn primary" data-act="tab" data-v="read">Ir a leer</button></div>`;
  return `<section class="wsum"><div><b>${n} ${plural(n,'palabra','palabras')}</b><small>${due?`${due} para repasar hoy`:'Nada pendiente por hoy'}</small></div>
    ${due?`<button class="btn primary" data-act="review">${I.refresh}Repasar</button>`:n>=2?`<button class="btn ghost" data-act="practice">Practicar</button>`:''}</section>
  <input id="q" class="search" type="search" placeholder="Buscar en neerlandés, español o inglés" value="${esc(query)}" autocomplete="off">
  <div class="chips">${[['all','Todas'],['due','Para repasar'],['weak','Frágiles'],['strong','Sólidas']].map(([k,n])=>`<button class="chip ${wFilter===k?'on':''}" data-act="wfilter" data-v="${k}">${n}</button>`).join('')}</div>
  <div class="legend"><span><span class="art art-de">de</span> palabra «de»</span><span><span class="art art-het">het</span> palabra «het»</span><span>${langSeg()}</span></div>
  <ul class="wlist" id="wlist"></ul>`}
function fillWords(){const ul=document.getElementById('wlist');if(!ul)return;const q=strip(nrm(query));
  const ks=wordIds().filter(k=>{const w=S.words[k];
    if(wFilter==='weak'&&w.box>2)return false;if(wFilter==='strong'&&w.box<4)return false;if(wFilter==='due'&&w.due>today())return false;
    return !q||[w.nl,w.es,w.en].some(x=>strip(nrm(x||'')).includes(q))}).sort((a,b)=>S.words[a].box-S.words[b].box||a.localeCompare(b));
  ul.innerHTML=ks.length?ks.map(k=>{const w=S.words[k],open=openWord===k;return `<li class="wli"><div class="wrow">
    <button class="spk sm" data-act="say" data-v="${esc(w.nl)}" aria-label="Escuchar">${I.sound}</button>
    <button class="w" data-act="wopen" data-v="${esc(k)}" aria-expanded="${open}" style="border:0;background:none;text-align:left;padding:0;flex:1;min-width:0;display:flex;flex-direction:column"><b lang="nl">${fmtNl(w.nl)}</b><span>${esc(meanOf(w))}</span></button>${meter(w.box)}</div>
    ${open?`<div class="wdet">${w.ctx?`<p class="q" lang="nl">${markForm(w.ctx.nl,w.form)}</p><p class="muted">${esc(meanOf(w.ctx))}</p><p class="note">De «${esc(w.ctx.src||'')}»</p>`:''}
      <p class="note">Repaso: ${w.due<=today()?'hoy':esc(w.due.split('-').reverse().join('/'))} · ${w.r} aciertos, ${w.w} fallos</p>
      <div><button class="btn ghost sm" data-act="wdel" data-v="${esc(k)}">${I.trash}Quitar de mi lista</button></div></div>`:''}</li>`}).join(''):`<li class="wli"><div class="wrow muted">Ninguna palabra coincide.</div></li>`}

function progressView(ds){const total=Object.values(S.xpLog).reduce((a,b)=>a+b,0),ids=wordIds();
  const days=[...Array(7)].map((_,i)=>addDays(today(),i-6)),vals=days.map(d=>S.xpLog[d]||0),max=Math.max(S.goal,...vals);
  const acc=S.answered?Math.round(S.correct/S.answered*100):null;const b=[0,0,0];ids.forEach(k=>{const x=S.words[k].box;b[x>=4?2:x>=3?1:0]++});
  const wd=['D','L','M','X','J','V','S'];const read=allStories().filter(s=>(S.stories[s.id]||{}).done).length;
  const seg=(act,cur,opts)=>`<div class="seg">${opts.map(([v,n])=>`<button class="${String(cur)===String(v)?'on':''}" data-act="${act}" data-v="${v}">${n}</button>`).join('')}</div>`;
    return `<div class="tiles"><div class="tile"><span>Racha actual</span><b>${ds} ${plural(ds,'día','días')}</b></div><div class="tile"><span>Mejor racha</span><b>${S.best}</b></div>
    <div class="tile"><span>Textos leídos</span><b>${read} / ${allStories().length}</b></div><div class="tile"><span>Palabras leídas</span><b>${S.readWords}</b></div>
    <div class="tile"><span>Palabras guardadas</span><b>${ids.length}</b></div><div class="tile"><span>Aciertos</span><b>${acc===null?'–':acc+'%'}</b></div></div>
  <section class="panel"><h3>Últimos 7 días · ${total} XP en total</h3>
    <div class="week">${days.map((d,i)=>`<div class="col"><em>${vals[i]||''}</em><div class="b ${vals[i]>=S.goal?'met':''}" style="height:${Math.round(vals[i]/max*80)}%"></div><small>${d===today()?'Hoy':wd[new Date(d+'T12:00').getDay()]}</small></div>`).join('')}</div>
    <p class="note">Las barras llenas marcan los días en que cumpliste tu objetivo de ${S.goal} XP.</p></section>
  <section class="panel"><h3>Tu vocabulario</h3>
    <div class="strength-bar">${ids.length?[[b[0],'var(--streak)'],[b[1],'var(--accent)'],[b[2],'var(--good)']].map(([n,c])=>`<i style="width:${n/ids.length*100}%;background:${c}"></i>`).join(''):''}</div>
    <div class="legend"><span>Frágiles: ${b[0]}</span><span>En marcha: ${b[1]}</span><span>Sólidas: ${b[2]}</span></div></section>
  <section class="panel"><h3>Ajustes</h3>
    <div class="setrow"><div><b>Traducir a</b><small>Idioma de las traducciones y del repaso</small></div>${langSeg()}</div>
    <div class="setrow"><div><b>Objetivo diario</b><small>XP que quieres ganar cada día</small></div>${seg('goal',S.goal,[[10,'10'],[20,'20'],[30,'30'],[50,'50']])}</div>
    <div class="setrow"><div><b>Tamaño del texto</b><small>Para leer las historias</small></div>${seg('size',S.size,[['m','Normal'],['l','Grande']])}</div>
    <div class="setrow"><div><b>Pronunciar al tocar</b><small>Lee en voz alta la palabra que tocas</small></div>${seg('tapsay',S.tapSay?1:0,[[1,'Sí'],[0,'No']])}</div>
    <div class="setrow"><div><b>Voz</b><small>${S.voice==='device'?'La voz neerlandesa instalada en tu móvil':'Audio grabado que viene con la app: suena igual en todos los dispositivos'}</small></div>${seg('voice',S.voice,[['app','De la app'],['device','Del móvil']])}</div>
    ${S.voice==='device'?(VOICES.length?`<div class="setrow"><div><b>Voz del móvil</b><small>Voces en neerlandés que tiene tu dispositivo</small></div><select class="vsel" id="devvoice">${VOICES.map(v=>`<option value="${esc(v.voiceURI)}" ${devVoice()===v?'selected':''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('')}</select></div>`
      :`<p class="err">Tu dispositivo no tiene ninguna voz en neerlandés. En Android: Ajustes › Idioma › Salida de texto a voz › Motor de Google › Instalar datos de voz › Neerlandés. En iPhone: Ajustes › Accesibilidad › Contenido leído › Voces › Neerlandés. Mientras tanto, usa la voz «De la app».</p>`):''}
    <div class="setrow"><div><b>Probar la voz</b><small lang="nl">Goedemorgen! Hoe gaat het?</small></div><button class="btn ghost sm" data-act="say" data-v="Goedemorgen! Hoe gaat het?">${I.sound}Escuchar</button></div>
    <div class="setrow"><div><b>Sin conexión</b><small id="offst">Comprobando…</small></div></div>
    <div class="setrow"><div><b>Textos añadidos</b><small>${CUSTOM.length?`${CUSTOM.length} ${plural(CUSTOM.length,'texto guardado','textos guardados')} en este dispositivo`:'Los que abres desde un archivo .leesweg.json'}</small></div><label class="btn ghost sm" style="cursor:pointer">Añadir<input type="file" data-addtext accept=".json,application/json" hidden></label></div>
    ${CUSTOM.map(s=>`<div class="setrow added"><div><b lang="nl">${esc(s.title)}</b><small>${esc(s.lvl)} · ${s.words} palabras</small></div><button class="btn ghost sm" data-act="askdeltext" data-id="${esc(s.id)}">${I.trash}Quitar</button></div>`).join('')}
    <div class="setrow"><div><b>Copia de seguridad</b><small>Guarda tu progreso en un archivo para pasarlo a otro dispositivo</small></div><div style="display:flex;gap:8px"><button class="btn ghost sm" data-act="export">Descargar</button><label class="btn ghost sm" style="cursor:pointer">Cargar<input type="file" id="imp" accept="application/json,.json" hidden></label></div></div>
    <div class="setrow"><div><b>Empezar de cero</b><small>Borra racha, XP, lecturas y palabras guardadas</small></div><button class="btn ghost sm" data-act="askreset">Borrar progreso</button></div></section>`}

/* ===== Lector ===== */
function openStory(id){const st=getStory(id);if(!st)return;const rec=S.stories[id]||(S.stories[id]={});
  if(!rec.opened)rec.opened=today();S.cur=id;save();
  R={st,sel:null,showSent:false,open:new Set(),ans:{},keysOpen:!rec.done,saved:[]};prefetchStory(id);view='reader';window.scrollTo(0,0);render()}
function renderReader(){const st=R.st,lang=L();document.documentElement.style.setProperty('--read-size',S.size==='l'?'23px':'20px');
  const saved=k=>!!S.words[k.nl.toLowerCase()];const nk=st.k.filter(k=>!saved(k)).length;
  app.innerHTML=`<header class="r-top"><div class="wrap r-top-in">
    <button class="icon-btn" data-act="home" aria-label="Volver a la biblioteca">${I.back}</button>
    <div class="r-title"><b lang="nl">${esc(st.title)}</b><small>${esc(st.lvl)} · ${st.words} palabras</small></div>
    ${langSeg()}</div><div class="r-prog"><i id="rprog"></i></div></header>
  <main class="wrap reader" id="reader">
    <div class="r-intro"><div><span class="lvl lvl-${esc(st.lvl)}">${esc(st.lvl)}</span></div><h1 lang="nl" id="c-t">${tapHTML(st.title,st,'t')}</h1>${st[lang]?`<p class="sub">${esc(st[lang])}</p>`:''}</div>
    ${st.k.length?`<section class="box"><button class="keys-head" data-act="keys" aria-expanded="${R.keysOpen}"><div><b>Palabras clave · ${st.k.length}</b><div class="note">Salen en este texto: míralas antes de leer${nk<st.k.length?` · ${st.k.length-nk} ya en tu repaso`:''}</div></div>${I.down}</button>
      ${R.keysOpen?`<p class="keys-help">Toca una para oírla. Con <b>＋</b> la guardas en la pestaña <b>Palabras</b>: la app te la irá preguntando, cada vez con más días de separación, hasta que te la sepas. En el texto aparecen con <span class="key-sample">subrayado de puntos</span>.</p><ul class="klist">${st.k.map((k,i)=>`<li class="kchip ${saved(k)?'on':''}"><button class="kw" data-act="say" data-v="${esc(k.nl)}"><b lang="nl">${fmtNl(k.nl)}</b><span>${esc(meanOf(k))}</span></button>
        <button class="kadd" data-act="savekey" data-i="${i}" ${saved(k)?'disabled aria-label="Guardada"':'aria-label="Guardar"'}>${saved(k)?I.check:I.plus}</button></li>`).join('')}</ul>
        ${nk>1?`<div class="keys-foot"><button class="btn sm" data-act="savekeys">${I.plus}Guardar las ${nk}</button></div>`:''}`:''}</section>`:''}
    <div class="r-tools"><button class="toggle" data-act="bi" aria-pressed="${S.bi}"><i></i>Traducción visible</button>
      <button class="ptool" data-act="sayall">${I.play}Escuchar todo</button></div>
    ${S.tipSel?'':`<div class="hintcard"><span class="hi">${I.hand}</span><div><b>Toca</b> una palabra para traducirla. Para traducir <b>varias o una frase</b>, mantén el dedo sobre la primera y arrastra hasta la última, o desliza el dedo en horizontal por la línea.<br><button class="link" data-act="tipok">Entendido</button></div></div>`}
    <article class="text" lang="nl">${st.paras.map((par,pi)=>{const open=S.bi||R.open.has(pi);
      return `<div class="para ${open?'open':''}" data-p="${pi}"><p class="nl" id="c-p${pi}">${par.map(s=>tapHTML(s.nl,st,s.id)).join(' ')}</p>
        <div class="para-tools" lang="es"><button class="ptool" data-act="psay" data-p="${pi}" aria-label="Escuchar el párrafo">${I.sound}</button><button class="ptool" data-act="psayslow" data-p="${pi}" aria-label="Escuchar despacio">${I.turtle}</button><button class="ptool ${open?'on':''}" data-act="ptr" data-p="${pi}">${I.lang}${open?'Ocultar':'Traducir'}</button></div>
        <p class="tr" lang="${lang}">${esc(par.map(s=>s[lang]).join(' '))}</p></div>`}).join('')}</article>
    <section class="quiz" id="quiz">${quizHTML()}</section>
  </main>`;
  updProg();if(R.sel){if(R.sel.kind==='range'){const c=document.getElementById(R.sel.cid);if(c)paintRange(c,R.sel.i0,R.sel.i1)}else{const b=findTw();if(b)b.classList.add('on')}renderSheet()}}
function quizHTML(){const st=R.st,lang=L();if(!st.q.length)return `<h2>Fin del texto</h2>${finishBtn()}`;
  const n=Object.keys(R.ans).length;
  return `<h2>¿Lo has entendido?</h2><p class="note">¿Verdadero o falso? Puedes tocar las palabras y volver a mirar el texto.</p>
  ${st.q.map((q,i)=>{const a=R.ans[i];const done=a!==undefined;const ok=done&&a===q.ok;
    let ev='';if(done){const [pi,si]=String(q.ev).split('.').map(Number);const s=st.paras[pi]&&st.paras[pi][si];
      ev=`<div class="verdict">${ok?I.check+'¡Correcto!':I.x.replace(/22/g,'18')+'No exactamente'} · <span class="muted" style="font-weight:400">${q.ok?'Es verdadero':'Es falso'}</span></div>
      <p class="muted">${esc(q[lang])}</p>
      ${s?`<div class="evid"><span class="note">Lo dice aquí:</span><p class="q" lang="nl">${esc(s.nl)}</p><p class="muted">${esc(s[lang])}</p></div>`:''}${q.note?`<p class="tip">${esc(q.note)}</p>`:''}`}
    return `<div class="tfq ${done?(ok?'ok':'no'):''}"><p class="stmt"><span class="n">${i+1}</span><span lang="nl" id="c-${q.id}">${tapHTML(q.nl,st,q.id)}</span></p>
      ${done?ev:`<div class="tf-btns"><button data-act="tf" data-i="${i}" data-v="1"><b lang="nl">Waar</b><small>Verdadero</small></button><button data-act="tf" data-i="${i}" data-v="0"><b lang="nl">Niet waar</b><small>Falso</small></button></div>`}</div>`}).join('')}
  ${n===st.q.length?finishBtn():''}`}
function finishBtn(){const st=R.st,ok=st.q.filter((q,i)=>R.ans[i]===q.ok).length;
  return `<div class="done-card"><b>${st.q.length?`${ok} de ${st.q.length} correctas`:'Has llegado al final'}</b><p>Termina la lectura para sumar XP${R.saved.length?` y repasar las ${R.saved.length} ${plural(R.saved.length,'palabra','palabras')} que has guardado`:''}.</p>
    <button class="btn primary wide" data-act="finish">Terminar lectura</button></div>`}
function updProg(){const el=document.getElementById('rprog');if(!el)return;const h=document.documentElement.scrollHeight-innerHeight;el.style.width=(h>0?Math.min(100,Math.round(scrollY/h*100)):100)+'%'}
function findTw(){if(!R||!R.sel||R.sel.kind==='range')return null;const same=[...document.querySelectorAll('.tw')].filter(b=>b.dataset.s===R.sel.s&&b.dataset.k===R.sel.k);same.forEach((b,i)=>b.dataset.n=i);return same[R.sel.n]||same[0]||null}

function openSheet(btn,force){if(!force&&R.sel&&btn.classList.contains('on')){closeSheet();return}
  paintRange(null);
  document.querySelectorAll('.tw.on').forEach(b=>b.classList.remove('on'));
  const same=[...document.querySelectorAll(`.tw`)].filter(b=>b.dataset.s===btn.dataset.s&&b.dataset.k===btn.dataset.k);
  R.sel={kind:'word',k:btn.dataset.k,s:btn.dataset.s,f:btn.textContent,n:same.indexOf(btn)};
  same.forEach((b,i)=>b.dataset.n=i);btn.classList.add('on');R.showSent=false;renderSheet();
  if(S.tapSay)speak(btn.textContent);
  requestAnimationFrame(()=>{const h=sheetEl.firstElementChild?sheetEl.firstElementChild.offsetHeight:0,r=btn.getBoundingClientRect();
    if(r.bottom>innerHeight-h-12)window.scrollBy({top:r.bottom-(innerHeight-h)+40,behavior:'smooth'});else if(r.top<70)window.scrollBy({top:r.top-90,behavior:'smooth'})})}
function renderSheet(){if(R.sel&&R.sel.kind==='range')return renderRangeSheet();renderWordSheet()}
function renderWordSheet(){const st=R.st,sel=R.sel,lang=L();const g=gloss(st,sel.k);const isKey=st.keyForms.has(sel.k);
  const sent=sel.s==='t'?{nl:st.title,es:st.es||'',en:st.en||'',note:''}:getSent(st,sel.s);const id=idFor(st,sel.k),saved=!!S.words[id];
  const means=g?String(g[lang]||g.es).split(';').map(x=>x.trim()).filter(Boolean):[];
  const baseMean=g&&g.l?(lang==='es'?(g.les||g.es):(g.len||g.en)):'';
  const am=g&&g.l?g.l.match(/^(de|het) (.+)$/i):null;const artOnly=am&&keyOf(am[2])===sel.k&&!g.les?am[1].toLowerCase():'';
  const hl=sent?String(sent.nl).replace(new RegExp('(^|[^A-Za-zÀ-ÖØ-öø-ÿ’\'])('+escRe(sel.f)+')(?=$|[^A-Za-zÀ-ÖØ-öø-ÿ’\'])'),'$1\u0001$2\u0002'):'';
  sheetEl.hidden=false;
  sheetEl.innerHTML=`<div class="wrap" style="padding:0"><div class="sheet-in" role="dialog" aria-label="Traducción de ${esc(sel.f)}">
    <div class="grab"></div>
    <div class="sh-head"><div class="sh-word"><b lang="nl">${artOnly?`<span class="art art-${artOnly}">${artOnly}</span> `:''}${esc(sel.f)}</b><span style="display:flex;gap:8px">${audioBtns(sel.f,'sm')}</span></div>
      <button class="icon-btn" data-act="shclose" aria-label="Cerrar">${I.x}</button></div>
    ${isKey?'<span class="badge-key">Palabra clave de este texto</span>':''}
    <div class="sh-mean" lang="${lang}">${means.length?means.map(m=>`<span>${esc(m)}</span>`).join(''):'<span class="muted">No tengo esta palabra en el diccionario. Mira la traducción de la frase.</span>'}</div>
    ${g&&g.l&&!artOnly?`<div class="base"><span class="muted">Forma base</span> · <b lang="nl">${fmtNl(g.l)}</b> = ${esc(baseMean)}</div>`:''}
    ${g&&g.pl&&keyOf(g.pl)!==sel.k?`<div class="base"><span class="muted">Plural</span> · <b lang="nl">${esc(g.pl)}</b></div>`:''}
    <div class="sh-acts"><button class="btn ${saved?'saved':'primary'}" data-act="save" ${saved||!g?'disabled':''}>${saved?I.check+'Guardada':I.plus+'Guardar'}</button>
      <button class="btn ghost" data-act="shsent" aria-expanded="${R.showSent}">${I.lang}${R.showSent?'Ocultar frase':'Traducir frase'}</button></div>
    ${R.showSent&&sent?`<div class="sh-sent"><div class="sh-sent-row"><div><p class="nlq" lang="nl">${esc(hl).replace('\u0001','<mark>').replace('\u0002','</mark>')}</p>
      <p class="trq" lang="${lang}">${esc(sent[lang]||sent.es)}</p></div><button class="spk sm" data-act="say" data-v="${esc(sent.nl)}" aria-label="Escuchar la frase">${I.sound}</button></div>
      ${sent.note?`<p class="tip">${esc(sent.note)}</p>`:''}</div>`:''}
  </div></div>`;
  const main=document.getElementById('reader');if(main)main.style.paddingBottom=(sheetEl.firstElementChild.offsetHeight+30)+'px'}
function closeSheet(silent){if(!sheetEl.hidden){sheetEl.hidden=true;sheetEl.innerHTML=''}
  if(R&&!silent){R.sel=null;paintRange(null);document.querySelectorAll('.tw.on').forEach(b=>b.classList.remove('on'));const main=document.getElementById('reader');if(main)main.style.paddingBottom=''}}

function finishStory(){const st=R.st,rec=S.stories[st.id]||(S.stories[st.id]={});const first=!rec.done;
  const ok=st.q.filter((q,i)=>R.ans[i]===q.ok).length;const xp=(first?10:4)+ok*2;
  rec.done=today();rec.score=ok;rec.total=st.q.length;rec.times=(rec.times||0)+1;
  S.readWords+=st.words;S.answered+=st.q.length;S.correct+=ok;if(S.cur===st.id)S.cur=null;gainXP(xp);save();
  RES={kind:'story',st,xp,ok,total:st.q.length,saved:R.saved.slice(),first};R=null;view='results';window.scrollTo(0,0);render()}


/* ===== Seleccionar varias palabras arrastrando el dedo o el ratón ===== */
let drag=null,suppressUntil=0;
const contOf=w=>w&&w.closest?w.closest('[id^="c-"]'):null;
const wordsIn=c=>[...c.querySelectorAll('.tw')];
function paintRange(c,i0,i1){document.querySelectorAll('.tw.sel').forEach(x=>x.classList.remove('sel'));if(!c)return;
  const ws=wordsIn(c),a=Math.min(i0,i1),b=Math.max(i0,i1);for(let i=a;i<=b;i++)if(ws[i])ws[i].classList.add('sel')}
function dragStart(w,x,y,type){if(view!=='reader'||!R)return;const c=contOf(w);if(!c)return;const i=wordsIn(c).indexOf(w);
  drag={c,i0:i,i1:i,x0:x,y0:y,type,mode:'pending',timer:null};
  if(type==='touch')drag.timer=setTimeout(()=>{if(drag&&drag.mode==='pending'){enterSel();try{navigator.vibrate&&navigator.vibrate(12)}catch(e){}}},380)}
function enterSel(){if(!drag)return;drag.mode='select';clearTimeout(drag.timer);document.querySelectorAll('.tw.on').forEach(b=>b.classList.remove('on'));paintRange(drag.c,drag.i0,drag.i1)}
function dragMove(x,y){if(!drag||drag.mode!=='select')return;const el=document.elementFromPoint(x,y);const w=el&&el.closest?el.closest('.tw'):null;
  if(!w||contOf(w)!==drag.c)return;const i=wordsIn(drag.c).indexOf(w);if(i>=0&&i!==drag.i1){drag.i1=i;paintRange(drag.c,drag.i0,drag.i1)}}
function dragEnd(){if(!drag)return;const d=drag;drag=null;clearTimeout(d.timer);if(d.mode!=='select')return;suppressUntil=Date.now()+350;
  const ws=wordsIn(d.c),a=Math.min(d.i0,d.i1),b=Math.max(d.i0,d.i1);
  if(a===b){paintRange(null);openSheet(ws[a],true);return}
  openRange(d.c,a,b)}
document.addEventListener('touchstart',e=>{if(e.touches.length!==1){if(drag){clearTimeout(drag.timer);drag=null}return}
  const w=e.target.closest?e.target.closest('.tw'):null;if(!w)return;const t=e.touches[0];dragStart(w,t.clientX,t.clientY,'touch')},{passive:true});
document.addEventListener('touchmove',e=>{if(!drag||drag.type!=='touch')return;const t=e.touches[0];
  if(drag.mode==='pending'){const dx=t.clientX-drag.x0,dy=t.clientY-drag.y0;
    if(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.3)enterSel();
    else{if(Math.abs(dx)>8||Math.abs(dy)>8){clearTimeout(drag.timer);drag=null}return}}
  if(e.cancelable)e.preventDefault();dragMove(t.clientX,t.clientY)},{passive:false});
document.addEventListener('touchend',()=>{if(drag&&drag.type==='touch')dragEnd()});
document.addEventListener('touchcancel',()=>{if(drag){clearTimeout(drag.timer);drag=null;paintRange(null)}});
document.addEventListener('mousedown',e=>{if(e.button!==0||Date.now()<suppressUntil)return;const w=e.target.closest?e.target.closest('.tw'):null;if(w)dragStart(w,e.clientX,e.clientY,'mouse')});
document.addEventListener('mousemove',e=>{if(!drag||drag.type!=='mouse')return;
  if(drag.mode==='pending'){if(Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)>6)enterSel();else return}dragMove(e.clientX,e.clientY)});
document.addEventListener('mouseup',()=>{if(drag&&drag.type==='mouse')dragEnd()});
document.addEventListener('contextmenu',e=>{if(view==='reader'&&contOf(e.target))e.preventDefault()});
document.addEventListener('click',e=>{if(Date.now()<suppressUntil&&!(e.target.closest&&e.target.closest('.sheet'))){suppressUntil=0;e.stopPropagation();e.preventDefault()}},true);

const cleanFrag=t=>String(t).replace(/^[^A-Za-zÀ-ÖØ-öø-ÿ’']+|[^A-Za-zÀ-ÖØ-öø-ÿ]+$/g,'').replace(/\s+/g,' ').trim();
const loose=t=>strip(nrm(t)).replace(/[^a-z0-9' ]/g,'').replace(/\s+/g,' ').trim();
const sentOf=(st,id)=>id==='t'?{id:'t',nl:st.title,es:st.es||'',en:st.en||'',note:''}:getSent(st,id);
function openRange(c,a,b){const ws=wordsIn(c).slice(a,b+1);const rg=document.createRange();rg.setStartBefore(ws[0]);rg.setEndAfter(ws[ws.length-1]);
  const text=rg.toString().replace(/\s+/g,' ').trim();
  const sel={kind:'range',cid:c.id,i0:a,i1:b,text,clean:cleanFrag(text),sids:[...new Set(ws.map(w=>w.dataset.s))],words:ws.map(w=>({k:w.dataset.k,f:w.textContent,s:w.dataset.s,ti:+w.dataset.ti,tn:+w.dataset.tn||1})),tr:{mode:'parts',parts:[]}};
  document.querySelectorAll('.tw.on').forEach(x=>x.classList.remove('on'));
  R.sel=sel;R.showSent=false;paintRange(c,a,b);resolveRange(sel);renderSheet();if(S.tapSay)speak(sel.clean);
  requestAnimationFrame(()=>{const h=sheetEl.firstElementChild?sheetEl.firstElementChild.offsetHeight:0,r=ws[ws.length-1].getBoundingClientRect();
    if(r.bottom>innerHeight-h-12)window.scrollBy({top:r.bottom-(innerHeight-h)+40,behavior:'smooth'})})}
function chunksOf(st,sid){st.chs=st.chs||{};if(sid in st.chs)return st.chs[sid];
  const idx=st.sents.findIndex(x=>x.id===sid);const line=st.ch&&idx>=0?st.ch[idx]:null;if(!line)return st.chs[sid]=null;
  let t=0;return st.chs[sid]=line.split(' | ').map(c=>{const [nl,es,en]=c.split('=');const n=(nl.match(WRE)||[]).length;const o={sid,a:t,b:t+n-1,nl:nl.trim(),es:(es||'').trim(),en:(en||'').trim()};t+=n;return o})}
function resolveRange(sel){const st=R.st;
  const g=gloss(st,keyOf(sel.clean));if(g){sel.tr={mode:'exact',es:g.es,en:g.en};return}
  const groups=[];sel.words.forEach(w=>{let gr=groups.find(x=>x.s===w.s);const a=w.ti,b=w.ti+w.tn-1;if(!gr)groups.push({s:w.s,a,b});else{gr.a=Math.min(gr.a,a);gr.b=Math.max(gr.b,b)}});
  const count=id=>{const x=sentOf(st,id);return x?(x.nl.match(WRE)||[]).length:0};
  if(groups.every(gr=>gr.a===0&&gr.b===count(gr.s)-1)){const ss=groups.map(gr=>sentOf(st,gr.s));sel.tr={mode:'exact',es:ss.map(x=>x.es).join(' '),en:ss.map(x=>x.en).join(' ')};return}
  const parts=[];let exact=groups.length===1;
  groups.forEach(gr=>{const cs=chunksOf(st,gr.s);if(!cs){exact=false;return}const touched=cs.filter(c=>c.b>=gr.a&&c.a<=gr.b);parts.push(...touched);
    if(!touched.length||touched[0].a!==gr.a||touched[touched.length-1].b!==gr.b)exact=false});
  if(exact&&parts.length){sel.tr={mode:'exact',es:parts.map(c=>c.es).join(' '),en:parts.map(c=>c.en).join(' '),parts:parts.length>1?parts:null};return}
  sel.tr={mode:'parts',parts};if(!parts.length)R.showSent=true}
function renderRangeSheet(){const st=R.st,sel=R.sel,lang=L(),tr=sel.tr;const sents=sel.sids.map(id=>sentOf(st,id)).filter(Boolean);
  const id=keyOf(sel.clean).toLowerCase(),saved=!!S.words[id],exact=tr.mode==='exact';
  const wbw=sel.words.slice(0,14).map(w=>{const g=gloss(st,w.k);const m=g?String(g[lang]||g.es).split(';')[0].trim():'—';return `<span><b lang="nl">${esc(w.f)}</b> ${esc(m)}</span>`}).join('')+(sel.words.length>14?'<span>…</span>':'');
  const prow=c=>`<button class="prow" data-act="pickchunk" data-s="${esc(c.sid)}" data-a="${c.a}" data-b="${c.b}"><b lang="nl">${esc(c.nl)}</b><span lang="${lang}">${esc(c[lang]||c.es)}</span></button>`;
  let trHTML='';
  if(exact)trHTML=`<div class="sh-mean" lang="${lang}"><span>${esc(tr[lang]||tr.es)}</span></div>${tr.parts?`<div class="parts"><span class="note">Por partes</span>${tr.parts.map(prow).join('')}</div>`:''}`;
  else if(tr.parts.length)trHTML=`<div class="parts"><span class="note">Tu selección corta algún bloque de la frase. Esto significa cada bloque que toca (tócalo para seleccionarlo entero):</span>${tr.parts.map(prow).join('')}</div>`;
  sheetEl.hidden=false;
  sheetEl.innerHTML=`<div class="wrap" style="padding:0"><div class="sheet-in" role="dialog" aria-label="Traducción del fragmento">
    <div class="grab"></div>
    <div class="sh-head"><div class="sh-frag"><span class="note">Fragmento seleccionado</span><b lang="nl">${esc(sel.clean)}</b></div>
      <button class="icon-btn" data-act="shclose" aria-label="Cerrar">${I.x}</button></div>
    <div style="display:flex;gap:8px">${audioBtns(sel.clean,'sm')}</div>
    ${trHTML}
    <div class="wbw-wrap"><span class="note">Palabra por palabra</span><div class="wbw">${wbw}</div></div>
    <div class="sh-acts"><button class="btn ${saved?'saved':'primary'}" data-act="save" ${saved||!exact?'disabled':''}>${saved?I.check+'Guardada':I.plus+'Guardar'}</button>
      <button class="btn ghost" data-act="shsent" aria-expanded="${R.showSent}">${I.lang}${R.showSent?'Ocultar frase':(sents.length>1?'Ver frases':'Ver frase')}</button></div>
    ${R.showSent?`<div class="sh-sent">${sents.map(x=>`<div class="sh-sent-row"><div><p class="nlq" lang="nl">${sents.length===1?markForm(x.nl,sel.clean):esc(x.nl)}</p><p class="trq" lang="${lang}">${esc(x[lang]||x.es)}</p></div><button class="spk sm" data-act="say" data-v="${esc(x.nl)}" aria-label="Escuchar la frase">${I.sound}</button></div>${x.note?`<p class="tip">${esc(x.note)}</p>`:''}`).join('')}</div>`:''}
  </div></div>`;
  const main=document.getElementById('reader');if(main)main.style.paddingBottom=(sheetEl.firstElementChild.offsetHeight+30)+'px'}
function pickChunk(sid,a,b){const ws=[...document.querySelectorAll('.tw')].filter(w=>w.dataset.s===sid&&+w.dataset.ti>=a&&+w.dataset.ti<=b);if(!ws.length)return;
  const c=contOf(ws[0]),all=wordsIn(c);openRange(c,all.indexOf(ws[0]),all.indexOf(ws[ws.length-1]))}
function saveRange(){const st=R.st,sel=R.sel;if(sel.tr.mode!=='exact')return;const first=sel.words[0]&&gloss(st,sel.words[0].k);
  const proper=first&&!first.l&&/^[A-ZÁÉÍÓÚÑ]/.test(first.es);const nl=proper?sel.clean:sel.clean.charAt(0).toLowerCase()+sel.clean.slice(1);
  const ctx=sentOf(st,sel.sids[0]);const o={id:keyOf(sel.clean).toLowerCase(),nl,es:sel.tr.es,en:sel.tr.en||sel.tr.es,form:sel.clean,ctx:{nl:ctx.nl,es:ctx.es||'',en:ctx.en||'',src:st.title,sid:st.id}};
  if(addWord(o)){R.saved.push(o.id);save();renderSheet();toast(`«${o.nl}» guardada: la repasarás en Palabras.`)}}

/* ===== Repaso ===== */
function pool(){const m=new Map();
  wordIds().forEach(id=>{const w=S.words[id];m.set(id,{id,nl:w.nl,es:w.es,en:w.en,form:w.form})});
  allStories().forEach(st=>st.k.forEach(k=>{const id=k.nl.toLowerCase();if(!m.has(id))m.set(id,{id,nl:k.nl,es:k.es,en:k.en,form:k.form})}));
  return [...m.values()]}
function distractMeaning(w){const lang=L(),tgt=meanOf(w);let c=pool().filter(p=>p.id!==w.id&&p[lang]&&p[lang]!==tgt);
  const same=c.filter(p=>isNoun(p.nl)===isNoun(w.nl));if(same.length>=3)c=same;
  const out=[];shuffle(c).forEach(p=>{if(out.length<3&&!out.includes(p[lang]))out.push(p[lang])});return out}
function distractForm(w){const f=String(w.form).toLowerCase();let c=pool().filter(p=>p.id!==w.id&&p.form&&p.form.toLowerCase()!==f&&!/\s/.test(p.form));
  const same=c.filter(p=>isNoun(p.nl)===isNoun(w.nl));if(same.length>=3)c=same;
  const out=[];shuffle(c).forEach(p=>{const x=p.form.toLowerCase();if(out.length<3&&!out.includes(x))out.push(x)});return out}
function mkEx(id,prefer){const w=Object.assign({id},S.words[id]);const audio=hasAudio();const ctxOk=!!(w.ctx&&w.form&&blankRe(w.form).test(w.ctx.nl));
  const b=w.box||0;let types;
  if(b===0)types=['mc','mc',audio?'listen':'mc'];
  else if(b===1)types=ctxOk?['cloze','cloze','mc']:['mc',audio?'listen':'mc'];
  else if(b===2)types=ctxOk?['cloze',audio?'listen':'mc','flash']:['flash',audio?'listen':'mc'];
  else types=['type','flash',ctxOk?'cloze':'type'];
  let t=prefer||types[Math.floor(Math.random()*types.length)];
  if(t==='cloze'&&(!ctxOk||distractForm(w).length<2))t='mc';
  if(t==='listen'&&!audio)t='mc';
  if(t==='mc'||t==='listen'){const d=distractMeaning(w);if(!d.length)t='flash';else return {t,w,opts:shuffle([meanOf(w),...d]),answer:meanOf(w),mk:()=>mkEx(id,t)}}
  if(t==='cloze'){const ans=String(w.form).toLowerCase();return {t,w,opts:shuffle([ans,...distractForm(w)]),answer:ans,mk:()=>mkEx(id,t)}}
  return {t,w,mk:()=>mkEx(id,t)}}
function startReview(ids,title){ids=ids.slice(0,12);if(!ids.length)return;prefetchWords(ids);
  const queue=shuffle(ids).map(id=>mkEx(id));
  Q={queue,i:0,graded:{},firstOk:0,firstTotal:0,requeued:0,checked:false,res:null,sel:null,input:'',revealed:false,t0:Date.now(),title:title||'Repaso'};
  view='review';window.scrollTo(0,0);render();focusInput()}
const cur=()=>Q.queue[Q.i];
function grade(id,ok){if(!Q||!S.words[id])return;const st=S.words[id];const first=!(id in Q.graded);
  if(first){Q.graded[id]={ok,before:st.box};if(ok){st.box=Math.min(st.box+1,5);st.r++}else{st.box=0;st.w++}st.due=addDays(today(),ok?INT[st.box]:0)}
  else if(!ok&&Q.graded[id].ok){Q.graded[id].ok=false;st.box=Math.max(0,st.box-1);st.due=today()}}
function canCheck(){const e=cur();if(['mc','listen','cloze'].includes(e.t))return Q.sel!==null;if(e.t==='type')return Q.input.trim().length>0;return false}
function optsHTML(e,nl){return `<div class="opts">${e.opts.map((o,k)=>{let c='';if(Q.checked){if(o===e.answer)c='right';else if(Q.sel===k)c='wrong'}else if(Q.sel===k)c='sel';
  return `<button class="opt ${nl?'nl':''} ${c}" data-act="pick" data-v="${k}" ${Q.checked?'disabled':''}><span class="key">${k+1}</span><span ${nl?'lang="nl"':''}>${esc(o)}</span></button>`}).join('')}</div>`}
const ctxBox=(w,inner)=>`<div class="ctx" lang="nl">${inner}<span class="src" lang="es">De «${esc(w.ctx.src||'')}»</span></div>`;
function exHTML(e){const w=e.w,lang=L(),ln=lang==='es'?'español':'inglés';
  switch(e.t){
  case 'mc':return `<div class="kind-row"><h2 class="kind">¿Qué significa?</h2></div><div class="say"><p class="word-big" lang="nl">${fmtNl(w.nl)}</p><span style="display:flex;gap:8px">${audioBtns(w.nl)}</span></div>`+optsHTML(e);
  case 'listen':return `<div class="kind-row"><h2 class="kind">¿Qué palabra has oído?</h2></div><div class="listen">${audioBtns(w.nl)}</div>`+optsHTML(e);
  case 'cloze':{const fill=Q.checked?{t:e.answer,cls:Q.res.ok?'ok':'no'}:Q.sel!==null?{t:e.opts[Q.sel]}:null;
    return `<div class="kind-row"><h2 class="kind">Completa la frase</h2></div>${ctxBox(w,markForm(w.ctx.nl,w.form,'blank',fill))}<p class="hint">Pista: significa «${esc(meanOf(w))}».</p>`+optsHTML(e,true)}
  case 'type':return `<div class="kind-row"><h2 class="kind">Escríbelo en neerlandés</h2></div><p class="word-big" style="font-family:var(--f-display)">${esc(meanOf(w))}</p>
    ${isNoun(w.nl)?'<p class="hint">Incluye el artículo: de o het.</p>':''}
    <input id="ans" class="answer-input" lang="nl" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Escribe en neerlandés" value="${esc(Q.input)}" ${Q.checked?'disabled':''}>
    ${w.ctx&&w.form?`<p class="hint">Sale en: <span lang="nl" style="font-family:var(--f-read)">${markForm(w.ctx.nl,w.form,'blank')}</span></p>`:''}`;
  case 'flash':return `<div class="kind-row"><h2 class="kind">¿Recuerdas qué significa?</h2></div>
    <div class="flash"><div class="say"><p class="word-big" lang="nl">${fmtNl(w.nl)}</p><span style="display:flex;gap:8px">${audioBtns(w.nl)}</span></div>
      ${w.ctx?`<p lang="nl" style="font-family:var(--f-read);font-size:1.1rem">${markForm(w.ctx.nl,w.form)}</p>`:''}
      ${Q.revealed?`<p class="reveal" lang="${lang}">${esc(meanOf(w))}</p>${w.ctx?`<p class="muted">${esc(meanOf(w.ctx))}</p>`:''}`:`<p class="hint">Piensa la respuesta en ${ln} y luego compruébala.</p>`}</div>`}}
function footHTML(){const e=cur();
  if(e.t==='flash'&&!Q.checked)return Q.revealed?`<div class="ans-row"><button class="btn bad grow" data-act="flash" data-v="0">No lo sabía</button><button class="btn good grow" data-act="flash" data-v="1">Lo sabía</button></div>`
    :`<button class="btn primary wide" data-act="reveal" id="checkbtn">Mostrar significado</button>`;
  if(!Q.checked)return `<div class="ans-row"><button class="btn ghost" data-act="dunno">No lo sé</button><button class="btn primary grow" data-act="check" id="checkbtn" ${canCheck()?'':'disabled'}>Comprobar</button></div>`;
  const r=Q.res;return `<div class="fb-msg fb-anim" role="status"><b class="t">${r.ok?(r.note?'Correcto':'¡Bien!'):'Respuesta correcta:'}</b>${r.sol?`<p>${r.sol}</p>`:''}${r.note?`<p>${r.note}</p>`:''}${r.ex?`<p class="tip">${r.ex}</p>`:''}</div>
    <button class="btn ${r.ok?'good':'bad'} wide" data-act="next" id="nextbtn">Continuar</button>`}
function renderReview(){const e=cur(),pct=Math.round(Q.i/Q.queue.length*100);
  app.innerHTML=`<header class="l-top wrap"><button class="icon-btn" data-act="quit" aria-label="Salir del repaso">${I.x}</button>
    <div class="bar"><i style="width:${pct}%"></i></div><span class="mono muted">${Q.i+1}/${Q.queue.length}</span></header>
    <main class="wrap ex">${exHTML(e)}</main>
    <footer class="answer ${Q.checked?(Q.res.ok?'good':'bad'):''}"><div class="wrap ans-in">${footHTML()}</div></footer>`;
  if(!e.spoken){e.spoken=true;if(e.t==='listen'||(e.t==='mc'&&S.auto))speak(e.w.nl)}}
function focusInput(){if(!Q||Q.checked)return;const i=document.getElementById('ans');if(i)i.focus({preventScroll:true})}
function checkTyped(user,target){const u=nrm(user),t=nrm(target);if(u===t)return {ok:true};
  const loose=x=>strip(x);if(loose(u)===loose(t))return {ok:true,note:`Ojo con los acentos: <b lang="nl">${fmtNl(target)}</b>.`};
  const m=t.match(/^(de|het) (.+)$/);
  if(m){if(loose(u)===loose(m[2]))return {ok:true,note:`Recuerda el artículo: <b lang="nl">${fmtNl(target)}</b>.`};
    const um=u.match(/^(de|het) (.+)$/);if(um&&loose(um[2])===loose(m[2]))return {ok:false,note:`Es una palabra «${m[1]}»: <b lang="nl">${fmtNl(target)}</b>.`}}
  const core=m?m[2]:t,uc=(u.match(/^(?:de|het) (.+)$/)||[0,u])[1];if(core.length>=5&&lev(loose(core),loose(uc))===1)return {ok:true,note:`Casi perfecto, ojo con la ortografía: <b lang="nl">${fmtNl(target)}</b>.`};
  return {ok:false}}
function doCheck(dunno){const e=cur(),w=e.w;if(Q.checked)return;let r={ok:false};
  if(['mc','listen','cloze'].includes(e.t)){r.ok=!dunno&&Q.sel!==null&&e.opts[Q.sel]===e.answer;if(Q.sel===null)Q.sel=-1}
  else if(e.t==='type'){r=dunno?{ok:false}:checkTyped(Q.input,w.nl)}
  if(e.t==='cloze')r.sol=`<span lang="nl" class="exq">${markForm(w.ctx.nl,w.form)}</span><br>${esc(meanOf(w.ctx))}`;
  else{if(!r.ok||e.t!=='type')r.sol=`<b lang="nl">${fmtNl(w.nl)}</b> = ${esc(meanOf(w))}`;
    if(w.ctx)r.ex=`<span lang="nl" class="exq">${markForm(w.ctx.nl,w.form)}</span> — ${esc(meanOf(w.ctx))}`}
  settle(e,r);if(e.t!=='cloze')speak(w.nl)}
function settle(e,r){grade(e.w.id,r.ok);S.answered++;if(r.ok)S.correct++;
  if(!e.counted){e.counted=true;Q.firstTotal++;if(r.ok)Q.firstOk++}
  if(!r.ok&&!e.retry&&Q.requeued<4){const c=e.mk();c.retry=true;c.counted=true;Q.queue.push(c);Q.requeued++}
  Q.res=r;Q.checked=true;render();const nb=document.getElementById('nextbtn');if(nb)nb.focus({preventScroll:true})}
function next(){Q.i++;Q.checked=false;Q.res=null;Q.sel=null;Q.input='';Q.revealed=false;if(Q.i>=Q.queue.length)return finishReview();window.scrollTo(0,0);render();focusInput()}
function finishReview(){const perfect=Q.firstOk===Q.firstTotal;const xp=Q.firstOk+5+(perfect&&Q.firstTotal>=4?3:0);gainXP(xp);save();
  const secs=Math.round((Date.now()-Q.t0)/1000);
  RES={kind:'review',xp,acc:Math.round(Q.firstOk/Math.max(1,Q.firstTotal)*100),time:`${Math.floor(secs/60)}:${pad(secs%60)}`,perfect,
    words:Object.entries(Q.graded).filter(([id])=>S.words[id]).map(([id,g])=>({id,before:g.before,after:S.words[id].box}))};
  Q=null;view='results';window.scrollTo(0,0);render()}

/* ===== Resultados ===== */
function renderResults(){const r=RES;let html='';
  if(r.kind==='story'){const st=r.st;const left=st.k.filter(k=>!S.words[k.nl.toLowerCase()]);const due=dueIds().length;
    html=`<span class="eyebrow">Lectura terminada${r.first?'':' · otra vez'}</span><h1 lang="nl">${esc(st.title)}</h1>
    <div class="res-stats"><div><span>XP ganada</span><b class="xp-pop">+${r.xp}</b></div><div><span>Comprensión</span><b>${r.total?`${r.ok}/${r.total}`:'–'}</b></div><div><span>Palabras leídas</span><b>${st.words}</b></div></div>
    ${r.saved.length?`<section class="panel"><h3>Has guardado ${r.saved.length} ${plural(r.saved.length,'palabra','palabras')}</h3><div class="wchips">${r.saved.filter(id=>S.words[id]).map(id=>{const w=S.words[id];return `<span class="wchip"><b lang="nl">${fmtNl(w.nl)}</b> ${esc(meanOf(w))}</span>`}).join('')}</div></section>`:''}
    ${left.length?`<section class="panel"><h3>Palabras clave sin guardar</h3><p class="note">${left.map(k=>`<span lang="nl" style="font-family:var(--f-read);color:var(--ink)">${esc(k.nl)}</span> (${esc(meanOf(k))})`).join(' · ')}</p>
      <button class="btn" data-act="reskeys">${I.plus}Guardar las ${left.length}</button></section>`:''}
    ${due?`<button class="btn primary wide" data-act="review">${I.refresh}Repasar ${due} ${plural(due,'palabra','palabras')} ahora</button>`:''}
    <button class="btn ${due?'ghost':'primary'} wide" data-act="home" id="homebtn">Volver a la biblioteca</button>`}
  else{html=`<span class="eyebrow">Repaso completado</span><h1>${r.perfect?'Sin fallos':'Buen repaso'}</h1>
    <div class="res-stats"><div><span>XP ganada</span><b class="xp-pop">+${r.xp}</b></div><div><span>A la primera</span><b>${r.acc}%</b></div><div><span>Tiempo</span><b>${r.time}</b></div></div>
    ${r.words.length?`<section class="panel"><h3>Palabras repasadas</h3><ul class="wlist" style="border:0">${r.words.map(x=>{const w=S.words[x.id];return `<li class="wli"><div class="wrow"><div class="w"><b lang="nl">${fmtNl(w.nl)}</b><span>${esc(meanOf(w))} · ${x.after>x.before?'sube a':'queda en'} ${strengthName(x.after).toLowerCase()}</span></div>${meter(x.after)}</div></li>`}).join('')}</ul></section>`:''}
    <button class="btn primary wide" data-act="home" id="homebtn">Continuar</button>`}
  app.innerHTML=`<main class="wrap results">${html}</main>`;const b=document.getElementById('homebtn');if(b)b.focus({preventScroll:true})}

/* ===== Diálogos ===== */
function dialog(title,text,yes,yesLabel,danger){modal=()=>`<div class="overlay" data-act="close"><div class="dialog" role="dialog" aria-modal="true">
  <h3>${title}</h3><p>${text}</p><div class="row"><button class="btn ghost" data-act="close">Cancelar</button><button class="btn ${danger?'bad':'primary'}" data-act="${yes}">${yesLabel}</button></div></div></div>`;render()}

/* ===== Eventos ===== */
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');
  if(view==='reader'&&R&&R.sel&&!ev.target.closest('.sheet')&&(!b||!['w','lang'].includes(b.dataset.act)))closeSheet();
  if(!b)return;const a=b.dataset.act,v=b.dataset.v;
  if(a==='close'){if(b.classList.contains('overlay')&&ev.target!==b)return;modal=null;render();return}
  switch(a){
    case 'tab':tab=v;openWord=null;render();window.scrollTo(0,0);break;
    case 'lvl':lvlFilter=v;render();break;
    case 'open':openStory(b.dataset.id);break;
    case 'home':stopSpeech();view='home';R=null;RES=null;tab=tab||'read';render();window.scrollTo(0,0);break;
    case 'review':{const ids=dueIds();if(ids.length)startReview(ids,'Repaso');else toast('No tienes palabras pendientes de repaso.');break}
    case 'practice':startReview(shuffle(wordIds()).sort((x,y)=>S.words[x].box-S.words[y].box),'Práctica');break;
    case 'say':speak(v);break;
    case 'sayslow':speak(v,true);break;
    case 'lang':S.lang=v;save();if(view==='reader'){const y=scrollY;render();window.scrollTo(0,y)}else render();break;
    case 'goal':S.goal=+v;save();render();break;
    case 'size':S.size=v;save();render();break;
    case 'tapsay':S.tapSay=v==='1';save();render();break;
    case 'voice':S.voice=v;save();render();speak('Goedemorgen! Hoe gaat het?');break;
    case 'export':{try{const blob=new Blob([JSON.stringify({app:'leesweg',v:1,fecha:new Date().toISOString(),estado:S},null,1)],{type:'application/json'});
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='leesweg-progreso-'+today()+'.json';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);toast('Copia descargada.')}catch(e){toast('No se ha podido descargar aquí.')}break}
    case 'doimport':if(PENDING){S=Object.assign(fresh(),PENDING);if(S.voice!=='device')S.voice='app';PENDING=null;modal=null;save();render();toast('Progreso cargado.')}break;
    case 'askdeltext':{const st=getStory(b.dataset.id);if(!st)break;DEL=st.id;dialog('¿Quitar este texto?',`«${esc(st.title)}» desaparecerá de tus textos en este dispositivo. Tus palabras guardadas se quedan y puedes volver a añadirlo con su archivo.`,'deltext','Quitar',true);break}
    case 'deltext':{const id=DEL;DEL=null;modal=null;if(!id)break;unmountText(id);if(S.cur===id){S.cur=null;save()}idbDo('readwrite',s=>s.delete(id)).catch(()=>{});render();toast('Texto quitado.');break}
    case 'wfilter':wFilter=v;render();break;
    case 'wopen':openWord=openWord===v?null:v;fillWords();break;
    case 'wdel':delete S.words[v];openWord=null;save();render();toast('Palabra quitada de tu lista.');break;
    case 'askreset':dialog('¿Borrar todo el progreso?','Perderás la racha, la XP, las lecturas y todas las palabras guardadas. No se puede deshacer.','reset','Borrar',true);break;
    case 'reset':{const keep={lang:S.lang,voice:S.voice,devVoice:S.devVoice,size:S.size,goal:S.goal,tipSel:S.tipSel};S=Object.assign(fresh(),keep);save();modal=null;render();break}
    /* lector */
    case 'w':openSheet(b);break;
    case 'shclose':closeSheet();break;
    case 'tipok':S.tipSel=true;save();{const h=document.querySelector('.hintcard');if(h)h.remove()}break;
    case 'pickchunk':pickChunk(b.dataset.s,+b.dataset.a,+b.dataset.b);break;
    case 'shsent':R.showSent=!R.showSent;renderSheet();break;
    case 'save':if(R.sel.kind==='range'){saveRange();break}{const st=R.st,sent=R.sel.s==='t'?{nl:st.title,es:st.es,en:st.en}:getSent(st,R.sel.s);const o=entryFromTap(st,R.sel.k,R.sel.f,sent);
      if(addWord(o)){R.saved.push(o.id);save();markSaved(o.id);renderSheet();toast(`«${o.nl}» guardada: la repasarás en Palabras.`)}break}
    case 'keys':R.keysOpen=!R.keysOpen;{const y=scrollY;render();window.scrollTo(0,y)}break;
    case 'savekey':{const st=R.st,o=entryFromKey(st,st.k[+b.dataset.i]);if(addWord(o)){R.saved.push(o.id);save();markSaved(o.id)}const y=scrollY;render();window.scrollTo(0,y);break}
    case 'savekeys':{const st=R.st;let n=0;st.k.forEach(k=>{const o=entryFromKey(st,k);if(addWord(o)){R.saved.push(o.id);n++;markSaved(o.id)}});save();const y=scrollY;render();window.scrollTo(0,y);if(n)toast(`${n} ${plural(n,'palabra guardada','palabras guardadas')}.`);break}
    case 'bi':S.bi=!S.bi;R.open.clear();save();{const y=scrollY;render();window.scrollTo(0,y)}break;
    case 'ptr':{const p=+b.dataset.p,el=b.closest('.para');const open=!el.classList.contains('open');el.classList.toggle('open',open);if(open)R.open.add(p);else R.open.delete(p);
      b.classList.toggle('on',open);b.innerHTML=I.lang+(open?'Ocultar':'Traducir');break}
    case 'psay':speak(R.st.paras[+b.dataset.p].map(s=>s.nl).join(' '));break;
    case 'psayslow':speak(R.st.paras[+b.dataset.p].map(s=>s.nl).join(' '),true);break;
    case 'sayall':speak(R.st.sents.map(s=>s.nl).join(' '));break;
    case 'tf':{const i=+b.dataset.i;if(R.ans[i]!==undefined)break;R.ans[i]=b.dataset.v==='1';const q=document.getElementById('quiz');if(q)q.innerHTML=quizHTML();break}
    case 'finish':stopSpeech();finishStory();break;
    /* resultados */
    case 'reskeys':{const st=RES.st;let n=0;st.k.forEach(k=>{if(addWord(entryFromKey(st,k)))n++});save();render();if(n)toast(`${n} ${plural(n,'palabra guardada','palabras guardadas')}.`);break}
    /* repaso */
    case 'quit':dialog('¿Salir del repaso?','Lo que ya has respondido cuenta para tus palabras, pero no sumarás la XP del repaso.','leave','Salir',false);break;
    case 'leave':modal=null;save();Q=null;view='home';render();break;
    case 'pick':{if(Q.checked)break;Q.sel=+v;const e=cur();if(e.t==='cloze')speak(e.opts[Q.sel]);render();break}
    case 'check':if(canCheck())doCheck(false);break;
    case 'dunno':doCheck(true);break;
    case 'reveal':Q.revealed=true;render();break;
    case 'flash':{const e=cur(),ok=v==='1';grade(e.w.id,ok);S.answered++;if(ok)S.correct++;if(!e.counted){e.counted=true;Q.firstTotal++;if(ok)Q.firstOk++}
      if(!ok&&!e.retry&&Q.requeued<4){const c=e.mk();c.retry=true;c.counted=true;Q.queue.push(c);Q.requeued++}next();break}
    case 'next':next();break;
  }});
let PENDING=null,DEL=null;
document.addEventListener('change',ev=>{
  if(ev.target.id==='devvoice'){S.devVoice=ev.target.value;save();speak('Goedemorgen! Hoe gaat het?')}
  if(ev.target.hasAttribute&&ev.target.hasAttribute('data-addtext')){readTextFile(ev.target);return}
  if(ev.target.id==='imp'&&ev.target.files&&ev.target.files[0]){const f=ev.target.files[0];const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result);if(d&&d.tipo==='texto'){importText(d);return}const st=d&&d.estado;if(!st||typeof st!=='object'||typeof st.words!=='object')throw 0;PENDING=st;
      dialog('¿Cargar esta copia?',`Tiene ${Object.keys(st.words).length} palabras guardadas y ${Object.keys(st.stories||{}).length} textos empezados. Sustituirá el progreso de este dispositivo.`,'doimport','Cargar',false)}catch(e){toast('Ese archivo no es una copia de Leesweg.')}};r.readAsText(f);ev.target.value=''}});
function updCheck(){const c=document.getElementById('checkbtn');if(c&&Q)c.disabled=!canCheck()}
document.addEventListener('input',ev=>{
  if(ev.target.id==='ans'&&Q){Q.input=ev.target.value;updCheck()}
  if(ev.target.id==='q'){query=ev.target.value;openWord=null;fillWords()}
});
document.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'){if(modal){modal=null;render();return}if(R&&R.sel){closeSheet();return}}
  if(modal)return;
  if(view==='results'&&ev.key==='Enter'){ev.preventDefault();view='home';RES=null;render();return}
  if(view!=='review')return;const e=cur();
  if(ev.key==='Enter'&&!ev.shiftKey){ev.preventDefault();if(Q.checked)next();else if(e.t==='flash'){if(!Q.revealed){Q.revealed=true;render()}}else if(canCheck())doCheck(false);return}
  if(e.opts&&!Q.checked&&ev.target.id!=='ans'&&/^[1-4]$/.test(ev.key)&&+ev.key<=e.opts.length){Q.sel=+ev.key-1;render()}});
document.addEventListener('keydown',ev=>{if((ev.key==='Enter'||ev.key===' ')&&ev.target.classList&&ev.target.classList.contains('tw')){ev.preventDefault();ev.target.click()}},true);
window.addEventListener('scroll',()=>{if(view==='reader')updProg()},{passive:true});
if(canSpeak){try{loadVoices();speechSynthesis.addEventListener('voiceschanged',loadVoices)}catch(e){}}
render();
loadAdded();
startOffline();
