// Display-only aliases: never rename answer keys, note keys or saved catalogs.
export function checklistItemDisplayName(value) {
  return String(value).replace(/^Kit de v[ií]as(?=$|\s*(?:·|—))/i, 'Kit de venoclisis');
}
