export const PAGES = {"index":"Startseite","ueber-probe":"Über ProBe","unterstuetzung":"Unterstützung","team":"Team","netzwerk":"Netzwerk","aktuelles":"Aktuelles","downloads":"Materialien","kontakt":"Kontakt","impressum":"Impressum","datenschutz":"Datenschutz"};

export const PALETTE = [["","Standard"],["#012639","Dunkelblau"],["#126d65","Petrol"],["#15958b","Türkis"],["#193b58","Blau"],["#222222","Anthrazit"],["#ffffff","Weiß"],["#f5faf8","Mint"],["#e5f4f0","Hellpetrol"],["#f6f3eb","Sand"]];

export const LAYOUTS = [['auto', 'Gleichmäßig'], ['grid', 'Raster'], ['feature', 'Hauptmotiv links'], ['reverse', 'Hauptmotiv rechts']];
export const LANGUAGES = {de:'Deutsch',en:'English',ar:'العربية',ru:'Русский',tr:'Türkçe',uk:'Українська',vi:'Tiếng Việt'};
export const FOREIGN_LANGUAGES = Object.keys(LANGUAGES).filter(lang=>lang!=='de');
export const TEXT_FIELDS = ['parts','label','title','teaser','content','contentParts','buttonText','eventPlace','category'];
const FIELD_LIMITS = {label:130,title:220,teaser:650,content:30000,buttonText:100,eventPlace:250,category:80};
export const RUBRICS = ['Neues', 'Veranstaltungen', 'Einblicke'];
const COMPONENTS = ['group','text','heading','media','button','quote','video','download','rule','space','feed'];
const SLUG = /^[a-zA-Z0-9][a-zA-Z0-9_/-]{0,89}$/;
const CLASSES = ['probe-hero-accent','hero-stop','hero-lead-long','hero-lead-short','section-number','photo-caption-label'];
const TONES = new Set(PALETTE.map(([color]) => color));
export const blank = () => ({ schema: 1, pages: {}, news: [] });
export const pageState = () => ({ anchors: {}, sections: [], hidden: [], order: [] });
export const id = () => crypto.randomUUID();
const str = (v, max = 500) => typeof v === 'string' ? v.slice(0, max) : '';
const choice = (v, options, fallback = '') => options.includes(v) ? v : fallback;
const options = (v, values, fallback) => values.includes(v) ? v : fallback;
const list = (v, max) => Array.isArray(v) ? v.slice(0, max) : [];

