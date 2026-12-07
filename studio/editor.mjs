import { PAGES, PALETTE, LAYOUTS, RUBRICS, pageState, blank, id, safeUrl, cleanGallery, createHistory, mergeNews, LANGUAGES, FOREIGN_LANGUAGES, readText, writeText, translationJobs, textSignature } from './model.mjs';

const $ = name => document.getElementById(name);
const url = new URL(location.href);
const published = url.searchParams.get('preview') === 'published';
const live = ['probe-sachsen-anhalt.de','www.probe-sachsen-anhalt.de','probe-lsa.netlify.app','main--probe-lsa.netlify.app'].includes(location.hostname);
let page = Object.hasOwn(PAGES, url.searchParams.get('page')) ? url.searchParams.get('page') : 'index';
let language=Object.hasOwn(LANGUAGES,url.searchParams.get('lang'))?url.searchParams.get('lang'):'de';
let preview = published, canvas, baseNews = [], history = createHistory(blank()), etag = null;
let active = '', selected = null, selection, textKey = '', textTime = 0;
let savedRevision = 0, revision = 0, saveTimer, saving, conflict = false, pendingNavigation, noticeTimer;
let tab = 'Inhalte', uploads;
const recoveryKey = 'probe-visual-studio-recovery';
const MIME = 'application/x-probe-studio';

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function button(label, fn, cls) {
  const node = el('button', label, cls);
  node.type = 'button';
  node.addEventListener('click', fn);
  return node;
}

function control(label, choices, value, update) {
  const node = el('select');
  node.setAttribute('aria-label', label);
  for (const [key, caption] of choices) {
    const option = el('option', caption);
    option.value = key;
    node.append(option);
  }
  node.value = value;
  node.addEventListener('change', () => update(node.value));
  return node;
}

function field(label, value, type = 'text') {
  const wrap = el('label', label, 'field');
  const input = el(type === 'textarea' ? 'textarea' : 'input');
  if (type !== 'textarea') input.type = type;
  if (type === 'checkbox') input.checked = value;
  else if (type !== 'file') input.value = value || '';
  wrap.append(input);
  return { wrap, input };
}

function row(...children) {
  const wrap = el('div', undefined, 'row');
  wrap.append(...children);
  return wrap;
}

function toast(message) {
  $('notice').textContent = message;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 2900);
}

async function api(query = '', options) {
  const response = await fetch('/api/probe-cms' + query, { cache: 'no-store', ...options });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || 'Der CMS-Dienst antwortet gerade nicht.'), { status: response.status });
  return result;
}

const json = (body) => ({ method:'POST', headers: { 'content-type':'application/json' }, body: JSON.stringify(body) });
const state = () => history.value.pages[page] || pageState();
const writable = doc => doc.pages[page] ||= pageState();

function search(items, key) {
  for (const item of items) {
    if (item.id === key) return { item, siblings: items };
    const nested = search(item.children || [], key);
    if (nested) return nested;
  }
  return null;
}

function find(config, key) {
  const fromSections = search(config.sections, key);
  if (fromSections) return fromSections;
  for (const slot of Object.values(config.anchors)) {
    const found = search(slot.children || [], key);
    if (found) return found;
  }
  return null;
}

function writableTarget(doc, key) {
  const config = writable(doc);
  return find(config, key)?.item || (config.anchors[key] ||= {});
}

function setStatus(text) {
  $('status').textContent = text;
  $('publish').disabled = Boolean(conflict || saving || savedRevision !== revision || !etag);
}

function preserveLocal() {
  try {
    // Per-tab recovery keeps competing sessions from replacing each other's copy.
    sessionStorage.setItem(recoveryKey, JSON.stringify({ etag, document: history.value }));
  } catch {
    setStatus('Lokale Sicherung voll · Entwurf speichern');
  }
}

function changed({ redraw = true, save = true } = {}) {
  revision++;
  preserveLocal();
  if (redraw) render();
  historyButtons();
  if (!conflict) setStatus('Änderungen werden gesichert …');
  if (save && !conflict) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 1100);
  }
}

function mutate(update, options) {
  textKey = '';
  history.change(update);
  changed(options);
}

function historyButtons() {
  $('undo').disabled = !history.canUndo;
  $('redo').disabled = !history.canRedo;
}

async function saveNow() {
  if (conflict || published) return false;
  if (saving) {
    try { await saving; } catch { return false; }
    return revision === savedRevision || saveNow();
  }
  if (savedRevision === revision && etag) return true;
  clearTimeout(saveTimer);
  const started = revision;
  $('save').disabled = true;
  const previous = etag;
  saving = api('?studio=save', json({ document: history.value, etag }));
  setStatus('Wird gespeichert …');
  let okay = false;
  try {
    const result = await saving;
    etag = result.etag;
    savedRevision = started;
    if (revision === started) {
      try { sessionStorage.removeItem(recoveryKey); } catch { /* Storage is optional after a server save. */ }
    } else preserveLocal();
    okay = true;
  } catch (error) {
    etag = previous;
    conflict = error.status === 409;
    if (conflict) {
      $('save').textContent = 'Konflikt lösen';
      setStatus('Speicherkonflikt · Sicherung in diesem Tab');
    } else setStatus(error.message + ' · Entwurf erneut speichern');
  } finally {
    saving = null;
    $('save').disabled = false;
    if (okay) setStatus(revision === started ? 'Entwurf gespeichert' : 'Weitere Änderungen stehen aus');
  }
  return okay;
}

function dialog(title, ...content) {
  $('dialog-title').textContent = title;
  $('dialog-body').replaceChildren(...content);
  if (!$('dialog').open) $('dialog').showModal();
}

function dismiss() {
  if ($('dialog').open) $('dialog').close();
}

function conflictDialog() {
  const download = button('Eigene Bearbeitung sichern', () => {
    const src = URL.createObjectURL(new Blob([JSON.stringify(history.value, null, 2)], { type:'application/json' }));
    const anchor = el('a');
    anchor.download = 'ProBe-Visual-Studio-Entwurf.json';
    anchor.href = src;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(src), 1000);
  });
  const reset = button('Serverstand öffnen', async () => {
    try {
      const result = await api('?studio=draft');
      sessionStorage.removeItem(recoveryKey);
      loadHistory(result);
      active = '';
      render();
      dismiss();
    } catch (error) { toast(error.message); }
  }, 'primary');
  dialog('Speicherkonflikt', el('p','Ein anderer Editor hat gespeichert. Sichere deine Bearbeitung als Datei, bevor du den aktuellen Serverstand öffnest.'), row(download, reset));
}

