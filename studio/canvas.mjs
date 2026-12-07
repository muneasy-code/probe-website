import { cleanParts, mergeNews, pageState, safeUrl, readText, localizedNews } from './model.mjs';

const add = (tag, cls, text) => {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (text !== undefined) element.textContent = text;
  return element;
};

function styled(element, style) {
  if (style?.bg) element.style.setProperty('background-color', style.bg, 'important');
  if (style?.fg) {
    element.style.setProperty('color', style.fg, 'important');
    element.style.setProperty('--cms-selected-color', style.fg);
    element.classList.add('cms-colored-section');
  }
  if (style?.align) element.style.textAlign = style.align;
  for (const [key, property] of [['margin','marginBlock'], ['padding','paddingBlock']]) {
    if (style?.[key]) element.style[property] = style[key] === 'generous' ? 'clamp(2rem, 6vw, 6rem)' : '1rem';
  }
  return element;
}

export function paint(target, parts) {
  const nodes = document.createDocumentFragment();
  for (const part of parts) {
    let node = document.createDocumentFragment();
    part.text.split('\n').forEach((line, index) => {
      if (index) node.append(add('br'));
      node.append(document.createTextNode(line));
    });
    const wrap = (tag) => {
      const parent = add(tag);
      parent.append(node);
      node = parent;
      return parent;
    };
    if (part.class) wrap('span').className = part.class;
    if (part.b) wrap('strong');
    if (part.i) wrap('em');
    if (part.u) wrap('u');
    if (part.fg || part.bg || part.size) {
      const span = wrap('span');
      if (part.fg) span.style.setProperty('color', part.fg, 'important');
      if (part.bg) span.style.backgroundColor = part.bg;
      if (part.size) span.style.fontSize = part.size + 'em';
    }
    const href = safeUrl(part.href);
    if (href && target.tagName !== 'A') wrap('a').href = href;
    nodes.append(node);
  }
  target.replaceChildren(nodes);
}

function paintText(target, parts) {
  if (!['UL','OL'].includes(target.tagName)) return paint(target, parts);
  const lines = [[]];
  for (const part of parts) {
    part.text.split('\n').forEach((text, index) => {
      if (index) lines.push([]);
      if (text) lines.at(-1).push({ ...part, text });
    });
  }
  target.replaceChildren(...lines.map(line => {
    const item = add('li');
    paint(item, line);
    return item;
  }));
}

export function serialize(root) {
  const parts = [];
  function push(text, style) {
    if (!text) return;
    const prev = parts.at(-1);
    const flags = JSON.stringify(style);
    if (prev?._flags === flags && prev.text.length + text.length <= 3000) prev.text += text;
    else parts.push({ ...style, text, _flags: flags });
  }
  const hex = (color) => {
    const rgb = color.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    return rgb ? '#' + rgb.slice(1).map(v => Number(v).toString(16).padStart(2,'0')).join('') : color;
  };
  function visit(node, inherited) {
    if (node.nodeType === 3) { push(node.data, inherited); return; }
    if (node.nodeType !== 1 || node.getAttribute('aria-hidden') === 'true') return;
    if (node.tagName === 'BR') { push('\n', inherited); return; }
    if (['DIV','P','LI'].includes(node.tagName) && parts.length && node.previousSibling && !parts.at(-1).text.endsWith('\n')) push('\n', inherited);
    const style = { ...inherited };
    if (/^(B|STRONG)$/.test(node.tagName)) style.b = true;
    if (/^(I|EM)$/.test(node.tagName)) style.i = true;
    if (node.tagName === 'U') style.u = true;
    if (node.tagName === 'A') style.href = node.getAttribute('href');
    if (node.tagName === 'SPAN' && node.className) style.class = node.className;
    if (node.style.color) style.fg = hex(node.style.color);
    if (node.style.backgroundColor) style.bg = hex(node.style.backgroundColor);
    if (node.style.fontSize.endsWith('em')) style.size = parseFloat(node.style.fontSize);
    [...node.childNodes].forEach(child => visit(child, style));
  }
  [...root.childNodes].forEach(node => visit(node, {}));
  return cleanParts(parts);
}

