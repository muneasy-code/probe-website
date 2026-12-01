/** Apply the current page defaults while keeping existing editorial changes. */
window.mergeProbePage = (defaults, saved) => {
  if (!defaults || !saved) return saved || defaults;

  const merged = { ...defaults, ...saved };
  merged.texts = Object.fromEntries([...new Set([
    ...Object.keys(defaults.texts || {}),
    ...Object.keys(saved.texts || {})
  ])].map(lang => [lang, { ...defaults.texts?.[lang], ...saved.texts?.[lang] }]));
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