function loadHistory(result) {
  etag = result.etag;
  history = createHistory(result.document);
  conflict = false;
  revision = savedRevision = 0;
  $('save').textContent = 'Entwurf speichern';
  setStatus(etag ? 'Entwurf gespeichert' : 'Neuer Entwurf');
  historyButtons();
}

function navigate(name, target = new URL('/' + name + '.html', location.origin)) {
  if (!Object.hasOwn(PAGES, name)) return false;
  page = name;
  active = '';
  selected = null;
  selection = null;
  textKey = '';
  if (preview || target.searchParams.has('artikel')) pendingNavigation = { hash: target.hash, article: target.searchParams.get('artikel') };
  else pendingNavigation = { hash: target.hash };
  const path = new URL('/' + name + '.html', location.origin);
  path.searchParams.set('studio_canvas','1');
  path.searchParams.set('cms-preview','1');
  path.searchParams.set('lang',language);
  url.searchParams.set('lang',language);
  if (pendingNavigation.article) path.searchParams.set('artikel', pendingNavigation.article);
  $('pages').value = page;
  $('site').src = path;
  $('context').hidden = true;
  canvas = null;
  url.searchParams.set('page', page);
  window.history.replaceState(window.history.state, '', url);
  return true;
}

const bridge = {
  navigate,
  select(entry, text) {
    if (active !== entry?.key) textKey = '';
    active = entry?.key || '';
    selected = entry;
    selection = null;
    canvas.focus(active, text);
    toolbar();
  },
  text(key, parts) {
    const now = Date.now();
    const group = textKey === key && now - textTime < 850;
    history.change(doc => { writeText(writableTarget(doc,key),'parts',parts,language); }, group);
    textKey = key;
    textTime = now;
    changed({ redraw:false });
  },
  action(command) { if (command === 'event') recordDialog(); else openRecords(); },
  drop(command, entry) {
    if (command.startsWith('move:')) placeMove(command.slice(5), entry);
    else insert(command, entry);
  },
  leavePreview() { if (preview && !published) window.history.back(); },
  history(redo) {
    if (!(redo ? history.canRedo : history.canUndo)) return;
    textKey = '';
    history[redo ? 'redo' : 'undo']();
    changed();
  }
};

window.probeVisualStudio = {
  connect(source, adapter) {
    if (source !== $('site').contentWindow || adapter.page !== page) return;
    canvas = adapter;
    baseNews = adapter.doc.news || [];
    render();
    if (pendingNavigation?.hash) {
      const hash = pendingNavigation.hash.slice(1);
      source.requestAnimationFrame(() => source.document.getElementById(hash)?.scrollIntoView());
    }
    pendingNavigation = null;
    source.document.addEventListener('selectionchange', () => {
      const sel = source.getSelection();
      if (selected && sel.rangeCount && selected.element.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        selection = sel.getRangeAt(0).cloneRange();
      }
    });
  }
};

function render() {
  if (canvas) {
    canvas.rebuild(history.value, { edit: !preview, selected: active, bridge });
    selected = canvas.nodes.get(active);
  }
  selection = null;
  toolbar();
}

function openPreview(value) {
  preview = value;
  $('studio').classList.toggle('pure-preview', value);
  $('preview').setAttribute('aria-pressed', value);
  $('dock').hidden = value;
  if (value) $('notice').hidden = true;
  document.querySelector('.top').hidden = value;
  $('preview-language-bar').hidden = !value;
  render();
}

function changeTarget(key, update, options) {
  mutate(doc => update(writableTarget(doc,key)), options);
}

function palettes(label, value, apply) {
  dialog(label, row(...PALETTE.map(([color, name]) => {
    const swatch = button(name, () => { dismiss(); apply(color); }, 'swatch');
    swatch.style.setProperty('--swatch', color || '#ddd');
    swatch.setAttribute('aria-pressed', String(color === value));
    return swatch;
  })));
}

function format(command, value) {
  if (!selected || !canvas) return;
  const key = selected.key;
  const parts = canvas.format(key, command, value, selection);
  if (!parts) return;
  changeTarget(key, next => { writeText(next,'parts',parts,language); }, { redraw:false });
}

function blockStyle(entry) {
  const { key } = entry;
  const style = (entry.item || state().anchors[key])?.style || {};
  const update = (property, value) => changeTarget(key, target => { (target.style ||= {})[property] = value; });
  const responsive = entry.element.querySelector('.campaign-hero-grid,.about-hero-grid,.support-hero-grid,.team-hero-grid,.campaign-story-grid');
  const layout = responsive ? control('Abschnittslayout',
    [['','Originallayout'],['columns','Nebeneinander'],['stack','Text oben'],['stack-image','Bild oben']],
    style.layout || '', v => update('layout',v)) : null;
  dialog('Abschnitt gestalten',
    row(button('Hintergrund', () => palettes('Abschnittshintergrund',style.bg, v => update('bg',v))),
      button('Textfarbe', () => palettes('Textfarbe',style.fg, v => update('fg',v)))),
    row(control('Ausrichtung', [['','Ausrichtung'],['left','Links'],['center','Mittig'],['right','Rechts']], style.align || '', v => update('align',v)),
      control('Innenabstand', [['','Innenabstand'],['compact','Kompakt'],['generous','Großzügig']], style.padding || '', v => update('padding',v)),
      control('Außenabstand', [['','Außenabstand'],['compact','Kompakt'],['generous','Großzügig']], style.margin || '', v => update('margin',v))),
    ...(layout ? [row(layout)] : []));
}

function hrefForm(value, commit) {
  const href = field('Linkziel', value);
  href.input.placeholder = 'https://… oder interne Seite';
  const pages = row(...Object.entries(PAGES).map(([name,label]) => button(label, () => { href.input.value = '/' + name + '.html'; })));
  const save = button('Link übernehmen', () => {
    const target = safeUrl(href.input.value);
    if (href.input.value.trim() && !target) { toast('Diese Adresse kann nicht verwendet werden.'); return; }
    dismiss();
    commit(target);
  }, 'primary');
  return [href.wrap,pages,save];
}

function linkEditor(entry) {
  const key = entry.key;
  const target = entry.item || state().anchors[key] || {};
  const initialLabel=readText(target,'label',language,Boolean(entry.item)) ?? entry.element.textContent.trim();
  const label = field('Beschriftung', initialLabel);
  const current = target.href ?? entry.element.getAttribute('href');
  const variants = control('Buttonstil', [['coral','Korall'],['quiet','Textlink']], target.variant || 'coral', () => {});
  dialog('Button & Link', label.wrap, variants, ...hrefForm(current, href => {
    changeTarget(key, item => { if(label.input.value!==initialLabel)writeText(item,'label',label.input.value,language); Object.assign(item,{href,variant:variants.value}); });
  }));
}

