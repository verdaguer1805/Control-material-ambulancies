// Additional checks, not inventory quantities. Keep existing item keys/order intact.
export const SVB_KIT_SEALS = {
  parto: 'Kit de parto · Precintado',
  quemados: 'Kit de quemados · Precintado',
  ima: 'Kit IMA · Precintado',
  epi: 'Bolsa de EPI · Precintado',
};
export const isSvbKitSeal = label => Object.values(SVB_KIT_SEALS).includes(label);

export function leftKitForDisplay(section) {
  if (section?.kit) return section.kit;
  if (section?.id === 2) return {title:'Bolsa de EPI',items:section.items};
  if (section?.id === 5) return {title:'Bolsa IMA',items:section.items.filter(item=>item.startsWith('Bolsa IMA')||item===SVB_KIT_SEALS.ima)};
  return null;
}

// Presentation only: keep stored catalog order/IDs and saved answers unchanged.
export function kitItemsForDisplay(items, kit) {
  if (!kit) return items;
  const seal = items.find(item => kit.items.includes(item) && isSvbKitSeal(item));
  if (!seal) return items;
  const first = items.findIndex(item => kit.items.includes(item));
  const ordered = items.filter(item => item !== seal);
  ordered.splice(first, 0, seal);
  return ordered;
}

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
