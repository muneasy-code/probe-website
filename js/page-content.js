/** Apply the current page defaults while keeping existing editorial changes. */
window.mergeProbePage = (defaults, saved) => {
  if (!defaults || !saved) return saved || defaults;

  const merged = { ...defaults, ...saved };
  merged.texts = Object.fromEntries([...new Set([
    ...Object.keys(defaults.texts || {}),
    ...Object.keys(saved.texts || {})
  ])].map(lang => [lang, { ...defaults.texts?.[lang], ...saved.texts?.[lang] }]));
  // Preserve actual editorial text changes, but migrate legacy formatting of
  // the About hero when its wording is identical to the new design default.
  const comparableHeading = value => typeof value === "string"
    ? value.replace(/<br\s*\/?\s*>/gi, " ").replace(/<\/?span(?:\s[^>]*)?>/gi, "").replace(/\s+/g, " ").trim()
    : null;
  for (const [lang, texts] of Object.entries(merged.texts)) {
    const current = defaults.texts?.[lang]?.aboutHeroTitle;
    const previous = saved.texts?.[lang]?.aboutHeroTitle;
    if (typeof current === "string" && typeof previous === "string" &&
        comparableHeading(current) === comparableHeading(previous)) {
      texts.aboutHeroTitle = current;
    }
  }

  merged.plain = { ...defaults.plain, ...saved.plain };

  function mergeSlots(base, edits, update) {
    const slots = new Map((base || []).map(item => [item.key, item]));
    for (const edit of edits || []) {
      slots.set(edit.key, update(slots.get(edit.key), edit));
    }
    return [...slots.values()];
  }

  merged.images = mergeSlots(defaults.images, saved.images, (base, edit) => {
    const usesReplacedDefault = base?.replacedDefaults?.some(item =>
      item.source === edit.source && item.alt === edit.alt
    );
    if (usesReplacedDefault) return { ...edit, source: base.source, alt: base.alt, label: base.label };
    return { ...base, ...edit };
  });
  merged.links = mergeSlots(defaults.links, saved.links, (base, edit) => ({ ...base, ...edit }));
  return merged;
};

/** Store only deliberately edited fields, not complete page snapshots. */
window.diffProbePages = function diffPages(defaults,current){
  const output={};
  const diffRecord=(base,next)=>Object.fromEntries(Object.keys(base||{}).filter(k=>Object.hasOwn(next||{},k)&&typeof next[k]==="string"&&next[k]!==base[k]).map(k=>[k,next[k]]));
  const diffSlots=(base,next,fields)=>{
    const byKey=new Map((next||[]).map(item=>[item.key,item]));
    return (base||[]).flatMap(item=>{
      const change=byKey.get(item.key);
      if(!change)return [];
      const patch={key:item.key};
      for(const field of fields)if(typeof change[field]==="string"&&change[field]!==item[field])patch[field]=change[field];
      return Object.keys(patch).length>1?[patch]:[];
    });
  };
  for(const [slug,original] of Object.entries(defaults||{})){
    const edited=current?.[slug];if(!edited)continue;
    const patch={};
    const texts={};
    for(const [lang,base] of Object.entries(original.texts||{})){
      const changed=diffRecord(base,edited.texts?.[lang]);
      if(Object.keys(changed).length)texts[lang]=changed;
    }
    if(Object.keys(texts).length)patch.texts=texts;
    const plain=diffRecord(original.plain,edited.plain);
    if(Object.keys(plain).length)patch.plain=plain;
    const images=diffSlots(original.images,edited.images,["source","alt","position"]);
    if(images.length)patch.images=images;
    const links=diffSlots(original.links,edited.links,["url"]);
    if(links.length)patch.links=links;
    if(Object.keys(patch).length)output[slug]=patch;
  }
  return output;
};