function toolbar() {
  const host = $('context');
  host.replaceChildren();
  host.hidden = preview || !selected || !selected.element.isConnected;
  if (host.hidden) return;
  const entry = selected;
  const { key, type, element } = entry;
  const names = { text:'Text', heading:'Überschrift', quote:'Zitat', media:'Bilder', button:'Button', section:'Abschnitt', group:'Inhaltsgruppe', record:'CMS-Beitrag', events:'Veranstaltungen', video:'Video', download:'Download', rule:'Trennlinie', space:'Abstand', feed:'Dynamische Beiträge' };
  const tool = (label, fn) => {
    const control = button(label, fn);
    control.addEventListener('pointerdown', event => event.preventDefault());
    return control;
  };
  host.append(el('strong', names[type] || 'Auswahl'));
  if (['text','heading','quote'].includes(type)) {
    const originalParts = () => [...element.childNodes].length ? serializeText(element) : [];
    host.append(tool('Fett', () => format('b')),tool('Kursiv', () => format('i')),tool('Unterstrichen', () => format('u')),
      tool('Textfarbe', () => palettes('Textfarbe', '', v => format('fg',v))),
      tool('Hervorheben', () => palettes('Texthintergrund', '', v => format('bg',v))),
      tool('Link', () => dialog('Text verlinken', ...hrefForm('', href => format('href',href)))),
      tool('Zurücksetzen', () => format('reset')));
    host.append(control('Schriftgröße',[['0','Schriftgröße'],['0.8','Klein'],['1','Normal'],['1.15','Groß'],['1.35','Sehr groß']], '0', v => { if (Number(v)) format('size',Number(v)); }),
      control('Textart', [['h1','Überschrift 1'],['h2','Überschrift 2'],['h3','Überschrift 3'],['h4','Überschrift 4'],['p','Absatz'],['ul','Aufzählung'],['ol','Nummerierung']], element.localName,
        tag => changeTarget(key, target => { if(readText(target,'parts',language,false)===undefined)writeText(target,'parts',originalParts(),language); target.tag = tag; })),
      control('Textausrichtung', [['','Ausrichtung'],['left','Links'],['center','Mittig'],['right','Rechts']], (entry.item || state().anchors[key])?.style?.align || '',
        value => changeTarget(key, target => { (target.style ||= {}).align = value; })));
    if (!element.isContentEditable) host.append(tool('Text bearbeiten', () => bridge.select(entry, true)));
  }
  if (type === 'media') {
    const gallery = entry.item?.gallery || state().anchors[key]?.gallery || entry.originalModel;
    host.append(tool('Motive & Collage', () => openGallery(entry)));
    if (gallery?.images.length) host.append(tool('Motiv austauschen', () => openGallery(entry,'replace')));
    if ((gallery?.images.length || 0) < 4) host.append(tool('＋ Motiv', () => openGallery(entry,'add')));
  }
  if (['button','download','video'].includes(type)) host.append(tool('Beschriftung & Link', () => linkEditor(entry)));
  if (['section','group','feed','space','rule'].includes(type)) host.append(tool('Gestalten', () => blockStyle(entry)));
  if (type === 'group') host.append(control('Spalten', [['1','1 Spalte'],['2','2 Spalten'],['3','3 Spalten']], String(entry.item.columns), value => changeTarget(key, item => { item.columns = Number(value); })));
  if (type === 'record') host.append(tool('Beitrag bearbeiten', () => recordDialog(entry.item)));
  if (type === 'events') host.append(tool('Veranstaltung erstellen', () => recordDialog()),tool('Beiträge verwalten',openRecords));
  if (entry.item && !['record','events'].includes(type)) {
    host.append(tool('↑', () => move(entry, -1)), tool('↓', () => move(entry, 1)),
      tool('Verschieben', () => moveMenu(entry)), tool('Duplizieren', () => duplicate(entry)),
      tool('Entfernen', () => remove(entry)));
    const handle = tool('Ziehen', () => moveMenu(entry));
    handle.draggable = true;
    handle.addEventListener('dragstart', event => event.dataTransfer.setData(MIME, 'move:' + key));
    host.append(handle);
  }
  if (type === 'section') host.append(tool('↑', () => move(entry,-1)),tool('↓', () => move(entry,1)),
    tool('Duplizieren', () => duplicateOriginal(entry)),
    tool('Original wiederherstellen', () => restoreOriginal(key)),
    tool('Ausblenden', () => remove(entry)));
  if (!entry.item && type === 'button') host.append(
    tool('Button verschieben', () => moveOriginalButton(entry)),
    tool('Button ausblenden', () => remove(entry)));
  if (!entry.item && ['text','media','button'].includes(type) && state().anchors[key]) {
    host.append(tool('Original', () => mutate(doc => { delete writable(doc).anchors[key]; })));
  }
  host.append(tool('Auswahl schließen', () => bridge.select(null,false)));
  host.lastChild.classList.add('close-selection');
}

// The range serializer runs in the document that owns the editable content.
function serializeText(element) {
  const entry = canvas.nodes.get(element.dataset.vsPick);
  return entry ? canvas.read(entry.key) : [];
}

const samplePhotos = [["/assets/probe-2026/feierabend.webp","Pflegekraft nach Feierabend"],["/assets/probe-2026/beratungsgespraech-buero.webp","Beratung im Büro"],["/assets/probe-2026/mobilitaet-park.webp","Begleitung im Park"],["/assets/probe-2026/altenpflege-garten.webp","Pflegealltag"],["/assets/probe-2026/regionen-magdeburg.webp","Projektregionen"]];

async function mediaItems() {
  if (!uploads) uploads = (await api('?studio=media')).images;
  return [...samplePhotos, ...uploads.map((src,i) => [src,'Upload ' + (i+1)])];
}

