export const PAGES = {"index":"Startseite","ueber-probe":"Über ProBe","unterstuetzung":"Unterstützung","team":"Team","netzwerk":"Netzwerk","aktuelles":"Aktuelles","downloads":"Materialien","kontakt":"Kontakt","impressum":"Impressum","datenschutz":"Datenschutz"};

export const PALETTE = [["","Standard"],["#012639","Dunkelblau"],["#126d65","Petrol"],["#15958b","Türkis"],["#193b58","Blau"],["#222222","Anthrazit"],["#ffffff","Weiß"],["#f5faf8","Mint"],["#e5f4f0","Hellpetrol"],["#f6f3eb","Sand"]];

export const LAYOUTS = [['auto', 'Gleichmäßig'], ['grid', 'Raster'], ['feature', 'Hauptmotiv links'], ['reverse', 'Hauptmotiv rechts']];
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
  edits.forEach(item => all.set(item.id, item));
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
