// Tests de l'étape du spectacle et de la feuille de prépa figée (logique pure).
import assert from 'node:assert/strict';
import { showStage } from '../src/stage';
import { diffHash, prepAlerts, prepDiff, prepSnapshot } from '../src/prepSheet';
import { EMPTY_DATA, type Data } from '../src/types';

const T = '2026-12-01';
const mk = (over: Partial<Data> = {}): Data => ({ ...structuredClone(EMPTY_DATA), ...over });
const A = { id: 'A', name: 'A', start_date: '2026-11-20', end_date: '2026-12-20', mounted: false } as Data['shows'][number];
const B = { id: 'B', name: 'B', start_date: '2027-01-10', end_date: '2027-01-30', mounted: false } as Data['shows'][number];
const base = (): Data => mk({
  shows: [A, B], models: [{ id: 'm', name: 'PAR64' }] as Data['models'], lamps: [{ id: 'l62', name: 'CP62' }, { id: 'l61', name: 'CP61' }] as Data['lamps'],
  items: [1, 2, 3].map((id) => ({ id, model_id: 'm', lamp_id: 'l62' })) as Data['items'],
  showItems: [{ show_id: 'A', item_id: 1, lamp_id: 'l62' }, { show_id: 'A', item_id: 2, lamp_id: 'l62' }] as Data['showItems'],
  showDemands: [{ id: 'd1', show_id: 'B', model_id: 'm', lamp_id: null, qty: 2, missing: 0 }] as Data['showDemands']
});

// A. étapes
{
  const d = base();
  assert.equal(showStage(d, B, T), 'etude', 'aucun projecteur affecté = étude');
  d.showItems.push({ show_id: 'B', item_id: 1, lamp_id: 'l62' } as Data['showItems'][number]);
  assert.equal(showStage(d, B, T), 'prepa', '1 affecté sur 2 demandés = prépa');
  d.showItems.push({ show_id: 'B', item_id: 3, lamp_id: 'l62' } as Data['showItems'][number]);
  assert.equal(showStage(d, B, T), 'prepare', 'tout affecté = préparé');
  d.showDemands[0].missing = 1;
  assert.equal(showStage(d, B, T), 'prepa', 'un manque = pas préparé');
  assert.equal(showStage({ ...d, shows: [A, { ...B, stage_override: 'prepare' }] }, { ...B, stage_override: 'prepare' }, T), 'prepare', 'forcé');
  assert.equal(showStage(d, { ...B, mounted: true }, T), 'monte');
  assert.equal(showStage(d, A, T), 'monte', 'en cours d\'exploitation = monté');
  assert.equal(showStage(d, B, '2027-02-15'), null, 'terminé et démonté : aucune étape');
  assert.equal(showStage(base(), { ...B, stage_override: 'prepa' }, T), 'prepa', 'forcé même sans affectation');
}

// B. feuille figée : seuls les projecteurs repris d'un spectacle monté (ici A) sont surveillés
{
  const d = base();
  d.showItems.push({ show_id: 'B', item_id: 1, lamp_id: 'l62' } as Data['showItems'][number], { show_id: 'B', item_id: 3, lamp_id: 'l62' } as Data['showItems'][number]);
  const snap = prepSnapshot(d, 'B');
  assert.deepEqual(snap.items, [{ id: 1, lamp: 'l62' }], 'le n° 3 vient du stock : pas surveillé');
  assert.deepEqual(prepDiff(d, 'B', snap), [], 'rien n\'a changé');
  d.items[0].lamp_id = 'l61';
  assert.deepEqual(prepDiff(d, 'B', snap), ['N° 1 : lampe CP62 → CP61']);
  d.items[0].lamp_id = 'l62';
  d.showItems.find((r) => r.show_id === 'B' && r.item_id === 1)!.problem = 'en panne';
  assert.match(prepDiff(d, 'B', snap)[0], /indisponible : en panne/);
  d.showItems = d.showItems.filter((r) => !(r.show_id === 'B' && r.item_id === 1));
  assert.match(prepDiff(d, 'B', snap)[0], /n'est plus dans le spectacle/);
  d.showDemands[0].qty = 4;
  assert.ok(prepDiff(d, 'B', snap).includes('Demande PAR64 : 2 → 4'));
  d.showDemands.push({ id: 'd2', show_id: 'B', model_id: 'm', lamp_id: 'l61', qty: 1, missing: 0 } as Data['showDemands'][number]);
  assert.ok(prepDiff(d, 'B', snap).includes('Nouvelle demande : 1 × PAR64 CP61'));
  assert.deepEqual(prepDiff(d, 'B', null), [], 'pas de feuille éditée : aucune alerte');
}
// alertes : une seule notification par écart
{
  const d = base();
  d.showItems.push({ show_id: 'B', item_id: 1, lamp_id: 'l62' } as Data['showItems'][number]);
  d.showPrepSheets = [{ show_id: 'B', taken_at: '2026-11-30T10:00:00Z', taken_by: 'x', content: prepSnapshot(d, 'B'), alert_hash: null, alert_detail: null }];
  assert.deepEqual(prepAlerts(d, T), []);
  d.items[0].lamp_id = 'l61';
  let a = prepAlerts(d, T); assert.equal(a.length, 1); assert.equal(a[0].notify, true);
  d.showPrepSheets[0].alert_hash = a[0].hash; a = prepAlerts(d, T); assert.equal(a[0].notify, false, 'déjà notifié');
  d.items[0].lamp_id = 'l62'; d.items[1].lamp_id = 'l61'; d.showItems.find((r) => r.show_id === 'B')!.problem = 'SAV';
  a = prepAlerts(d, T); assert.equal(a[0].notify, true, 'nouvel écart = nouvelle notification');
  assert.deepEqual(prepAlerts(d, '2027-03-01'), [], 'spectacle terminé : plus d\'alerte');
  assert.notEqual(diffHash(['a']), diffHash(['b']));
}
console.log('stage / prepSheet OK');