function galleryEditor(initial, commit, goBack, initialIndex = 0, immediate = '') {
  const model = cleanGallery(initial);
  let index = Math.min(initialIndex,Math.max(0,model.images.length-1)), library = false, mediaList = [], libraryError = '';
  let uploadInput;
  function show() {
    const rack = el('div', undefined, 'rack');
    model.images.forEach((pic, i) => {
      const tile = button('Motiv ' + (i + 1), () => { index = i; library = false; show(); });
      tile.prepend(photo(pic.src, pic.alt));
      tile.setAttribute('aria-pressed',String(i === index));
      tile.draggable = true;
      tile.addEventListener('dragstart', event => event.dataTransfer.setData('text/plain', String(i)));
      tile.addEventListener('dragover', event => event.preventDefault());
      tile.addEventListener('drop', event => {
        event.preventDefault();
        const from = Number(event.dataTransfer.getData('text/plain'));
        if (!Number.isInteger(from) || from < 0 || from >= model.images.length || from === i) return;
        const [item] = model.images.splice(from,1);
        model.images.splice(i,0,item);
        index = i;
        show();
      });
      rack.append(tile);
    });
    let replacing = false;
    const pick = async replace => {
      replacing = replace;
      library = true;
      showLibrary(replacing);
    };
    const tools = row();
    if (model.images.length < 4) tools.append(button('＋ Motiv hinzufügen', () => pick(false)));
    const pic = model.images[index];
    const attributes = el('div');
    if (pic) {
      tools.append(button('Motiv austauschen', () => pick(true)),
        button('← Motiv', () => reorder(-1)), button('Motiv →', () => reorder(1)),
        button('Motiv entfernen', () => { model.images.splice(index,1); index = Math.max(0,index-1); show(); }));
      const alt = field('Alternativtext',pic.alt), source = field('Bildquelle',pic.source);
      alt.input.oninput = () => { pic.alt = alt.input.value; };
      source.input.oninput = () => { pic.source = source.input.value; };
      attributes.append(row(alt.wrap,source.wrap),
        row(control('Ausschnitt horizontal',[[0,'Links'],[25,'Links mittig'],[50,'Horizontal mittig'],[75,'Rechts mittig'],[100,'Rechts']], pic.x ?? 50, v => { pic.x = Number(v); }),
          control('Ausschnitt vertikal',[[0,'Oben'],[25,'Oben mittig'],[50,'Vertikal mittig'],[75,'Unten mittig'],[100,'Unten']], pic.y ?? 50, v => { pic.y = Number(v); }),
          control('Zoom',[[1,'Originalgröße'],[1.15,'115 %'],[1.3,'130 %'],[1.5,'150 %']],pic.zoom ?? 1, v => { pic.zoom = Number(v); })));
    }
    const layouts = el('div',undefined,'layouts');
    for (const [mode, label] of LAYOUTS) {
      const control = button(label, () => { model.layout = mode; show(); });
      control.setAttribute('aria-pressed',String(model.layout === mode));
      const icon = el('span',undefined,'layout-icon ' + mode);
      const count = Math.max(1, model.images.length);
      icon.style.setProperty('--motifs',count);
      for (let i=0; i<count; i++) icon.append(el('span'));
      control.prepend(icon);
      layouts.append(control);
    }
    const save = button('Collage übernehmen', () => { dismiss(); commit(model); }, 'primary');
    const positioning = row(
      control('Bildseite',[['','Originalposition'],['left','Bild links'],['right','Bild rechts']],model.side,v => { model.side = v; }),
      control('Bildbreite',[['','Originalbreite'],['compact','Kompakte Breite'],['wide','Volle Breite']],model.width,v => { model.width = v; })
    );
    dialog('Motive & Collage', rack, tools, attributes, layouts, positioning, row(save, ...(goBack ? [button('Zurück',goBack)] : [])));
  }
  function reorder(direction) {
    const target = index + direction;
    if (target < 0 || target >= model.images.length) return;
    [model.images[index],model.images[target]] = [model.images[target],model.images[index]];
    index = target;
    show();
  }
  function pickPhoto(src, alt, replace) {
    if (!safeUrl(src,'media')) return;
    const item = { id: id(), src, alt, source:'', x:50, y:50, zoom:1 };
    if (replace) model.images[index] = item;
    else { model.images.push(item); index = model.images.length - 1; }
    library = false;
    show();
  }
  async function showLibrary(replace, load = true) {
    if (load) {
      dialog('Mediathek', el('p','Mediathek wird geladen …'), button('Zurück', () => { library=false; show(); }));
      try { mediaList = await mediaItems(); }
      catch (error) { mediaList = samplePhotos; libraryError = error.message; }
      if (!library || !$('dialog').open) return;
    }
    const grid = el('div',undefined,'media-library');
    for (const [src,label] of mediaList) {
      const tile = button(label, () => pickPhoto(src,label,replace));
      tile.prepend(photo(src,''));
      grid.append(tile);
    }
    uploadInput = field('Bild hochladen', '', 'file');
    uploadInput.input.accept = 'image/jpeg,image/png,image/webp,image/gif';
    uploadInput.input.onchange = async () => {
      const file = uploadInput.input.files[0];
      if (!file) return;
      uploadInput.input.disabled = true;
      try {
        const { url } = await api('?studio=upload', { method:'POST', headers:{ 'content-type':file.type }, body:file });
        uploads?.push(url);
        if (library && $('dialog').open) pickPhoto(url, '', replace);
      } catch (error) { toast(error.message); uploadInput.input.disabled = false; }
    };
    const fromURL = field('Bildadresse', '');
    fromURL.input.placeholder = 'https://…';
    const useUrl = button('Bildadresse übernehmen', () => {
      if (!safeUrl(fromURL.input.value, 'media')) { toast('Gib eine gültige Bildadresse ein.'); return; }
      pickPhoto(safeUrl(fromURL.input.value,'media'),'',replace);
    });
    dialog('Mediathek', ...(libraryError ? [el('p',libraryError)] : []), uploadInput.wrap, grid, row(fromURL.wrap,useUrl), button('Zurück', () => { library=false; show(); }));
  }
  if (immediate) {
    library = true;
    showLibrary(immediate === 'replace');
  } else show();
}

function photo(src, alt) {
  const image = el('img');
  image.src = safeUrl(src,'media');
  image.alt = alt || '';
  image.loading = 'lazy';
  return image;
}

function openGallery(entry, immediate = '') {
  const model = entry.item?.gallery || state().anchors[entry.key]?.gallery || entry.originalModel;
  galleryEditor(model, gallery => changeTarget(entry.key, target => { target.gallery = gallery; }), null, entry.imageIndex, immediate);
}

