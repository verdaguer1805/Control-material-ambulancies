// Additional checks, not inventory quantities. Keep existing item keys/order intact.
export const SVB_KIT_SEALS = {
  parto: 'Kit de parto · Precintado',
  quemados: 'Kit de quemados · Precintado',
  ima: 'Kit IMA · Precintado',
  epi: 'Bolsa de EPI · Precintado',
};
export const isSvbKitSeal = label => Object.values(SVB_KIT_SEALS).includes(label);

// A bulk material check must never invent a seal answer or overwrite it.
export function markSvbMaterialsCorrect(items, answers = {}) {
  const next = {...answers};
  for (const item of items) if (!isSvbKitSeal(item)) next[item] = 'ok';
  return next;
}

// Do not reopen already confirmed historical checklists for a new question.
export function preserveConfirmedKitSeals(section, answers, confirmed) {
  if (!confirmed) return section;
  const keep = item => !isSvbKitSeal(item) || Object.hasOwn(answers?.[section.id] || {}, item);
  return {...section,
    ...(section.items ? {items:section.items.filter(keep)} : {}),
    ...(section.groups ? {groups:section.groups.map(group=>({...group,items:group.items.filter(keep)}))} : {}),
    ...(section.kit ? {kit:{...section.kit,items:section.kit.items.filter(keep)}} : {}),
  };
}
