export type Status = 'dispo' | 'sav' | 'en_pret';
export type Role = 'technicien' | 'regisseur' | 'regisseur_general' | 'admin';

export const STATUSES: Status[] = ['dispo', 'sav', 'en_pret'];
/** État affiché : « utilisé » est calculé (projecteur assigné à un spectacle en cours), il ne se règle pas à la main. */
export type DisplayStatus = Status | 'utilise';
export const DISPLAY_STATUSES: DisplayStatus[] = ['dispo', 'utilise', 'sav', 'en_pret'];
export const DISPLAY_LABEL: Record<DisplayStatus, string> = { dispo: 'Disponible', utilise: 'Utilisé', sav: 'SAV', en_pret: 'En prêt' };
export const STATUS_LABEL: Record<Status, string> = { dispo: 'Disponible', sav: 'SAV', en_pret: 'En prêt' };
export const ROLE_LABEL: Record<Role, string> = { technicien: 'Technicien', regisseur: 'Régisseur', regisseur_general: 'Régisseur général', admin: 'Administrateur' };
export const ROLE_RANK: Record<Role, number> = { technicien: 1, regisseur: 2, regisseur_general: 3, admin: 4 };
export const ROLES: Role[] = ['technicien', 'regisseur', 'regisseur_general', 'admin'];

export interface Family { id: string; name: string }
export interface ItemType { id: string; name: string }
export interface Socket { id: string; name: string }
export interface FilterSize { id: string; label: string; sheets_lee: number | null; sheets_rosco: number | null }
export interface Lamp { id: string; name: string; power_w: number | null; temp_k: number | null; socket_id: string | null }
export interface Model {
  id: string; name: string; family_id: string | null; type_id: string | null;
  filter_size_id: string | null; socket_id: string | null; notice_url: string | null;
}
export interface Item {
  id: number; model_id: string; lamp_id: string | null; status: Status; status_at: string;
  last_service: string | null; note: string | null; pending?: boolean;
  /** Pastille bleue : projecteur stocké au 3e (et non dans les dessous) quand il ne joue pas. */
  blue_dot?: boolean;
  /** État affiché (calculé) : « utilisé » si assigné à un spectacle en cours et disponible. */
  eff?: DisplayStatus;
}
/** Palette des spectacles (identique à show_palette() en base). */
export const SHOW_COLORS: [string, string][] = [['#1d4ed8', 'Bleu'], ['#0f766e', 'Sarcelle'], ['#7e22ce', 'Violet'], ['#c2410c', 'Orange'], ['#be185d', 'Rose'],
  ['#4d7c0f', 'Olive'], ['#78350f', 'Brun'], ['#4338ca', 'Indigo'], ['#475569', 'Ardoise'], ['#0e7490', 'Cyan']];
export const showColor = (s: { color?: string | null }): string => s.color ?? '#475569';
export interface Show { stage_override?: 'prepa' | 'prepare' | null; id: string; name: string; color?: string | null; start_date: string; end_date: string; note: string | null; created_by_label?: string | null;
  /** Interrupteur monté / démonté forcé à la main, et moment où il l'a été (voir src/position.ts). */
  mounted?: boolean; mounted_at?: string | null }
import type { PatchLine } from './patch';
export interface ShowRegisseur { show_id: string; user_id: string; label: string | null }
export interface ShowPost { id: string; show_id: string | null; kind?: 'show' | 'admin' | 'general'; author_id: string | null; author_label: string | null; body: string; created_at: string; edited_at: string | null }
/** Gélatines : couleurs proposées (ordre = ordre de tri dans la liste de prépa) et teinte d'aperçu. Identique à gel_colors() en base. */
export const GEL_COLORS: [string, string][] = [['Rouge', '#d62828'], ['Orange', '#f77f00'], ['Ambre', '#f2a900'], ['Jaune', '#f4d400'], ['Vert', '#2a9d3f'], ['Bleu', '#1d4ed8'],
  ['Violet', '#7e22ce'], ['Rose', '#e75a9b'], ['Correction (CTO/CTB)', '#9aa5b1'], ['Diffusion', '#d8d8d8'], ['Neutre (ND)', '#6b6b6b'], ['Autre', '#8d6e63']];