const tiles = {
  Inhalte: [
    ['heading','T','Überschrift'],['text','≡','Textfeld'],['media','▧','Einzelbild'],['gallery','▦','Bildergalerie'],['button','↗','Button'],
    ['quote','❝','Zitat'],['video','▷','Video'],['download','↓','Download'],['rule','━','Trennlinie'],['space','↕','Abstand']
  ],
  Layouts: [
    ['one','▮','Einspaltig'],['two','▮▮','Zwei Spalten'],['three','▮▮▮','Drei Spalten'],['mediaLeft','▧ ≡','Bild links'],
    ['mediaRight','≡ ▧','Bild rechts'],['feature','▧','Hauptmotiv'],['collage','▦','Collage'],['cards','▤ ▤','Kartenraster'],['group','⊞','Inhaltsgruppe']
  ],
  Themen: [
    ['hero','♢','Hero'],['info','ⓘ','Information'],['support','✦','Unterstützung'],['contact','✉','Kontakt'],
    ['person','◉','Ansprechpartner'],['figures','#','Kennzahlen'],['news','≡','Neuigkeiten'],['events','▤','Veranstaltungen'],
    ['insights','▧','Einblicke'],['faq','?','FAQ'],['downloads','↓','Downloads'],['cta','↗','Call-to-Action']
  ],
  Design: [['background','◒','Hintergrund'],['design','✧','Farben & Abstände'],['restore','↶','Ausgeblendete Elemente']]
};
const definitions = new Map(Object.values(tiles).flat().map(tile => [tile[0],tile]));
const content = (type, text = '', options = {}) => ({ id:id(), type, parts:text ? [{ text }] : [], ...options });
const textBlock = (text = 'Hier schreiben …') => content('text',text);
const heading = (text = 'Neue Überschrift') => content('heading',text);
const imageBlock = (layout = 'auto') => content('media','',{ gallery: { layout, images:[] } });
const actionBlock = (label = 'Mehr erfahren', href = '/kontakt.html') => content('button','',{ label, href });
const group = (children, columns = 1, label = '') => content('group','',{ children, columns, label });

function itemFor(key) {
  const copy = () => [heading(),textBlock()];
  const dynamics = { news:'Neues', events:'Veranstaltungen', insights:'Einblicke' };
  const rubric = dynamics[key];
  if (rubric) return content('feed','',{ rubric, label: rubric });
  const layouts = {
    heading: heading, text:textBlock, media:imageBlock, gallery:() => imageBlock('grid'), button:actionBlock,
    quote:() => content('quote','Hier steht dein Zitat.'), video:() => content('video','',{ label:'Video ansehen', href:'' }),
    download:() => content('download','',{ label:'Datei herunterladen', href:'' }), rule:() => content('rule'), space:() => content('space'),
    one:() => group(copy()), two:() => group([group(copy()),group(copy())],2), three:() => group([textBlock(),textBlock(),textBlock()],3),
    mediaLeft:() => group([imageBlock(),group(copy())],2), mediaRight:() => group([group(copy()),imageBlock()],2),
    feature:() => group([imageBlock('feature')]), collage:() => group([imageBlock('grid')]),
    cards:() => group([group(copy()),group(copy()),group(copy())],3), group:() => group([textBlock()]),
    hero:() => group([group([heading('Willkommen bei ProBe'),textBlock('Wir begleiten dich auf deinem Weg.'),actionBlock()]),imageBlock('feature')],2),
    info:() => group([heading('Gut zu wissen'),textBlock()]), support:() => group([heading('Wir unterstützen dich'),textBlock(),actionBlock('Unterstützung entdecken','/unterstuetzung.html')]),
    contact:() => group([heading('Kontakt'),textBlock('Wir sind für dich da.'),actionBlock('Kontakt aufnehmen')]),
    person:() => group([imageBlock(),group([heading('Deine Ansprechperson'),textBlock(),actionBlock('Kontakt aufnehmen')])],2),
    figures:() => group([group([heading('Zahl'),textBlock('Beschreibung')]),group([heading('Zahl'),textBlock('Beschreibung')])],2),
    faq:() => group([heading('Häufige Fragen'),group([heading('Deine Frage'),textBlock('Hier steht die Antwort.')])]),
    downloads:() => group([heading('Downloads'),content('download','',{ label:'Datei herunterladen', href:'' })]),
    cta:() => group([heading('Wie können wir dir helfen?'),textBlock(),actionBlock('Kontakt aufnehmen')])
  };
  return layouts[key]?.();
}

function dock() {
  $('tiles').replaceChildren(...tiles[tab].map(([key,icon,label]) => {
    const tile = button(label, () => insert(key, selected), 'tile');
    tile.prepend(el('b',icon));
    tile.setAttribute('aria-label', label);
    if (tab !== 'Design') {
      tile.draggable = true;
      tile.addEventListener('dragstart', event => event.dataTransfer.setData(MIME,key));
    }
    return tile;
  }));
}

function locateSection(entry) {
  return entry?.element.closest('[data-studio-section]')?.dataset.studioSection || null;
}

function insert(key, entry) {
  if (!canvas || preview) return;
  if (key === 'restore') {
    const available = state().hidden.map(key => button(sectionName(key), () => { dismiss(); restoreOriginal(key); }));
    dialog('Ausgeblendete Elemente', available.length ? row(...available) : el('p','Alle Elemente sind sichtbar.'));
    return;
  }
  if (key === 'background' || key === 'design') {
    const section = canvas.nodes.get(locateSection(entry)) || entry || [...canvas.nodes.values()].find(e => e.type === 'section');
    if (!section) return;
    if (key === 'design') blockStyle(section);
    else palettes('Abschnittshintergrund', state().anchors[section.key]?.style?.bg, bg => changeTarget(section.key, target => { (target.style ||= {}).bg = bg; }));
    return;
  }
  const item = itemFor(key);
  if (!item) return;
  const section = locateSection(entry);
  active = item.id;
  mutate(doc => {
    const config = writable(doc);
    const found = entry && find(config, entry.key);
    if (found?.item.type === 'group') (found.item.children ||= []).push(item);
    else if (found && found.siblings !== config.sections) found.siblings.splice(found.siblings.indexOf(found.item)+1,0,item);
    else if (section && !['Layouts','Themen'].some(category => tiles[category].some(tile => tile[0] === key))) {
      const anchor = ['text','button'].includes(entry?.type) ? entry.key : section;
      const slot = config.anchors[anchor] ||= {};
      (slot.children ||= []).push(item);
    } else {
      config.sections.push(item);
      const after = section || (found && found.item.id);
      if (after) {
        config.order = order(config).filter(id => id !== item.id);
        config.order.splice(config.order.indexOf(after)+1,0,item.id);
      }
    }
  });
  const next = canvas.nodes.get(item.id);
  next?.element.scrollIntoView({ block:'nearest' });
  if (next && /^(text|heading|quote)$/.test(item.type)) bridge.select(next,true);
  toast(definitions.get(key)[2] + ' eingefügt');
}

