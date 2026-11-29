// Feuille de prépa « figée » : ce qu'elle contenait quand on l'a éditée, et ce qui a changé depuis. Logique pure.
import { positionBefore } from './position';
import type { Data } from './types';

/** Contenu mémorisé à l'édition : les projecteurs repris d'un spectacle déjà monté (ceux qui peuvent changer sans prévenir) et les demandes. */
export interface PrepSnapshot { items: { id: number; lamp: string | null }[]; demands: { key: string; label: string; qty: number }[] }

const lampName = (d: Data, id: string | null) => d.lamps.find((l) => l.id === id)?.name ?? (id ? '?' : 'sans lampe précisée');
const demandLabel = (d: Data, model: string, lamp: string | null) => `${d.models.find((m) => m.id === model)?.name ?? '?'}${lamp ? ' ' + lampName(d, lamp) : ''}`;

/** Instantané du spectacle au moment où l'on édite sa feuille de prépa. */
export function prepSnapshot(data: Data, showId: string): PrepSnapshot {
  const show = data.shows.find((s) => s.id === showId);
  const items = !show ? [] : data.showItems.filter((r) => r.show_id === showId && positionBefore(data, r.item_id, show).kind === 'show')
    .map((r) => ({ id: r.item_id, lamp: data.items.find((i) => i.id === r.item_id)?.lamp_id ?? null })).sort((a, b) => a.id - b.id);
  const demands = data.showDemands.filter((x) => x.show_id === showId).map((x) => ({ key: `${x.model_id}|${x.lamp_id ?? ''}`, label: demandLabel(data, x.model_id, x.lamp_id), qty: x.qty }))
    .sort((a, b) => a.key.localeCompare(b.key));
  return { items, demands };
}

/** Écarts entre la feuille éditée et la situation actuelle (liste vide = la feuille est toujours bonne). */
export function prepDiff(data: Data, showId: string, snap: PrepSnapshot | null | undefined): string[] {
  if (!snap || !Array.isArray(snap.items) || !Array.isArray(snap.demands)) return [];
  const out: string[] = [];
  for (const s of snap.items) {
    const row = data.showItems.find((r) => r.show_id === showId && r.item_id === s.id);
    const cur = data.items.find((i) => i.id === s.id);
    const model = data.models.find((m) => m.id === cur?.model_id)?.name ?? 'projecteur';
    if (!row) { out.push(`N° ${s.id} (${model}) n'est plus dans le spectacle`); continue; }
    if (row.problem) { out.push(`N° ${s.id} (${model}) indisponible : ${row.problem}`); continue; }
    if ((cur?.lamp_id ?? null) !== s.lamp) out.push(`N° ${s.id} : lampe ${lampName(data, s.lamp)} → ${lampName(data, cur?.lamp_id ?? null)}`);
  }
  const now = new Map<string, Data['showDemands'][number]>(data.showDemands.filter((x) => x.show_id === showId).map((x) => [`${x.model_id}|${x.lamp_id ?? ''}`, x]));
  for (const d of snap.demands) {
    const c = now.get(d.key);
    if (!c) out.push(`Demande retirée : ${d.label}`);
    else if (c.qty !== d.qty) out.push(`Demande ${d.label} : ${d.qty} → ${c.qty}`);
    now.delete(d.key);
  }
  for (const [, c] of now) out.push(`Nouvelle demande : ${c.qty} × ${demandLabel(data, c.model_id, c.lamp_id)}`);
  return out;
}

/** Empreinte courte d'une liste d'écarts (pour ne notifier chaque écart qu'une fois). */
export function diffHash(lines: string[]): string {
  let h = 5381; for (const ch of lines.join('\n')) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return h.toString(16);
}

/** Feuilles à signaler : spectacles pas terminés dont la feuille a changé. `notify` = écart pas encore notifié. */
export function prepAlerts(data: Data, today: string): { showId: string; takenAt: string; lines: string[]; hash: string; notify: boolean }[] {
  const out: { showId: string; takenAt: string; lines: string[]; hash: string; notify: boolean }[] = [];
  for (const sh of data.showPrepSheets) {
    const show = data.shows.find((s) => s.id === sh.show_id);
    if (!show || show.end_date < today) continue;
    const lines = prepDiff(data, sh.show_id, sh.content as PrepSnapshot);
    if (!lines.length) continue;
    const hash = diffHash(lines);
    out.push({ showId: sh.show_id, takenAt: sh.taken_at, lines, hash, notify: sh.alert_hash !== hash });
  }
  return out;
}
