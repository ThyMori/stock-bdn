import { notifyPrepChanges, notifyRemovals } from './push';
import { friendlyError } from './netError';
import { get, set, del } from 'idb-keyval';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { applyPending, isTransient, uuid } from './logic';
import { EMPTY_DATA, ROLE_RANK } from './types';
import type { Data, Op, Profile, Rejected, Role, Status } from './types';
import type { PatchLine } from './patch';

interface State {
  data: Data;            // dernier état connu du serveur
  pending: Op[];         // actions faites mais pas encore confirmées
  rejected: Rejected[];  // actions refusées par le serveur (droits, projecteur supprimé…)
  profile: Profile | null;
  session: Session | null;
  online: boolean;
  syncing: boolean;
  lastPull: string | null;
  error: string | null;
}

export const state: State = {
  data: EMPTY_DATA, pending: [], rejected: [], profile: null, session: null,
  online: navigator.onLine, syncing: false, lastPull: null, error: null
};

const listeners = new Set<() => void>();
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => fn());

/** Données à afficher = serveur + actions en attente. */
export const view = (): Data => applyPending(state.data, state.pending);
/** Peut agir sur ce spectacle : régisseur général et au-dessus, ou régisseur assigné. */
export const canActShow = (showId: string): boolean =>
  can('regisseur_general') || (can('regisseur') && !!state.profile && state.data.showRegisseurs.some((r) => r.show_id === showId && r.user_id === state.profile!.id));
export const can = (min: Role): boolean => !!state.profile && ROLE_RANK[state.profile.role] >= ROLE_RANK[min];

// ---------- persistance locale (IndexedDB) ----------
async function persist() {
  await Promise.all([
    set('snapshot', { data: state.data, lastPull: state.lastPull }),
    set('pending', state.pending),
    set('rejected', state.rejected)
  ]);
}

export async function loadLocal() {
  const [snap, pending, rejected, profile] = await Promise.all([
    get('snapshot'), get('pending'), get('rejected'), get('profile')
  ]);
  if (snap) { state.data = { ...EMPTY_DATA, ...snap.data }; state.lastPull = snap.lastPull ?? null; }
  state.pending = pending ?? [];
  state.rejected = rejected ?? [];
  state.profile = profile ?? null;
}

export async function clearLocal() {
  await Promise.all(['snapshot', 'pending', 'rejected', 'profile'].map((k) => del(k)));
  state.data = EMPTY_DATA; state.pending = []; state.rejected = []; state.profile = null; state.lastPull = null;
  emit();
}

// ---------- lecture serveur ----------
export async function loadProfile(userId: string) {
  const { data, error } = await supabase.from('profiles').select('id,email,role,active,first_name,last_name').eq('id', userId).maybeSingle();
  if (error) throw error;
  if (data) { state.profile = data as Profile; await set('profile', state.profile); }
}

/** Accès révoqué par un administrateur : on efface les données de l'appareil et on déconnecte. */
export async function handleRevoked() {
  try { sessionStorage.setItem('revoked', '1'); } catch { /* ignore */ }
  await supabase.auth.signOut().catch(() => {});
  await clearLocal();
  location.hash = '#/';
  location.reload();
}