function order(config) {
  const existing = [...canvas.nodes.values()].filter(entry => entry.type === 'section').map(entry => entry.key);
  return [...new Set([...config.order,...existing,...config.sections.map(item => item.id)])];
}

function sectionName(key) {
  const section = canvas?.nodes.get(key)?.element;
  return (section?.querySelector('h1,h2,h3')?.textContent || section?.textContent || key).trim().slice(0,70);
}

function move(entry, delta) {
  mutate(doc => {
    const config = writable(doc);
    const found = find(config,entry.key);
    if (found && found.siblings !== config.sections) {
      const from = found.siblings.indexOf(found.item), to = from + delta;
      if (to >= 0 && to < found.siblings.length) [found.siblings[from],found.siblings[to]] = [found.siblings[to],found.siblings[from]];
      return;
    }
    const sorted = order(config), from = sorted.indexOf(entry.key), to = from + delta;
    if (from >= 0 && to >= 0 && to < sorted.length) [sorted[from],sorted[to]] = [sorted[to],sorted[from]];
    config.order = sorted;
  });
}

function containsItem(item, key) {
  return item.id === key || (item.children || []).some(child => containsItem(child,key));
}

function placeMove(key, entry) {
  if (!entry || key === entry.key) return;
  const found = find(state(),key);
  if (!found || containsItem(found.item,entry.key)) return;
  const section = locateSection(entry);
  if (!section && !entry.item) return;
  active = key;
  mutate(doc => {
    const config = writable(doc);
    const source = find(config,key);
    const target = find(config,entry.key);
    source.siblings.splice(source.siblings.indexOf(source.item),1);
    config.order = config.order.filter(id => id !== key);
    if (target?.item.type === 'group') (target.item.children ||= []).push(source.item);
    else if (target && target.siblings !== config.sections) target.siblings.splice(target.siblings.indexOf(target.item)+1,0,source.item);
    else if (section) {
      const anchor = ['text','button'].includes(entry.type) ? entry.key : section;
      const slot = config.anchors[anchor] ||= {};
      (slot.children ||= []).push(source.item);
    }
  });
}

function moveMenu(entry) {
  const choices = [...canvas.nodes.values()].filter(next => !next.element.hidden && (
    next.type === 'section' || next.type === 'group' && next.item && !containsItem(entry.item,next.key)
  ));
  dialog('Baustein verschieben', row(...choices.map(target => button(target.type === 'section' ? sectionName(target.key) : (target.item.label || 'Inhaltsgruppe'), () => {
    dismiss();
    placeMove(entry.key,target);
    canvas.nodes.get(entry.key)?.element.scrollIntoView({ block:'nearest' });
  }))));
}

function moveOriginalButton(entry) {
  const destinations = [...canvas.nodes.values()].filter(next => !next.element.hidden && ['section','group'].includes(next.type));
  dialog('Button verschieben', row(...destinations.map(target => button(sectionName(target.key), () => {
    dismiss();
    const button = actionBlock(entry.element.textContent.trim(),entry.element.getAttribute('href') || '');
    button.variant = entry.element.matches('.inline-action,.quiet-link') ? 'quiet' : 'coral';
    active = button.id;
    mutate(doc => {
      const config = writable(doc);
      config.hidden.push(entry.key);
      const destination = find(config,target.key)?.item || (config.anchors[target.key] ||= {});
      (destination.children ||= []).push(button);
    });
    canvas.nodes.get(button.id)?.element.scrollIntoView({ block:'nearest' });
  }))));
}

function duplicate(entry) {
  const clone = structuredClone(entry.item);
  const assign = node => { node.id = id(); (node.children || []).forEach(assign); };
  assign(clone);
  active = clone.id;
  mutate(doc => {
    const config = writable(doc), found = find(config,entry.key);
    found.siblings.splice(found.siblings.indexOf(found.item)+1,0,clone);
    if (found.siblings === config.sections) {
      config.order = order(config).filter(name => name !== clone.id);
      config.order.splice(config.order.indexOf(entry.key)+1,0,clone.id);
    }
  });
}

function duplicateOriginal(entry) {
  const contents = [];
  for (const child of canvas.nodes.values()) {
    if (!entry.element.contains(child.element) || child === entry) continue;
    if (child.type === 'text') contents.push(content('text','',{ tag:child.element.localName, parts: canvas.read(child.key) }));
    if (child.type === 'media') contents.push(content('media','',{ gallery: state().anchors[child.key]?.gallery || child.originalModel }));
    if (child.type === 'button') contents.push(actionBlock(child.element.textContent.trim(),child.element.getAttribute('href') || ''));
  }
  if (!contents.length) return;
  const clone = group(contents);
  active = clone.id;
  mutate(doc => {
    const config = writable(doc);
    config.sections.push(clone);
    config.order = order(config).filter(key => key !== clone.id);
    config.order.splice(config.order.indexOf(entry.key)+1,0,clone.id);
  });
}

function remove(entry) {
  active = '';
  mutate(doc => {
    const config = writable(doc), found = find(config,entry.key);
    if (found) {
      found.siblings.splice(found.siblings.indexOf(found.item),1);
      config.order = config.order.filter(key => key !== entry.key);
    } else config.hidden.push(entry.key);
  });
}

function restoreOriginal(key) {
  mutate(doc => {
    const config = writable(doc);
    config.hidden = config.hidden.filter(name => name !== key);
    config.order = config.order.filter(name => name !== key);
    for (const anchor of Object.keys(config.anchors)) if (anchor === key || anchor.startsWith(key + '/')) delete config.anchors[anchor];
  });
}

