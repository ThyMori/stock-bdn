// Étape d'un spectacle : étude → prépa → préparé → monté. Logique pure (ni réseau ni écran), donc testable.
import { computeNeeds } from './preAssign';
import { showMounted } from './position';
import type { Data, Show } from './types';

export type Stage = 'etude' | 'prepa' | 'prepare' | 'monte';

/** Texte et style (classe de pastille) de chaque étape. */
export const STAGES: Record<Stage, { label: string; cls: string; hint: string }> = {
  etude: { label: 'Étude', cls: 'auto', hint: 'Demandes seulement : aucun projecteur affecté. L\'appli veille sur les quantités.' },
  prepa: { label: 'Prépa', cls: 'ext', hint: 'Des projecteurs sont affectés, il reste du matériel à préparer.' },
  prepare: { label: 'Préparé', cls: 'ok', hint: 'Tout le matériel demandé est affecté (et scanné en prépa s\'il sortait du stock).' },
  monte: { label: 'Monté', cls: 'run', hint: 'Le spectacle est monté (interrupteur « Monté » ou en cours d\'exploitation).' }
};

/** Étape du spectacle, ou null s'il est terminé et démonté.
 *  Ordre : monté (interrupteur / exploitation) > étape forcée par un régisseur général > calcul automatique :
 *  aucun projecteur affecté = étude ; tout couvert (demandes complètes, plus rien à sortir du stock) = préparé ; sinon prépa. */
export function showStage(data: Data, show: Show, today: string): Stage | null {
  if (showMounted(show, today)) return 'monte';
  if (show.end_date <= today) return null;                                   // terminé, ou dernier jour forcé « démonté » : plus d'étape
  if (show.stage_override === 'prepa' || show.stage_override === 'prepare') return show.stage_override;
  if (!data.showItems.some((r) => r.show_id === show.id)) return 'etude';
  const { demands, needs } = computeNeeds(data, show);
  if (!demands.length) return 'prepa';                                        // des projecteurs mais aucun objectif : on ne peut pas dire « préparé »
  const rest = needs.reduce((n, x) => n + x.n, 0);                           // projecteurs encore à sortir du stock
  return rest === 0 && demands.every((d) => (d.missing ?? 0) === 0) ? 'prepare' : 'prepa';
}