let lastSavSync = 0;   // dernière activation des SAV planifiés (au plus une fois toutes les 5 minutes)
export async function pull() {
  if (state.session) {
    await loadProfile(state.session.user.id);
    if (state.profile && state.profile.active === false) { await handleRevoked(); throw new Error('Accès révoqué'); }
    if (Date.now() - lastSavSync > 300000) {   // un SAV planifié (panne non bloquante) a pu commencer : le projecteur passe à « SAV » ; sans effet ni erreur si rien à faire ou base pas à jour
      lastSavSync = Date.now();
      try { await supabase.rpc('activate_scheduled_sav'); } catch { /* hors ligne : tant pis */ }
    }
  }
  // Lecture d'une table PAR PAGES de 1000 lignes (limite du serveur : sans cela, au-delà de 1000 lignes la fin de la table est coupée en silence,
  // ex. les lignes de patch du spectacle le plus récent). Chaque page est triée par le tri demandé puis par la clé de la table (ordre stable d'une page à l'autre).
  const KEYS: Record<string, string[]> = { show_items: ['show_id', 'item_id'], show_regisseurs: ['show_id', 'user_id'], show_prep_sheets: ['show_id'] };
  const q = (t: string) => {
    let sort: { col: string; opts?: { ascending?: boolean } } | null = null;   // tri demandé par l'appelant
    const run = async () => {
      const rows: unknown[] = [];
      for (let from = 0; ; from += 1000) {
        let b = supabase.from(t).select('*');
        if (sort) b = b.order(sort.col, sort.opts);
        for (const k of KEYS[t] ?? ['id']) b = b.order(k);
        const { data, error } = await b.range(from, from + 999);
        if (error) return { data: null, error };
        rows.push(...(data ?? []));
        if (!data || data.length < 1000) break;                                  // dernière page
      }
      return { data: rows as never[], error: null };   // typé par l'appelant (comme avant)
    };
    const api = {
      order(col: string, opts?: { ascending?: boolean }) { sort = { col, opts }; return api; },
      then: <A, B>(ok: (v: Awaited<ReturnType<typeof run>>) => A, ko?: (e: unknown) => B) => run().then(ok, ko)
    };
    return api;
  };
  const [fam, typ, soc, fs, lamps, models, items, faults, flog, imm, shw, shi, shr, shp, sgl, sdm, sex, ssb, sdg, ptl, sds, srm, sll, spp] = await Promise.all([
    q('families').order('name'), q('item_types').order('name'), q('sockets').order('name'),
    q('filter_sizes').order('label'), q('lamps').order('name'), q('models').order('name'),
    q('items').order('id'), q('faults').order('reported_at', { ascending: false }), q('fault_log').order('at'), q('immos').order('start_date'), q('shows').order('start_date'), q('show_items'), q('show_regisseurs'), q('show_posts').order('created_at', { ascending: false }), q('show_gels'), q('show_demands'), q('show_externals'), q('show_substitutions'), q('show_demand_gels'), q('patch_lines'), q('show_demand_slots'), q('show_removals'), q('show_lamp_loans'), q('show_prep_sheets')
  ]);
  for (const r of [fam, typ, soc, fs, lamps, models, items, faults, flog]) if (r.error) throw r.error;
  // agenda : si la table n'existe pas encore (base pas à jour), l'appli reste utilisable sans lui
  if (imm.error && imm.error.code !== '42P01' && imm.error.code !== 'PGRST205') throw imm.error;
  state.data = {
    families: fam.data as Data['families'], types: typ.data as Data['types'], sockets: soc.data as Data['sockets'],
    filterSizes: fs.data as Data['filterSizes'], lamps: lamps.data as Data['lamps'], models: models.data as Data['models'],
    items: items.data as Data['items'], faults: faults.data as Data['faults'], faultLog: flog.data as Data['faultLog'], immos: (imm.error ? [] : imm.data) as Data['immos'],
    shows: (shw.error ? [] : shw.data) as Data['shows'], showItems: (shi.error ? [] : shi.data) as Data['showItems'],
    showRegisseurs: (shr.error ? [] : shr.data) as Data['showRegisseurs'],
    showPosts: (shp.error ? [] : shp.data) as Data['showPosts'],
    showGels: (sgl.error ? [] : sgl.data) as Data['showGels'],
    showDemands: (sdm.error ? [] : sdm.data) as Data['showDemands'],
    showExternals: (sex.error ? [] : sex.data) as Data['showExternals'],
    showSubstitutions: (ssb.error ? [] : ssb.data) as Data['showSubstitutions'],
    showDemandGels: (sdg.error ? [] : sdg.data) as Data['showDemandGels'],   // table absente (base pas à jour) : liste vide   // table absente (base pas à jour) : liste vide
    patchLines: (ptl.error ? [] : ptl.data) as Data['patchLines'],
    showDemandSlots: (sds.error ? [] : sds.data) as Data['showDemandSlots'],   // table absente (base pas à jour) : liste vide
    showRemovals: (srm.error ? [] : srm.data) as Data['showRemovals'],         // table absente (base pas à jour) : aucune alerte
    showPrepSheets: (spp.error ? [] : spp.data) as Data['showPrepSheets'],      // table absente (base pas à jour) : aucune alerte de prépa
    showLampLoans: (sll.error ? [] : sll.data) as Data['showLampLoans']        // table absente (base pas à jour) : aucune lampe prêtée
  };
  state.lastPull = new Date().toISOString();
  await persist();
  void notifyPrepChanges(state.data);   // la feuille de prépa d'un spectacle ne correspond plus à la réalité : on prévient (une seule fois par écart)
  void notifyRemovals(state.data.showRemovals);   // un projecteur vient d'être retiré d'un spectacle : on prévient (une seule fois, côté serveur)
}

// ---------- écriture : file d'attente ----------
async function runOp(op: Op) {
  switch (op.kind) {
    case 'status':
      return supabase.rpc('apply_status', { p_event: op.id, p_item: op.item, p_status: op.status, p_note: op.note ?? null, p_at: op.at,
        p_who: op.who ?? null, p_from: op.from ?? null, p_until: op.until ?? null });
    case 'fault':
      return op.sav
        ? supabase.rpc('report_fault_sav', { p_id: op.id, p_item: op.item, p_description: op.description, p_at: op.at })   // panne bloquante : SAV immédiat
        : op.keep
        ? supabase.rpc('report_fault_keep', { p_id: op.id, p_item: op.item, p_description: op.description, p_at: op.at, p_show: op.keep.show, p_until: op.keep.until })   // panne non bloquante + SAV planifié
        : supabase.rpc('report_fault', { p_id: op.id, p_item: op.item, p_description: op.description, p_at: op.at });
    case 'resolve':
      return supabase.rpc('resolve_fault', { p_event: op.id, p_fault: op.fault, p_resolution: op.resolution ?? null, p_at: op.at });
    case 'fault_note':
      return supabase.rpc('add_fault_note', { p_id: op.id, p_fault: op.fault, p_note: op.text, p_at: op.at });
    case 'lamp':
      return supabase.rpc('set_lamp', { p_item: op.item, p_lamp: op.lamp });
    case 'fault_edit':
      return supabase.rpc('edit_fault', { p_id: op.id, p_fault: op.fault, p_description: op.description, p_at: op.at });
  }
}

