// Répartition d'une demande par zone et par position : logique pure (ni réseau ni écran), donc testable.
import type { Data, ShowDemandSlot } from './types';
import type { Zone } from './zones';

/** Une ligne de répartition : `position` nulle = nombre de la zone entière. */
export interface Slot { zone: Exclude<Zone, ''>; position: string | null; qty: number }
export const ZONE_ORDER: Slot['zone'][] = ['plateau', 'face', 'corbeille'];

/** Répartition enregistrée d'une demande. */
export const slotsOf = (data: Data, demandId: string): Slot[] =>
  (data.showDemandSlots ?? []).filter((s: ShowDemandSlot) => s.demand_id === demandId).map((s) => ({ zone: s.zone, position: s.position, qty: s.qty }));

/** Nombre de projecteurs par zone (lignes sans position). */
export const zoneCount = (slots: Slot[], z: Slot['zone']): number => slots.filter((s) => s.zone === z && s.position === null).reduce((n, s) => n + s.qty, 0);
/** Total réparti dans les zones. */
export const slotsTotal = (slots: Slot[]): number => ZONE_ORDER.reduce((n, z) => n + zoneCount(slots, z), 0);

/** Message d'erreur si la répartition est impossible pour une demande de `qty` projecteurs, sinon null. */
export function validateSlots(slots: Slot[], qty: number): string | null {
  for (const z of ZONE_ORDER) {
    const pos = slots.filter((s) => s.zone === z && s.position !== null).reduce((n, s) => n + s.qty, 0);
    if (pos > zoneCount(slots, z)) return `Zone ${z} : les positions (${pos}) dépassent le nombre de la zone (${zoneCount(slots, z)}).`;
  }
  const tot = slotsTotal(slots);
  return tot > qty ? `La répartition (${tot}) dépasse la quantité demandée (${qty}).` : null;
}

/** Résumé court d'une répartition : « Plateau 8 (P5 : 4, P6 : 2) · Face 4 ». Vide si rien n'est réparti. */
export function slotsText(slots: Slot[], labels: Record<string, string>): string {
  return ZONE_ORDER.filter((z) => zoneCount(slots, z) > 0).map((z) => {
    const det = slots.filter((s) => s.zone === z && s.position !== null).map((s) => `${s.position} : ${s.qty}`);
    return `${labels[z] ?? z} ${zoneCount(slots, z)}${det.length ? ` (${det.join(', ')})` : ''}`;
  }).join(' · ');
}

/** Positions PRÉVUES par la répartition des demandes, pour les projecteurs affectés qui n'ont pas (encore) de position sur la feuille de patch.
 *  Les projecteurs sont interchangeables : pour chaque demande, ceux qui ont déjà une position la gardent (et consomment une place de cette position) ;
 *  les autres prennent les places restantes, dans la zone de leur affectation d'abord, puis n'importe où, par numéro croissant. Résultat : n° → position. */
export function plannedPositions(data: Data, showId: string): Map<number, string> {
  const out = new Map<number, string>();
  for (const d of data.showDemands.filter((x) => x.show_id === showId)) {
    const slots = slotsOf(data, d.id).filter((s) => s.position !== null).map((s) => ({ ...s }));
    if (!slots.length) continue;
    const own = data.showItems.filter((r) => r.show_id === showId && !r.problem && data.items.find((i) => i.id === r.item_id)?.model_id === d.model_id && (!d.lamp_id || r.lamp_id === d.lamp_id))
      .sort((a, b) => a.item_id - b.item_id);
    const posOf = (id: number) => data.patchLines.find((l) => l.show_id === showId && l.item_id === id)?.position ?? '';
    const free: typeof own = [];
    for (const r of own) {
      const p = posOf(r.item_id), s = p ? slots.find((x) => x.position === p && x.qty > 0) : undefined;
      if (s) s.qty--;                       // il a déjà sa position : elle consomme une place
      else if (!p) free.push(r);            // sans position : il prendra une place restante
    }
    for (const pass of [0, 1]) {            // 1re passe : même zone ; 2e passe : n'importe quelle place restante
      for (const r of [...free]) {
        const s = slots.find((x) => x.qty > 0 && (pass === 1 || x.zone === r.zone));
        if (!s) continue;
        s.qty--; out.set(r.item_id, s.position!); free.splice(free.indexOf(r), 1);
      }
    }
  }
  return out;
}