export const gelCss = (c: string): string => GEL_COLORS.find(([n]) => n === c)?.[1] ?? '#8d6e63';
export interface ShowGel { id: string; show_id: string; item_id: number; ref: string; color: string }
export interface ShowItem { show_id: string; item_id: number; lamp_id: string | null; added_by_label?: string | null; demand_id?: string | null; pinned?: boolean; problem?: string | null; zone?: string }
/** Projecteur retiré (ou signalé) d'un spectacle à venir parce qu'il est devenu indisponible. `kept` = pas retiré (déjà patché). */
/** Lampes apportées par un tiers pour un spectacle (ex. 12 × CP95 prêtées par la Cie X). */
export interface ShowLampLoan { id: string; show_id: string; lamp_id: string; qty: number; provider: string }
/** Feuille de prépa mémorisée à son édition (voir prepSheet.ts) + dernière alerte notifiée. */
export interface ShowPrepSheet { show_id: string; taken_at: string; taken_by: string; content: unknown; alert_hash: string | null; alert_detail: string | null }
export interface ShowRemoval { id: string; show_id: string; item_id: number; model_id: string | null; lamp_id: string | null; zone: string; reason: string; kept: boolean; was_complete: boolean; created_at: string; push_sent_at: string | null }
/** Matériel prêté / loué pour combler un manque (une fiche par prêt ou location). */
export interface ShowExternal { id: string; show_id: string; demand_id: string; kind: 'pret' | 'location'; provider: string; qty: number; delivery_date: string; return_date: string; note?: string | null }
/** Demande de matériel d'un spectacle (modèle + lampe pour les PAR + quantité) ; `missing` = projecteurs que l'on n'arrive pas à fournir. */
/** Substitution : une part d'une demande couverte par un autre modèle de projecteur. */
export interface ShowSubstitution { id: string; show_id: string; demand_id: string; model_id: string; qty: number }
/** Gélatine demandée sur une demande : `qty` projecteurs de la demande la reçoivent (sans n° de projecteur). */
export interface ShowDemandGel { id: string; show_id: string; demand_id: string; ref: string; color: string; qty: number }
export interface ShowDemand { id: string; show_id: string; model_id: string; lamp_id: string | null; qty: number; missing: number; available?: number | null }
/** Répartition d'une demande : `position` nulle = nombre de la zone entière ; sinon détail par position (somme ≤ nombre de la zone). */
export interface ShowDemandSlot { id: string; show_id: string; demand_id: string; zone: 'plateau' | 'face' | 'corbeille'; position: string | null; qty: number }
export interface Fault {
  id: string; item_id: number; description: string | null; reported_by?: string | null; reported_by_label: string | null;
  reported_at: string; resolved_at: string | null; resolved_by_label?: string | null; resolution: string | null; pending?: boolean;
  keep_until?: string | null; keep_show?: string | null; keep_immo?: string | null;   // panne non bloquante : dernier jour d'usage, spectacle suivi, SAV planifié
}
/** Info ajoutée ou description modifiée sur une panne (la déclaration et la résolution sont dans Fault). */
/** Immobilisation d'un projecteur (agenda) : prêt ou SAV. Sans closed_date = en cours ; sans end_date = fin non connue. */
export interface Immo {
  id: string; item_id: number; kind: 'pret' | 'sav' | 'show'; show_id?: string; who: string | null; note: string | null;
  start_date: string; end_date: string | null; closed_date: string | null; created_by_label?: string | null; pending?: boolean;
}
export interface AppLog { id: number; at: string; actor?: string | null; actor_label: string | null; kind: string; message: string }
export interface FaultLog {
  id: string; fault_id: string; kind: 'note' | 'edit'; text: string; old_text: string | null;
  by_label: string | null; at: string; pending?: boolean;
}
export interface ItemEvent {
  id: string; item_id: number; kind: 'status' | 'fault' | 'fault_resolved';
  status: Status | null; note: string | null; created_by_label: string | null; at: string;
}
export interface Profile { id: string; email: string; role: Role; active: boolean; first_name: string; last_name: string }
export const fullName = (p: { first_name?: string; last_name?: string; email: string }): string =>
  [p.first_name, p.last_name].map((s) => (s ?? '').trim()).filter(Boolean).join(' ') || p.email;
export interface AccountRow extends Profile { confirmed: boolean; last_sign_in_at: string | null }

export interface Data {
  families: Family[]; types: ItemType[]; sockets: Socket[]; filterSizes: FilterSize[];
  lamps: Lamp[]; models: Model[]; items: Item[]; faults: Fault[]; faultLog: FaultLog[]; immos: Immo[]; shows: Show[]; showItems: ShowItem[]; showRegisseurs: ShowRegisseur[]; showPosts: ShowPost[]; showGels: ShowGel[]; showDemands: ShowDemand[]; showDemandSlots: ShowDemandSlot[]; showExternals: ShowExternal[]; showSubstitutions: ShowSubstitution[]; showDemandGels: ShowDemandGel[]; patchLines: PatchLine[]; showRemovals: ShowRemoval[]; showLampLoans: ShowLampLoan[]; showPrepSheets: ShowPrepSheet[];
}
export const EMPTY_DATA: Data = {
  families: [], types: [], sockets: [], filterSizes: [], lamps: [], models: [], items: [], faults: [], faultLog: [], immos: [], shows: [], showItems: [], showRegisseurs: [], showPosts: [], showGels: [], showDemands: [], showDemandSlots: [], showExternals: [], showSubstitutions: [], showDemandGels: [], patchLines: [], showRemovals: [], showLampLoans: [], showPrepSheets: []
};

/** Action faite sur l'appareil, mise en file d'attente tant que le serveur ne l'a pas confirmée. */
export type Op =
  | { id: string; kind: 'status'; item: number; status: Status; note?: string; who?: string; from?: string; until?: string; at: string }
  | { id: string; kind: 'fault'; item: number; description: string; at: string; keep?: { show: string | null; until: string | null }; sav?: boolean }
  | { id: string; kind: 'resolve'; fault: string; resolution?: string; at: string }
  | { id: string; kind: 'fault_note'; fault: string; text: string; at: string }
  | { id: string; kind: 'fault_edit'; fault: string; description: string; at: string }
  | { id: string; kind: 'lamp'; item: number; lamp: string; at: string };

export interface Rejected { op: Op; message: string }
