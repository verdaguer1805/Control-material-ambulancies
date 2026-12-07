import test from 'node:test';
import assert from 'node:assert/strict';
import {SL_CHECKLIST_DRAFT, SL_DRAFT_SECTIONS, slDraftItemLabel} from '../src/sl-checklist-draft.mjs';

const items = SL_DRAFT_SECTIONS.flatMap(section => section.items);
const item = id => items.find(entry => entry.id === id);
test('SL material catalogue keeps source traceability and no invented photos', () => {
  assert.equal(SL_CHECKLIST_DRAFT.status, 'catalog-v1');
  assert.equal(SL_CHECKLIST_DRAFT.type, 'Logística');
  assert.deepEqual(SL_CHECKLIST_DRAFT.source.pages, [2, 3]);
  assert.equal(new Set(items.map(entry => entry.id)).size, items.length);
  for (const entry of items) {
    assert.ok(entry.label);
    assert.ok(entry.quantity === null || Number.isInteger(entry.quantity) && entry.quantity > 0);
    assert.ok([2, 3].includes(entry.sourcePage));
    assert.equal(entry.image, undefined);
  }
});
test('SL preserves quantities and splits explicitly enumerated pairs only', () => {
  assert.equal(item('sl-cabina-chalecos').quantity, 2);
  assert.equal(item('sl-posterior-oxigeno-5').quantity, 2);
  assert.equal(item('sl-posterior-oxigeno-10').quantity, 2);
  assert.equal(item('sl-constantes-termometro-digital').quantity, 1);
  assert.equal(item('sl-constantes-termometro-infrarrojos').quantity, 1);
  assert.equal(item('sl-constantes-lancetas').quantity, 10);
  assert.equal(item('sl-trauma-gasas-grandes').quantity, 6);
  assert.equal(item('sl-trauma-gasas-pequenas').quantity, 20);
  assert.equal(item('sl-logistico-camillas').quantity, 4);
  assert.equal(item('sl-resucitacion-adulto-canulas').quantity, 1);
});
test('Unspecified counts stay absent, not an invented one-unit minimum', () => {
  const unspecified = items.filter(entry => entry.quantity === null);
  assert.equal(unspecified.length, 6);
  for (const entry of unspecified) assert.equal(slDraftItemLabel(entry), entry.label);
  assert.match(slDraftItemLabel(item('sl-cabina-chalecos')), /2 unidades$/);
});
test('User clarifications resolve the drape and confirm permanent incubator and IMA equipment', () => {
  assert.equal(slDraftItemLabel(item('sl-trauma-galla')), 'Talla estéril · 1 unidad');
  assert.equal(item('sl-trauma-galla').reviewRequired, undefined);
  assert.ok(item('sl-trauma-galla').sourceClarification);
  for (const id of ['sl-logistico-incubadora', 'sl-logistico-ima']) {
    assert.equal(item(id).quantity, 1);
    assert.equal(item(id).reviewRequired, undefined);
    assert.match(item(id).sourceClarification, /dotación permanente a bordo/);
  }
  assert.equal(items.some(entry => entry.reviewRequired), false);
  assert.equal(SL_CHECKLIST_DRAFT.questions.length, 0);
  assert.equal(SL_DRAFT_SECTIONS.filter(s => s.containerQuantity === 1).length, 5);
});