function recordDialog(existing, initialRubric = 'Veranstaltungen') {
  if(!existing&&language!=='de'){toast('Neue Beiträge bitte zuerst in Deutsch anlegen. Anschließend übersetzen.');return;}
  const item = existing ? structuredClone(existing) : {
    id:id(), title:'', teaser:'', content:'', rubric:initialRubric, category:initialRubric,
    date:new Intl.DateTimeFormat('sv-SE',{ timeZone:'Europe/Berlin' }).format(new Date()),
    imageLayout:'auto', images:[], visible:true
  };
  item.rubric = item.rubric || (RUBRICS.includes(item.category) ? item.category : 'Neues');
  item.images ||= item.image ? [{ src:item.image, alt:'', source:'' }] : [];
  function show() {
    const form = el('form');
    const title = field('Titel',readText(item,'title',language));
    title.input.required = true;
    const teaser = field('Kurzbeschreibung',readText(item,'teaser',language));
    const originalDescription=readText(item,'content',language) || readText(item,'contentParts',language)?.map(p=>p.text).join('') || '';
    const description = field('Beschreibung',originalDescription,'textarea');
    const date = field('Datum',item.eventDate,'date'), time = field('Uhrzeit',item.eventTime,'time'), place = field('Ort',readText(item,'eventPlace',language));
    const linkText = field('Anmeldebutton',readText(item,'buttonText',language)), href = field('Linkziel',item.buttonHref);
    const visible = field('Sichtbar',item.visible !== false,'checkbox');
    const rubric = control('Rubrik',RUBRICS.map(name => [name,name]),item.rubric, () => {
      read();
      show();
    });
    function read() {
      const currentCategory = item.category;
      const previousRubric = item.rubric;
      const desc = description.input.value;
      for(const [field,value] of [['title',title.input.value],['teaser',teaser.input.value],['eventPlace',place.input.value],['buttonText',linkText.input.value]]){
        if(value!==(readText(item,field,language)||''))writeText(item,field,value,language);
      }
      if(desc!==originalDescription){
        writeText(item,'content',desc,language);
        if(language==='de')delete item.contentParts;
        else if(item.translations?.[language])delete item.translations[language].contentParts;
      }
      Object.assign(item,{rubric:rubric.value,category:previousRubric===rubric.value?currentCategory:rubric.value,eventDate:date.input.value,eventTime:time.input.value,buttonHref:href.input.value,visible:visible.input.checked});
    }
    const save = el('button',existing ? 'Beitrag übernehmen' : 'Beitrag anlegen','primary');
    save.type = 'submit';
    form.append(rubric,title.wrap,teaser.wrap,description.wrap);
    if (item.rubric === 'Veranstaltungen') form.append(row(date.wrap,time.wrap,place.wrap));
    form.append(button('Motive & Bildquellen (' + item.images.length + ')', () => {
      read();
      galleryEditor({ images:item.images, layout:item.imageLayout }, gallery => {
        item.images = gallery.images;
        item.imageLayout = gallery.layout;
        show();
      }, show);
    }),row(linkText.wrap,href.wrap),visible.wrap,save);
    form.onsubmit = event => {
      event.preventDefault();
      read();
      if (!title.input.value.trim()) { title.input.focus(); return; }
      if (item.buttonHref && !safeUrl(item.buttonHref)) { toast('Diese Linkadresse kann nicht verwendet werden.'); return; }
      item.buttonHref = safeUrl(item.buttonHref);
      dismiss();
      active = 'story/' + item.id;
      mutate(doc => {
        const index = doc.news.findIndex(row => row.id === item.id);
        if (index < 0) doc.news.unshift(item);
        else doc.news[index] = item;
      });
      if (page === 'aktuelles') canvas.nodes.get(active)?.element.scrollIntoView({ block:'nearest' });
      toast(item.rubric === 'Veranstaltungen' ? 'Veranstaltung im Studio-Entwurf' : 'Beitrag im Studio-Entwurf');
    };
    dialog(existing ? 'Beitrag bearbeiten' : item.rubric === 'Veranstaltungen' ? 'Veranstaltung erstellen' : 'Beitrag erstellen',form);
  }
  show();
}

function openRecords() {
  const list = el('div',undefined,'record-list');
  const records = mergeNews(baseNews,history.value.news);
  for (const rubric of RUBRICS) {
    list.append(row(el('strong',rubric),button('＋ Beitrag',() => recordDialog(null,rubric))));
    records.filter(item => (item.rubric || item.category || 'Neues') === rubric).forEach(item => {
      list.append(button((readText(item,'title',language) || 'Ohne Titel') + (item.visible === false ? ' · Ausgeblendet' : ''), () => recordDialog(item)));
    });
  }
  dialog('News, Veranstaltungen und Einblicke',list);
}

async function start() {
  const result = await api('?studio=' + (published ? 'published' : 'draft'));
  loadHistory(result);
  if (!published) {
    try {
      const backup = JSON.parse(sessionStorage.getItem(recoveryKey) || 'null');
      if (backup?.document?.schema === 1) {
        history = createHistory(backup.document);
        revision = 1;
        if (backup.etag !== etag) {
          conflict = true;
          $('save').textContent = 'Konflikt lösen';
          setStatus('Speicherkonflikt · Sicherung in diesem Tab');
        } else saveTimer = setTimeout(saveNow,900);
      }
    } catch { /* A corrupt recovery entry is ignored. */ }
  }
  $('login').hidden = true;
  $('studio').hidden = false;
  navigate(page);
  if (published) openPreview(true);
}

$('login-form').addEventListener('submit',async event => {
  event.preventDefault();
  const status = $('login-status');
  const submit = event.submitter;
  submit.disabled = true;
  status.textContent = 'Anmeldung …';
  try {
    await api('?action=login',json({ password:$('password').value }));
    $('password').value = '';
    await start();
  } catch (error) { status.textContent = error.message; }
  finally { submit.disabled = false; }
});

