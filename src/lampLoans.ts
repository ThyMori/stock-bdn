// Logique pure des lampes prêtées (aucun accès réseau ni DOM) : textes et contrôle de cohérence.
import { NO_LAMP } from './lamps';
import type { Data } from './types';

/** Une ligne affichable : « 12 × CP95 prêtées par Cie X ». */
export interface LoanRow { id: string; text: string; qty: number; lampId: string }

/** Lignes de lampes prêtées d'un spectacle, triées par nom de lampe. */
export function loanRows(data: Data, showId: string): LoanRow[] {
  const name = (id: string) => data.lamps.find((l) => l.id === id)?.name ?? '?';
  return data.showLampLoans.filter((x) => x.show_id === showId)
    .sort((a, b) => name(a.lamp_id).localeCompare(name(b.lamp_id), 'fr', { numeric: true }) || a.provider.localeCompare(b.provider, 'fr'))
    .map((x) => ({ id: x.id, qty: x.qty, lampId: x.lamp_id, text: `${x.qty} × ${name(x.lamp_id)} ${x.qty > 1 ? 'prêtées' : 'prêtée'}${x.provider ? ' par ' + x.provider : ''}` }));
}

/** Nombre de PAR « sans lampe » demandés ou affectés pour le spectacle (le plus grand des deux). */
export function noLampCount(data: Data, showId: string): number {
  const asked = data.showDemands.filter((d) => d.show_id === showId && d.lamp_id === NO_LAMP).reduce((n, d) => n + d.qty, 0);
  const placed = data.showItems.filter((r) => r.show_id === showId && r.lamp_id === NO_LAMP).length;
  return Math.max(asked, placed);
}

/** Avertissement si le nombre de lampes prêtées ne correspond pas au nombre de PAR sans lampe (null = tout va bien ou rien à comparer). */
export function loanMismatch(data: Data, showId: string): string | null {
  const loans = data.showLampLoans.filter((x) => x.show_id === showId).reduce((n, x) => n + x.qty, 0);
  const bare = noLampCount(data, showId);
  if (!loans && !bare) return null;
  if (loans === bare) return null;
  return bare > loans ? `${bare} PAR sans lampe mais ${loans} lampe${loans > 1 ? 's' : ''} prêtée${loans > 1 ? 's' : ''} : il en manque ${bare - loans}.`
    : `${loans} lampes prêtées pour ${bare} PAR sans lampe : ${loans - bare} en trop.`;
}