let again = false;
export async function sync(): Promise<void> {
  if (!state.session || !navigator.onLine) return;
  if (state.syncing) { again = true; return; }
  state.syncing = true; state.error = null; emit();
  try {
    let blocked = false;
    while (state.pending.length) {
      const op = state.pending[0];
      const { error } = await runOp(op);
      if (error) {
        if (isTransient(error)) {
          if (/jwt/i.test(error.message) || (error as { code?: string }).code === 'PGRST301') await supabase.auth.refreshSession().catch(() => {});
          blocked = true; break;
        }
        state.rejected.push({ op, message: error.message });
      }
      state.pending.shift();
      await persist();
    }
    if (!blocked) await pull();
  } catch (e) {
    state.error = friendlyError((e as Error).message || 'Synchronisation impossible');
  } finally {
    state.syncing = false; emit();
    if (again) { again = false; void sync(); }
  }
}

async function enqueue(op: Op) {
  state.pending.push(op);
  await persist();
  emit();
  void sync();
}

const now = () => new Date().toISOString();
export const setStatus = (item: number, status: Status, extra: { note?: string; who?: string; from?: string; until?: string } = {}) =>
  enqueue({ id: uuid(), kind: 'status', item, status, note: extra.note?.trim() || undefined, who: extra.who?.trim() || undefined,
    from: extra.from || undefined, until: extra.until || undefined, at: now() });

/** Agenda : ajout / correction / suppression d'une période (en ligne uniquement). Renvoie un message d'erreur ou null. */
export async function immoCall(fn: 'add_immo' | 'edit_immo' | 'delete_immo', params: Record<string, unknown>): Promise<string | null> {
  return (await rpcCall(fn, params)).error;
}

/** Appel serveur direct (spectacles, agenda…) : en ligne uniquement ; recharge les données ensuite. */
/** Range une ligne de patch enregistrée dans les données locales (sans rechargement ni redessin) : sinon, en quittant la feuille puis en y revenant,
 *  elle se relit depuis une copie ancienne (celle de la dernière synchro) et les saisies récentes semblent perdues. */
export function upsertPatchLine(line: PatchLine): void {
  const list = state.data.patchLines, i = list.findIndex((l) => l.id === line.id);
  state.data = { ...state.data, patchLines: i >= 0 ? list.map((l, k) => (k === i ? { ...line } : l)) : [...list, { ...line }] };
  void persist();
}
export async function rpcCall(fn: string, params: Record<string, unknown>): Promise<{ error: string | null; data: unknown }> {
  if (!navigator.onLine) return { error: 'Cette action demande une connexion.', data: null };
  const { data, error } = await supabase.rpc(fn, params);
  if (error) return { error: friendlyError(error.message, true), data: null };
  await pull(); emit();
  return { error: null, data };
}
export const reportFault = (item: number, description: string, keep?: { show: string | null; until: string | null }) =>
  enqueue({ id: uuid(), kind: 'fault', item, description: description.trim(), at: now(), ...(keep ? { keep } : {}) });
/** Panne bloquante : le projecteur passe en SAV tout de suite (technicien et plus ; file d'attente, fonctionne hors ligne). */
export const reportFaultSav = (item: number, description: string) =>
  enqueue({ id: uuid(), kind: 'fault', item, description: description.trim(), at: now(), sav: true });
export const resolveFault = (fault: string, resolution?: string) =>
  enqueue({ id: uuid(), kind: 'resolve', fault, resolution: resolution?.trim() || undefined, at: now() });

/** Change la lampe d'un PAR (file d'attente : fonctionne aussi hors ligne). */
export const setLamp = (item: number, lamp: string) => enqueue({ id: uuid(), kind: 'lamp', item, lamp, at: now() });
export const addFaultNote = (fault: string, text: string) =>
  enqueue({ id: uuid(), kind: 'fault_note', fault, text: text.trim(), at: now() });
export const editFault = (fault: string, description: string) =>
  enqueue({ id: uuid(), kind: 'fault_edit', fault, description: description.trim(), at: now() });

export async function dismissRejected(i: number) { state.rejected.splice(i, 1); await persist(); emit(); }

// ---------- session ----------
export function setSession(s: Session | null) { state.session = s; emit(); }
export function setOnline(v: boolean) { state.online = v; emit(); }
export { emit };