for (const [key,label] of Object.entries(PAGES)) {
  const option = el('option',label);
  option.value = key;
  $('pages').append(option);
}
for(const select of [$('studio-language'),$('preview-language')]){
  for(const [code,name] of Object.entries(LANGUAGES)){const option=el('option',name);option.value=code;select.append(option);}
  select.value=language;
  select.onchange=()=>{
    if(!Object.hasOwn(LANGUAGES,select.value))return;
    language=select.value;$('studio-language').value=language;$('preview-language').value=language;
    const target=new URL($('site').src||('/'+page+'.html'),location.origin);
    navigate(page,target);
  };
}
$('pages').onchange = () => navigate($('pages').value);
let translating=false;
function translationDialog(){
  if(translating||published)return;
  const manual=field('Auch manuell korrigierte, veraltete Übersetzungen erneuern',false,'checkbox');
  const onlyPage=field('Nur die aktuell ausgewählte Seite',true,'checkbox');
  const langSelect=control('Zielsprache',[['all','Alle sechs Zielsprachen'],...FOREIGN_LANGUAGES.map(code=>[code,LANGUAGES[code]])],'all',()=>{});
  const getJobs=()=>translationJobs(history.value,baseNews,manual.input.checked).filter(job=>(langSelect.value==='all'||job.lang===langSelect.value)&&(!onlyPage.input.checked||job.id.startsWith(page+'/')||(page==='aktuelles'&&job.id.startsWith('news/'))));
  const info=el('p');
  const update=()=>{info.textContent=getJobs().length+' fehlende oder veraltete Übersetzungen. Bereits aktuelle Texte werden nicht erneut gesendet.';};
  manual.input.onchange=onlyPage.input.onchange=langSelect.onchange=update;
  const run=button('Übersetzungsentwurf erstellen',async()=>{
    if(translating)return;
    const jobs=getJobs();if(!jobs.length){toast('Keine zu aktualisierenden Übersetzungen.');return;}
    translating=true;run.disabled=true;$('translate').disabled=true;manual.input.disabled=onlyPage.input.disabled=langSelect.disabled=true;
    let done=0,skipped=0;const overwriteManual=manual.input.checked;
    try{
      for(const lang of FOREIGN_LANGUAGES){
        const pending=jobs.filter(job=>job.lang===lang);let batch=[],chars=0,segments=0;
        async function flush(){
          if(!batch.length)return;
          info.textContent=LANGUAGES[lang]+' · '+done+' von '+jobs.length+' fertig';
          const snapshot=batch;batch=[];chars=segments=0;
          const result=await api('?studio=translate',json({lang,items:snapshot.map(job=>({id:job.id,segments:Array.isArray(job.value)?job.value.map(p=>p.text):[job.value]}))}));
          const values=new Map(result.items.map(item=>[item.id,item.segments]));
          mutate(doc=>{
            const current=new Map(translationJobs(doc,baseNews,overwriteManual).map(job=>[job.id,job]));
            for(const job of snapshot){
              const latest=current.get(job.id),translated=values.get(job.id);
              if(!latest||latest.source!==job.source||!translated){skipped++;continue;}
              const value=Array.isArray(job.value)?job.value.map((part,i)=>({...part,text:translated[i]})):translated[0];
              writeText(latest.target,latest.field,value,lang,false);done++;
            }
          });
        }
        for(const job of pending){
          const parts=Array.isArray(job.value)?job.value.map(p=>p.text):[job.value];
          const n=parts.reduce((sum,text)=>sum+text.length,0);
          if(n>6000||parts.length>160){skipped++;continue;}
          if(batch.length>=12||chars+n>6000||segments+parts.length>160)await flush();
          batch.push(job);chars+=n;segments+=parts.length;
        }
        await flush();
      }
      info.textContent=done+' Übersetzungen im Entwurf. '+(skipped?skipped+' übersprungen (zu lang oder inzwischen geändert). ':'')+'Bitte in der jeweiligen Sprache prüfen und anschließend speichern/veröffentlichen.';
      toast('Übersetzungsentwurf erstellt. Bitte prüfen.');
    }catch(error){info.textContent=done+' Übersetzungen übernommen. '+error.message;}
    finally{translating=false;run.disabled=false;$('translate').disabled=false;manual.input.disabled=onlyPage.input.disabled=langSelect.disabled=false;}
  },'primary');
  update();dialog('Automatische Übersetzung',el('p','Nur öffentliche Website-Texte werden auf deine ausdrückliche Anforderung an den Übersetzungsdienst gesendet. Die Funktion kann Netlify-Credits verbrauchen. Keine personenbezogenen oder vertraulichen Angaben übersetzen. Die Ergebnisse sind Entwürfe.'),onlyPage.wrap,manual.wrap,langSelect,info,run);
}
$('translate').onclick=translationDialog;
$('undo').onclick = () => bridge.history(false);
$('redo').onclick = () => bridge.history(true);
$('save').onclick = () => { if (conflict) conflictDialog(); else saveNow(); };
$('preview').onclick = () => {
  window.history.pushState({ studioPreview:true },'',url);
  openPreview(true);
};
window.addEventListener('popstate', () => { if (preview && !published) openPreview(false); });
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && preview && !published) window.history.back();
});
$('publish').onclick = () => {
  const publish = button(live?'Auf der Website veröffentlichen':'In Testvorschau veröffentlichen', async () => {
    publish.disabled = true;
    try {
      if (!(await saveNow())) return;
      const result = await api('?studio=publish',json({ etag, confirm:true }));
      etag = result.etag;
      const href = live?'/'+page+'.html?lang='+language:'/studio/?preview=published&page='+encodeURIComponent(page)+'&lang='+language;
      const link = el('a',live?'Veröffentlichte Website öffnen':'Veröffentlichte Testvorschau öffnen','dialog-link');
      link.href = href; link.target = '_blank'; link.rel = 'noopener';
      dialog(live?'Auf der Website veröffentlicht':'In der Testvorschau veröffentlicht',row(link,button('Fertig',dismiss)));
      setStatus(live?'Website veröffentlicht':'Testvorschau veröffentlicht');
    } catch (error) {
      if (error.status === 409) { conflict=true; $('save').textContent='Konflikt lösen'; setStatus('Speicherkonflikt'); }
      toast(error.message);
    } finally { publish.disabled = false; }
  },'primary');
  dialog(live?'Website veröffentlichen?':'Testvorschau veröffentlichen?', el('p',live?'Veröffentlicht den gespeicherten Studio-Entwurf auf der öffentlichen Website.':'Veröffentlicht den gespeicherten Studio-Entwurf in dieser Deploy Preview.'),row(button('Abbrechen',dismiss),publish));
};
$('dialog-close').onclick = dismiss;
for (const control of document.querySelectorAll('.devices [data-device]')) control.onclick = () => {
  for (const other of document.querySelectorAll('.devices [data-device]')) other.setAttribute('aria-pressed',String(other === control));
  $('canvas-host').dataset.device = control.dataset.device;
};
for (const control of document.querySelectorAll('[data-tab]')) control.onclick = () => {
  tab = control.dataset.tab;
  for (const other of document.querySelectorAll('[data-tab]')) other.setAttribute('aria-pressed',String(other === control));
  dock();
};
$('dock-toggle').onclick = () => {
  const open = !$('tiles').hidden;
  $('tiles').hidden = open;
  $('dock-toggle').setAttribute('aria-expanded',String(!open));
  $('dock-toggle').textContent = open ? 'Ausklappen' : 'Einklappen';
};
window.addEventListener('beforeunload',event => {
  if (!published && revision !== savedRevision) {
    event.preventDefault();
    event.returnValue = '';
  }
});
dock();
try {
  const session = await api('?mode=session');
  if (session.authenticated) await start();
  else $('login-status').textContent = session.configured ? 'Melde dich mit deinem bisherigen CMS-Passwort an.' : 'Der CMS-Zugang ist für diese Vorschau noch nicht eingerichtet.';
} catch (error) { $('login-status').textContent = error.message; }