export function safeUrl(input, kind = 'link') {
  const value = str(input, 1500).trim();
  if (!value || /[\s<>"\\\u0000-\u001f\u007f]/.test(value) || value.startsWith('//')) return '';
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      return url.hostname && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }
  if (kind === 'link' && /^(mailto:[^@?]+@[^@?]+|tel:\+?[0-9()-]+)(\?[^#]*)?$/i.test(value)) return value;
  if (/^\/api\/probe-cms\?(?:studio=media&)?media=[a-f0-9-]{36}\.(?:png|jpg|webp|gif)$/i.test(value)) return kind === 'media' ? value : '';
  if (/^\/?assets\/(?:[a-z0-9_%-]+\/)*[a-z0-9_.%-]+$/i.test(value) && !/%(?:2e|2f|5c)/i.test(value)) return value;
  if (/^\/?[a-z0-9_%.-]+\.(?:png|jpe?g|webp|gif|svg)$/i.test(value) && !value.includes('..')) return value;
  if (kind === 'link' && /^\/?uploads\/[a-z0-9_.-]+\.pdf$/i.test(value) && !value.includes('..')) return value;
  if (kind === 'media') return '';
  if (/^(?:\/(?:[a-z0-9-]+(?:\.html|\/)?)?|[a-z0-9-]+\.html)?(?:[?#][^<>]*)?$/i.test(value)) return value;
  return '';
}

export function cleanParts(value) {
  let remaining = 12000;
  return list(value, 400).flatMap(part => {
    const text = str(part?.text, Math.min(3000, remaining));
    remaining -= text.length;
    return text ? [{
      text, b: part.b === true, i: part.i === true, u: part.u === true,
      fg: TONES.has(part.fg) ? part.fg : '', bg: TONES.has(part.bg) ? part.bg : '',
      size: options(part.size, [0.8, 1, 1.15, 1.35], null),
      href: safeUrl(part.href), class: choice(part.class, CLASSES)
    }] : [];
  });
}

function cleanField(field,value){
  if(field==='parts'||field==='contentParts') return Array.isArray(value)?cleanParts(value):undefined;
  return typeof value==='string'?str(value,FIELD_LIMITS[field]||500):undefined;
}
export function textSignature(value){
  const text=Array.isArray(value)?value.map(part=>part.text||'').join(''):String(value??'');
  let hash=2166136261;
  for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
  return text.length.toString(36)+'-'+(hash>>>0).toString(36);
}
export function cleanTranslations(input){
  const translations={};
  for(const lang of FOREIGN_LANGUAGES){
    const row=input?.[lang];if(!row||typeof row!=='object')continue;
    const out={};
    for(const field of TEXT_FIELDS){
      const value=cleanField(field,row[field]);
      if(value!==undefined)out[field]=value;
    }
    const meta={};
    for(const field of TEXT_FIELDS){
      const entry=row.meta?.[field];
      if(entry&&typeof entry.source==='string'&&/^[a-z0-9-]{1,40}$/.test(entry.source))meta[field]={source:entry.source,manual:entry.manual===true};
    }
    if(Object.keys(meta).length)out.meta=meta;
    if(Object.keys(out).length)translations[lang]=out;
  }
  return translations;
}
export function readText(target,field,lang='de',fallback=true){
  if(!target)return undefined;
  if(lang==='de')return target[field];
  const value=target.translations?.[lang]?.[field];
  return value!==undefined?value:fallback?target[field]:undefined;
}
export function writeText(target,field,value,lang='de',manual=true){
  const cleaned=cleanField(field,value);
  if(cleaned===undefined||!Object.hasOwn(LANGUAGES,lang))return;
  if(lang==='de'){target[field]=cleaned;return;}
  const translations=target.translations||={};
  const row=translations[lang]||={};
  row[field]=cleaned;
  (row.meta||={})[field]={source:textSignature(target[field]),manual};
}
export function localizedNews(item,lang){
  if(lang==='de')return item;
  const result={...item};
  for(const field of TEXT_FIELDS){
    const translated=readText(item,field,lang,false);
    if(translated!==undefined)result[field]=translated;
  }
  if(result.translations?.[lang]?.content!==undefined&&result.translations[lang].contentParts===undefined)delete result.contentParts;
  return result;
}
function cleanStyle(value) {
  return {
    fg: TONES.has(value?.fg) ? value.fg : '', bg: TONES.has(value?.bg) ? value.bg : '',
    align: choice(value?.align, ['left','center','right']),
    padding: choice(value?.padding, ['compact','generous']),
    margin: choice(value?.margin, ['compact','generous']),
    layout: choice(value?.layout, ['stack','stack-image','columns'])
  };
}

export function cleanGallery(value) {
  return {
    layout: choice(value?.layout, LAYOUTS.map(([key]) => key), 'auto'),
    images: list(value?.images, 4).flatMap(pic => {
      const src = safeUrl(pic?.src, 'media');
      return src ? [{ id: SLUG.test(pic?.id || '') ? pic.id : id(), src, alt: str(pic.alt, 300),
        source: str(pic.source), x: options(pic.x, [0,25,50,75,100], 50),
        y: options(pic.y, [0,25,50,75,100], 50), zoom: options(pic.zoom, [1,1.15,1.3,1.5], 1) }] : [];
    }),
    side: choice(value?.side, ['left','right']), width: choice(value?.width, ['compact','wide'])
  };
}

function cleanComponent(entry, depth = 0) {
  if (!entry || !SLUG.test(entry.id || '') || !COMPONENTS.includes(entry.type) || depth > 3) return [];
  return [{
    translations: cleanTranslations(entry.translations),
    id: entry.id, type: entry.type, label: str(entry.label, 130), href: safeUrl(entry.href),
    parts: cleanParts(entry.parts), tag: choice(entry.tag, ['h1','h2','h3','h4','p','ul','ol']),
    style: cleanStyle(entry.style), gallery: cleanGallery(entry.gallery),
    columns: options(entry.columns, [1,2,3], 1), rubric: choice(entry.rubric, RUBRICS),
    variant: choice(entry.variant,['quiet','coral'], 'coral'),
    children: list(entry.children, 18).flatMap(child => cleanComponent(child, depth + 1))
  }];
}

function newsRecord(value) {
  const rubric = choice(value?.rubric, RUBRICS);
  if (!rubric || !/^[a-z0-9_-]{1,80}$/.test(value.id || '')) return [];
  const gallery = cleanGallery({ images: value.images, layout: value.imageLayout });
  return [{
    translations: cleanTranslations(value.translations),
    id: value.id, rubric, category: str(value.category, 80) || rubric,
    title: str(value.title, 220), teaser: str(value.teaser, 650), content: str(value.content, 30000),
    ...(Array.isArray(value.contentParts) ? { contentParts: cleanParts(value.contentParts) } : {}),
    textColor: TONES.has(value.textColor) ? value.textColor : '',
    backgroundColor: TONES.has(value.backgroundColor) ? value.backgroundColor : '',
    images: gallery.images, imageLayout: gallery.layout, image: gallery.images[0]?.src || '',
    date: /^\d{4}-\d{2}-\d{2}$/.test(value.date || '') ? value.date : new Date().toISOString().slice(0,10),
    eventDate: /^\d{4}-\d{2}-\d{2}$/.test(value.eventDate || '') ? value.eventDate : '',
    eventTime: str(value.eventTime, 100), eventPlace: str(value.eventPlace, 250),
    buttonText: str(value.buttonText, 100), buttonHref: safeUrl(value.buttonHref),
    visible: value.visible !== false
  }];
}

export function normalizeStudio(input) {
  const doc = blank();
  for (const key of Object.keys(PAGES)) {
    const raw = input?.pages?.[key];
    if (!raw) continue;
    const page = pageState();
    for (const [anchor, patch] of Object.entries(raw.anchors || {}).slice(0, 240)) {
      if (!SLUG.test(anchor) || !patch || typeof patch !== 'object') continue;
      page.anchors[anchor] = {
        translations: cleanTranslations(patch.translations),
        ...(Array.isArray(patch.parts) ? { parts: cleanParts(patch.parts) } : {}),
        ...(patch.gallery ? { gallery: cleanGallery(patch.gallery) } : {}),
        ...(patch.style ? { style: cleanStyle(patch.style) } : {}),
        ...(typeof patch.href === 'string' ? { href: safeUrl(patch.href) } : {}),
        ...(typeof patch.label === 'string' ? { label: str(patch.label, 130) } : {}),
        ...(patch.variant ? { variant: choice(patch.variant, ['quiet','coral'], 'coral') } : {}),
        ...(patch.tag ? { tag: choice(patch.tag, ['h1','h2','h3','h4','p','ul','ol']) } : {}),
        ...(Array.isArray(patch.children) ? { children: patch.children.slice(0, 22).flatMap(item => cleanComponent(item)) } : {})
      };
    }
    page.sections = list(raw.sections, 45).flatMap(item => cleanComponent(item));
    page.hidden = [...new Set(list(raw.hidden, 80).filter(key => typeof key === 'string' && SLUG.test(key)))];
    page.order = [...new Set(list(raw.order, 100).filter(key => typeof key === 'string' && SLUG.test(key)))];
    doc.pages[key] = page;
  }
  doc.news = list(input?.news, 120).flatMap(newsRecord);
  return doc;
}

export function mergeNews(base, edits) {
  const all = new Map((base || []).map(item => [item.id, item]));
  edits.forEach(item => {const old=all.get(item.id);const translations={};for(const lang of FOREIGN_LANGUAGES){const before=old?.translations?.[lang],after=item.translations?.[lang];if(before||after)translations[lang]={...before,...after,meta:{...before?.meta,...after?.meta}};}all.set(item.id,{...old,...item,translations});});
  return [...all.values()];
}

export function createHistory(initial) {
  let value = structuredClone(initial);
  const past = [], future = [];
  return {
    get value() { return value; },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    change(edit, group = false) {
      if (!group || !past.length || future.length) {
        past.push(structuredClone(value));
        if (past.length > 60) past.shift();
      }
      future.length = 0;
      edit(value);
    },
    undo() { if (past.length) { future.push(value); value = past.pop(); } },
    redo() { if (future.length) { past.push(value); value = future.pop(); } }
  };
}

export function translationJobs(doc,baseNews=[],includeManual=false){
  const jobs=[];
  function collect(target,fields,scope,original){
    for(const field of fields){
      const value=target[field];
      const plain=Array.isArray(value)?value.map(part=>part.text).join(''):String(value??'');
      if(!plain.trim())continue;
      if(original&&Object.hasOwn(original,field)&&textSignature(original[field])===textSignature(value))continue;
      const source=textSignature(value);
      for(const lang of FOREIGN_LANGUAGES){
        const row=target.translations?.[lang],meta=row?.meta?.[field];
        if(row?.[field]!==undefined&&meta?.source===source)continue;
        if(meta?.manual&&!includeManual)continue;
        jobs.push({id:scope+'/'+field+'/'+lang,lang,field,source,value,target,manual:meta?.manual===true});
      }
    }
  }
  function visit(component,scope){
    collect(component,['parts','label'],scope+'/'+component.id);
    for(const child of component.children||[])visit(child,scope+'/'+component.id);
  }
  for(const [page,config] of Object.entries(doc.pages||{})){
    for(const [key,anchor] of Object.entries(config.anchors||{})){
      collect(anchor,['parts','label'],page+'/'+key);
      for(const child of anchor.children||[])visit(child,page+'/'+key);
    }
    for(const child of config.sections||[])visit(child,page);
  }
  for(const item of doc.news||[]){
    const original=baseNews.find(row=>row.id===item.id);
    collect(item,['title','teaser',item.contentParts?.length?'contentParts':'content','buttonText','eventPlace','category'],'news/'+item.id,original);
  }
  return jobs;
}
