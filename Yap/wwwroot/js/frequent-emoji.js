// Blended frequent + recent emoji of the account (PK-07): one path for a composer picker tap, a reaction picker
// pick, a sent message and an edit.
//
// The server is the single owner of frecency scoring (EmojiFrecency.cs). This module queues unsent uses under
// 'pendingEmoji' in IndexedDB kv so offline picks survive reloads until reconnect, and exposes displayFrequent()
// as an idempotent tail overlay on top of store.state.emoji.frequent (the clean server-confirmed base).

import * as store from './store.js';
import * as hub from './hub.js';
import * as db from './offline/db.js';
import { extractPickerEmojis } from './render/text.js';

const PENDING_KEY = 'pendingEmoji';
const MAX_DISPLAY = 40;     // mirrors EmojiFrecency.MaxDisplay on the server (PK-07)
const MAX_FREQUENT = 32;    // mirrors EmojiFrecency.MaxFrequent on the server (PK-07)
const MAX_BATCH = 100;      // mirrors EmojiFrecency.MaxBatch on the server

let inFlight = [];          // batch currently awaiting hub.invoke('emojisUsed')
let pending = [];           // unsent uses queued behind inFlight (or waiting offline)
let session = 0;            // incremented on sign-out so a late invoke reply cannot touch the next account

store.on('user', () => {
  if (!store.state.user) {
    session++;
    inFlight = [];
    pending = [];
  }
});

// Runs beside GET /api/bootstrap on every connect (hub.js), so a pending flush adds no round trip.
hub.onConnected(() => flushPendingEmojis());

// Deduplicates a single message, edit or pick batch, keeping the last occurrence of up to 40 valid strings in order.
function compactEmojis(list) {
  const seen = new Set();
  const out = [];
  for (let i = list.length - 1; i >= 0 && out.length < MAX_DISPLAY; i--) {
    const e = list[i];
    if (typeof e === 'string' && e.length > 0 && e.length <= 64 && !seen.has(e)) { seen.add(e); out.push(e); }
  }
  return out.reverse();
}

// Validates and bounds the offline queue across multiple sends without collapsing repeated uses across messages.
function boundQueue(list) {
  const valid = [];
  for (const e of list) {
    if (typeof e === 'string' && e.length > 0 && e.length <= 64) valid.push(e);
  }
  return valid.length > MAX_BATCH ? valid.slice(-MAX_BATCH) : valid;
}

function persistPending() {
  const all = inFlight.length ? boundQueue([...inFlight, ...pending]) : pending;
  if (all.length) db.put(db.STORES.kv, all, PENDING_KEY);     // db.js resolves null on failure and never rejects
  else db.del(db.STORES.kv, PENDING_KEY);
}

async function flushPendingEmojis() {
  if (inFlight.length || !pending.length || !hub.connected()) return;
  const s = session;
  inFlight = pending;
  pending = [];
  const result = await hub.invoke('emojisUsed', inFlight);     // returns { error }, never throws
  if (s !== session || !store.state.user) return;
  if (result?.error) {
    pending = boundQueue([...inFlight, ...pending]);
    inFlight = [];
    persistPending();                                          // stays on disk for the next connect
    return;
  }
  inFlight = [];
  persistPending();
  if (pending.length) flushPendingEmojis();                    // uses arrived while the call was in flight
}

// Picker grid to display (PK-07, PK-51): keeps the server's top 32 frequent staples in place and prepends any
// unconfirmed local picks not already in those 32 into the bottom recent tail. Set-based and idempotent, so
// overlapping bootstrap, me and emojisUsed responses never duplicate or drop cells.
export function displayFrequent() {
  // Fallback to emoji.recent so a pre-deploy cached bootstrap snapshot still paints offline before first reconnect.
  const base = store.state.emoji?.frequent ?? store.state.emoji?.recent ?? [];
  const local = inFlight.length ? [...inFlight, ...pending] : pending;
  if (!local.length) return base;

  const frequent = base.slice(0, MAX_FREQUENT);
  const seen = new Set(frequent);
  const tailLimit = MAX_DISPLAY - frequent.length;
  const localTail = [];
  for (let i = local.length - 1; i >= 0 && localTail.length < tailLimit; i--) {
    const e = local[i];
    if (!seen.has(e)) { seen.add(e); localTail.push(e); }
  }
  const baseTail = base.slice(MAX_FREQUENT).filter(e => !seen.has(e));
  return [...frequent, ...localTail, ...baseTail].slice(0, MAX_DISPLAY);
}

// Called from composer picker tap, reaction picker add, composer send() and message edit: catches its own errors
// so it can never abort a send or tap.
export function recordEmojis(emojis) {
  try {
    const list = compactEmojis(emojis);
    if (!store.state.user || !list.length) return;
    pending = boundQueue([...pending, ...list]);
    persistPending();
    flushPendingEmojis();
  } catch (e) { console.warn('recordEmojis', e); }
}

export async function recordTextEmojis(text, exclude = null) {
  try {
    const emojis = await extractPickerEmojis(text);
    const fresh = exclude?.size ? emojis.filter(e => !exclude.has(e)) : emojis;
    if (fresh.length) recordEmojis(fresh);
  } catch (e) { console.warn('recordTextEmojis', e); }
}

export async function recordEditedEmojis(before, after) {
  try {
    const next = await extractPickerEmojis(after);
    if (!next.length) return;
    const had = new Set(await extractPickerEmojis(before));
    const added = next.filter(e => !had.has(e));
    if (added.length) recordEmojis(added);
  } catch (e) { console.warn('recordEditedEmojis', e); }
}

// Start the disk read early at boot so it runs alongside loadBootstrap and loadDrafts (C1-52).
export function prefetchPendingEmojis() {
  return db.get(db.STORES.kv, PENDING_KEY).catch(() => null);
}

// Called once by main.js after applyBootstrap of the stored copy, rather than in hub.connect(), so reconnect
// retries never wait on disk and no await stands between connect()'s state check and connection.start().
export async function restorePendingEmojis(prefetched = null) {
  try {
    const stored = await (prefetched ?? db.get(db.STORES.kv, PENDING_KEY));
    if (!Array.isArray(stored) || !stored.length || !store.state.user) return;
    const valid = boundQueue(stored);
    if (!valid.length) return;
    pending = boundQueue([...valid, ...pending]);
    flushPendingEmojis();                                      // connect() may have finished while db.get was in flight
  } catch (e) { console.warn('restorePendingEmojis', e); }
}