export function attachCanvas({ page, doc, renderNews, renderArticle, articleGrid, articleFigure, publicMode=false }) {
  const original = document.querySelector('main');
  const template = original.cloneNode(true);
  const videos = original.querySelector('#participant-videos');
  const css = add('link');
  css.rel = 'stylesheet';
  css.href = '/studio/canvas.css';
  document.head.append(css);
  let current = original;
  let mode = false;
  const language = new URLSearchParams(location.search).get('lang') || document.documentElement.lang || 'de';
  let selected = '';
  let bridge;
  let dragTarget;
  const nodes = new Map();

  function register(element, type, key, extra = {}) {
    nodes.set(key, { element, key, type, ...extra });
    if (mode) {
      element.dataset.vsPick = key;
      if (!element.matches('a[href],button,input,textarea,select,[tabindex]')) element.tabIndex = 0;
    }
    return element;
  }

  function buildGallery(model) {
    const gallery = add('div', 'vs-gallery vs-gallery-' + (model.layout || 'auto'));
    gallery.dataset.count = model.images.length;
    gallery.dataset.width = model.width || '';
    model.images.forEach(pic => {
      const figure = articleFigure(pic, { title: '' });
      const img = figure.querySelector('img');
      img.alt = pic.alt || '';
      const crop = add('div', 'vs-crop');
      img.style.objectPosition = (pic.x ?? 50) + '% ' + (pic.y ?? 50) + '%';
      img.style.scale = String(pic.zoom || 1);
      img.style.transformOrigin = img.style.objectPosition;
      img.replaceWith(crop);
      crop.append(img);
      gallery.append(figure);
    });
    return gallery;
  }

  function textReplacement(el, tag) {
    if (!tag || el.localName === tag) return el;
    const output = add(tag);
    for (const { name, value } of [...el.attributes]) output.setAttribute(name, value);
    output.append(...el.childNodes);
    el.replaceWith(output);
    return output;
  }

  function renderElement(item, news, siblings) {
    const { type, id, children = [] } = item;
    let element;
    if (type === 'group') {
      element = add('div', 'vs-group');
      if (readText(item,'label',language)) element.append(add('h2','',readText(item,'label',language)));
      const columns = add('div', 'vs-columns');
      columns.dataset.columns = item.columns;
      children.forEach(child => columns.append(renderElement(child, news, children)));
      element.append(columns);
    }
    if (['heading','text','quote'].includes(type)) {
      element = add(item.tag || ({ heading: 'h2', text: 'p', quote: 'blockquote' }[type]), 'vs-copy');
      paintText(element, readText(item,'parts',language) || []);
    }
    if (type === 'media') element = buildGallery(item.gallery);
    if (['button','download','video'].includes(type)) {
      element = add('a', item.variant === 'quiet' ? 'editorial-text-link' : 'campaign-button campaign-button-primary', readText(item,'label',language));
      if (safeUrl(item.href)) element.href = safeUrl(item.href);
      if (type === 'download' && /^\/?(?:assets|uploads)\//.test(item.href)) element.download = '';
    }
    if (type === 'rule') element = add('hr');
    if (type === 'space') element = add('div','vs-space');
    if (type === 'feed') {
      element = add('div', 'vs-feed');
      if (readText(item,'label',language)) element.append(add('h2','',readText(item,'label',language)));
      const items = news.filter(row => row.visible !== false && row.title?.trim() && (row.rubric || row.category) === item.rubric);
      if (items.length) element.append(articleGrid(items.map(item=>localizedNews(item,language))));
      else element.append(add('p','', 'Aktuell sind keine Beiträge eingetragen.'));
    }
    if (!element) return add('div');
    if (mode && type === 'media' && !item.gallery.images.length) element.append(add('span','vs-empty','Bilder auswählen'));
    register(styled(element, item.style), type, id, { item, siblings });
    element.classList.add('vs-component');
    return element;
  }

  function rebuild(studio, options) {
    mode = options.edit;
    bridge = options.bridge;
    selected = options.selected;
    const scroll = window.scrollY;
    const fresh = publicMode ? current : template.cloneNode(true);
    if (!publicMode) {
      if (videos) fresh.querySelector('#participant-videos')?.replaceWith(videos);
      current.replaceWith(fresh);
    }
    current = fresh;
    document.body.classList.toggle('vs-edit', mode);
    nodes.clear();
    const local = studio.pages[page] || pageState();
    const news = mergeNews(doc.news, studio.news);
    const combined = { ...doc, news:news.map(item=>localizedNews(item,language)) };
    const bySection = new Map();
    for (const section of fresh.querySelectorAll('[data-studio-section]')) {
      const key = section.dataset.studioSection;
      if (section.querySelector('#participant-videos') || section.closest('#participant-videos')) continue;
      register(section, 'section', key);
      bySection.set(key, section);
      const patch = local.anchors[key];
      styled(section, patch?.style);
      if (patch?.style?.layout) section.dataset.vsLayout = patch.style.layout;
      if (patch?.children?.length) {
        const wrap = add('div','container vs-insertions');
        patch.children.forEach(child => wrap.append(renderElement(child, news, patch.children)));
        (section.querySelector('.campaign-hero-copy,.about-hero-copy,.support-hero-copy') || section).append(wrap);
      }
    }
    for (const item of local.sections) {
      const section = add('section', 'section vs-section');
      const wrap = add('div','container');
      wrap.append(renderElement(item, news, local.sections));
      section.append(wrap);
      bySection.set(item.id, section);
    }
    if (local.order.length || local.sections.length) {
      for (const key of new Set([...local.order, ...bySection.keys()])) {
        const node = bySection.get(key);
        if (node?.parentNode === fresh || (node && !node.isConnected)) fresh.append(node);
      }
    }
    for (const key of local.hidden) {
      const node = bySection.get(key);
      if (node) node.hidden = true;
    }
    for (const el of fresh.querySelectorAll('[data-studio-media]')) {
      if (el.closest('#participant-videos')) continue;
      const key = el.dataset.studioMedia;
      const patch = local.anchors[key]?.gallery;
      let target = el;
      const originalImgs = el.matches('img') ? [el] : [...el.querySelectorAll('img')];
      const images = originalImgs.slice(0,4).map((img,index) => ({
        id: 'existing-' + (index + 1), src: img.dataset.cmsOriginal || img.getAttribute('src'), alt: img.alt,
        source: img.closest('figure')?.querySelector('.cms-image-credit')?.textContent || ''
      })).filter(img => img.src);
      const isHero = el.classList.contains('support-hero-media');
      const originalModel = { layout: isHero ? 'feature' : 'auto', images };
      if (patch) {
        const gallery = buildGallery(patch);
        if (el.tagName === 'IMG' && patch.images.length === 1) {
          const pic = patch.images[0];
          el.closest('picture')?.querySelectorAll('source').forEach(n => n.remove());
          el.removeAttribute('srcset'); el.removeAttribute('sizes');
          el.onerror = null; el.src = pic.src; el.alt = pic.alt || '';
          el.style.objectPosition = `${pic.x ?? 50}% ${pic.y ?? 50}%`;
          el.style.transformOrigin = el.style.objectPosition;
          el.style.scale = String(pic.zoom || 1);
        } else if (el.tagName === 'FIGURE') {
          const caption = el.querySelector(':scope > figcaption:not(.cms-image-credit)');
          if (caption) gallery.append(caption);
          el.classList.add('vs-custom-media');
          el.replaceChildren(gallery);
          if (!patch.images.length) el.classList.add('vs-empty-media');
        } else {
          target = gallery;
          (el.closest('picture') || el).replaceWith(target);
        }
        if (patch.side) target.style.order = patch.side === 'left' ? -1 : 1;
        if (patch.width) target.dataset.width = patch.width;
        if (!patch.images.length && mode) target.append(add('span','vs-empty','Bilder auswählen'));
        target.hidden = !patch.images.length && !mode;
      }
      register(target, 'media', key, { originalModel });
    }
    for (const el of fresh.querySelectorAll('[data-studio-text],[data-studio-link]')) {
      if (el.closest('#participant-videos')) continue;
      const type = el.dataset.studioText ? 'text' : 'button';
      const key = el.dataset.studioText || el.dataset.studioLink;
      const patch = local.anchors[key];
      const target = textReplacement(el, patch?.tag);
      const parts=readText(patch,'parts',language,false);
      if (parts!==undefined) paintText(target,parts);
      styled(target, patch?.style);
      const label=readText(patch,'label',language,false);
      if (label!==undefined) target.textContent = label;
      if (patch?.href !== undefined) {
        if (safeUrl(patch.href)) target.href = safeUrl(patch.href);
        else target.removeAttribute('href');
      }
      if (patch?.variant) { target.classList.remove('campaign-button-primary','campaign-button-secondary'); target.classList.add(patch.variant === 'quiet' ? 'editorial-text-link' : 'campaign-button-primary'); }
      register(target, type, key);
      if (local.hidden.includes(key)) target.hidden = true;
      if (patch?.children?.length) {
        const insertions = add('div','vs-inline-insertions');
        patch.children.forEach(child => insertions.append(renderElement(child, news, patch.children)));
        target.after(insertions);
      }
    }
    if (new URLSearchParams(location.search).has('artikel')) renderArticle(combined);
    else if(!publicMode||studio.news.length) renderNews(combined);
    // Dynamic entries use their existing CMS record ID and runtime templates.
    for (const card of fresh.querySelectorAll('[data-studio-story]')) {
      const item = news.find(row => row.id === card.dataset.studioStory);
      if (item) register(card, 'record', 'story/' + item.id, { item });
    }
    const eventSection = fresh.querySelector('.cms-event-section');
    if (eventSection) {
      register(eventSection, 'events', 'dynamic-events');
      if (mode) {
        const actions = add('div','vs-event-actions');
        for (const [label, command] of [['＋ Veranstaltung erstellen', 'event'], ['Beiträge verwalten', 'records']]) {
          const button = add('button','',label);
          button.type = 'button';
          button.dataset.vsAction = command;
          actions.append(button);
        }
        eventSection.querySelector('.container').append(actions);
      }
    }
    if (mode) focus(selected, false);
    window.scrollTo(0, scroll);
  }

  function focus(key, text = false) {
    const previous = current.querySelector('[data-vs-selected]');
    previous?.removeAttribute('data-vs-selected');
    if (previous?.getAttribute('contenteditable') === 'true') previous.removeAttribute('contenteditable');
    selected = key;
    const entry = nodes.get(key);
    if (!entry || !current.contains(entry.element)) return;
    entry.element.setAttribute('data-vs-selected','');
    if (text && /^(text|heading|quote)$/.test(entry.type)) {
      entry.element.contentEditable = 'true';
      entry.element.focus({ preventScroll: true });
    }
  }

  function entryAt(event) {
    const target = event.target.closest('[data-vs-pick]');
    return target && current.contains(target) ? nodes.get(target.dataset.vsPick) : null;
  }

  if(!publicMode){
  document.addEventListener('click', event => {
    const action = event.target.closest('[data-vs-action]')?.dataset.vsAction;
    if (mode && action) { event.preventDefault(); bridge.action(action); return; }
    const anchor = event.target.closest('a[href]');
    const entry = mode && entryAt(event);
    if (entry) {
      if (anchor) event.preventDefault();
      if (entry.type === 'media') {
        const image = event.target.closest('img');
        const pictures = entry.element.matches('img') ? [entry.element] : [...entry.element.querySelectorAll('img')];
        entry.imageIndex = Math.max(0,pictures.indexOf(image));
      }
      if (entry.key !== selected || !entry.element.isContentEditable) bridge.select(entry, true);
      return;
    }
    if (!anchor || event.defaultPrevented) return;
    if (mode && current.contains(anchor)) { event.preventDefault(); return; }
    const target = new URL(anchor.href);
    const name = target.pathname.replace(/^\//,'').replace(/\.html$/,'') || 'index';
    if (target.origin !== location.origin || anchor.hasAttribute('download')) return;
    if (target.pathname !== location.pathname || target.searchParams.has('artikel')) {
      if (bridge.navigate(name, target)) event.preventDefault();
    }
  }, true);
  document.addEventListener('input', event => {
    const entry = mode && entryAt(event);
    if (entry?.element.isContentEditable) bridge.text(entry.key, serialize(entry.element));
  });
  document.addEventListener('paste', event => {
    if (!mode || !event.target.isContentEditable) return;
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
  });
  document.addEventListener('dragstart', event => {
    if (mode && event.target.closest('img, [contenteditable=true]')) event.preventDefault();
  });
  document.addEventListener('dragover', event => {
    if (!mode || !event.dataTransfer.types.includes('application/x-probe-studio')) return;
    const entry = entryAt(event);
    const target = entry?.element.matches('[data-studio-text],[data-studio-link],.vs-component')
      ? entry.element
      : entry?.element.closest('[data-studio-section]');
    if (!target) return;
    event.preventDefault();
    dragTarget?.removeAttribute('data-vs-drop');
    dragTarget = target;
    dragTarget.setAttribute('data-vs-drop','');
  });
  document.addEventListener('dragleave', event => {
    if (dragTarget && !dragTarget.contains(event.relatedTarget)) dragTarget.removeAttribute('data-vs-drop');
  });
  document.addEventListener('drop', event => {
    if (!mode) return;
    if (!event.dataTransfer.types.includes('application/x-probe-studio')) {
      if (event.target.isContentEditable) event.preventDefault();
      return;
    }
    event.preventDefault();
    dragTarget?.removeAttribute('data-vs-drop');
    dragTarget = null;
    bridge.drop(event.dataTransfer.getData('application/x-probe-studio'), entryAt(event));
  });
  document.addEventListener('keydown', event => {
    if (!mode) { if (event.key === 'Escape') bridge?.leavePreview(); return; }
    if ((event.metaKey || event.ctrlKey) && ['z','y'].includes(event.key.toLowerCase())) {
      event.preventDefault();
      bridge.history(event.shiftKey || event.key.toLowerCase() === 'y');
    }
    if (event.key === 'Escape') bridge.select(null,false);
    if (event.key === 'Enter' && !event.target.isContentEditable && !event.target.closest('button,input,select,textarea')) {
      const entry = entryAt(event);
      if (entry) {
        event.preventDefault();
        bridge.select(entry, true);
      }
    }
  });

  }
  function format(key, command, value, savedRange) {
    const el = nodes.get(key)?.element;
    if (!el) return null;
    const parts = serialize(el);
    const length = parts.reduce((total,part) => total + part.text.length,0);
    const range = savedRange && !savedRange.collapsed && el.contains(savedRange.commonAncestorContainer) ? savedRange : null;
    const prefix = document.createRange();
    prefix.selectNodeContents(el);
    const offset = (container, index) => {
      prefix.setEnd(container,index);
      return serialize(prefix.cloneContents()).reduce((total,part) => total + part.text.length,0);
    };
    const start = range ? offset(range.startContainer,range.startOffset) : 0;
    const end = range ? offset(range.endContainer,range.endOffset) : length;
    let cursor = 0;
    const isToggle = ['b','i','u'].includes(command);
    const applyToggle = isToggle && !parts.every(part => {
      const from = cursor;
      cursor += part.text.length;
      return cursor <= start || from >= end || part[command];
    });
    cursor = 0;
    const formatted = parts.flatMap(part => {
      const left = Math.max(0, Math.min(part.text.length,start - cursor));
      const right = Math.max(0, Math.min(part.text.length,end - cursor));
      cursor += part.text.length;
      if (left === right) return [part];
      const text = part.text.slice(left,right);
      const styled = command === 'reset' ? { text } : { ...part, text, [command]:isToggle ? applyToggle : value };
      return [
        ...(left ? [{ ...part, text:part.text.slice(0,left) }] : []),
        styled,
        ...(right < part.text.length ? [{ ...part, text:part.text.slice(right) }] : [])
      ];
    });
    const output = cleanParts(formatted);
    paintText(el,output);
    const freshRange = document.createRange();
    freshRange.selectNodeContents(el);
    if (range) {
      const textNodes = document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      let node, hasStart = false;
      while ((node = textNodes.nextNode())) {
        const position = offset(node,0);
        const next = position + node.length;
        if (!hasStart && start <= next) {
          freshRange.setStart(node, Math.max(0,start-position));
          hasStart = true;
        }
        if (hasStart && end <= next) {
          freshRange.setEnd(node, Math.max(0,end-position));
          break;
        }
      }
    }
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(freshRange);
    return output;
  }
  css.addEventListener('load', () => document.documentElement.classList.add('vs-css-ready'), {once:true});
  return { rebuild, focus, format, nodes, page, location, doc, read: key => serialize(nodes.get(key).element) };
}
