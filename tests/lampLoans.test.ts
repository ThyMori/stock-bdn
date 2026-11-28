// Tests des lampes prêtées (logique pure).
import assert from 'node:assert/strict';
import { loanMismatch, loanRows, noLampCount } from '../src/lampLoans';
import { EMPTY_DATA } from '../src/types';

const d = structuredClone(EMPTY_DATA);
d.lamps = [{ id: 'l95', name: 'CP95' }, { id: 'sans-lampe', name: 'Sans lampe' }] as typeof d.lamps;
d.showDemands = [{ id: 'd1', show_id: 'S', model_id: 'm', lamp_id: 'sans-lampe', qty: 3, missing: 0 }] as typeof d.showDemands;
d.showLampLoans = [{ id: 'a', show_id: 'S', lamp_id: 'l95', qty: 3, provider: 'Cie X' }, { id: 'b', show_id: 'T', lamp_id: 'l95', qty: 1, provider: '' }];
assert.deepEqual(loanRows(d, 'S').map((r) => r.text), ['3 × CP95 prêtées par Cie X']);
assert.equal(loanRows(d, 'T')[0].text, '1 × CP95 prêtée');
assert.equal(noLampCount(d, 'S'), 3);
assert.equal(loanMismatch(d, 'S'), null);                       // 3 prêtées pour 3 sans lampe : cohérent
d.showLampLoans[0].qty = 2;
assert.match(loanMismatch(d, 'S')!, /il en manque 1/);
d.showLampLoans[0].qty = 5;
assert.match(loanMismatch(d, 'S')!, /2 en trop/);
assert.equal(loanMismatch(d, 'Z'), null);                       // rien du tout : pas d'avertissement
console.log('lampLoans OK');
