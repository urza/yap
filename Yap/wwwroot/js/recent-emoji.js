// Blended frequent + recent emoji of the account (PK-07): one path for a composer picker tap, a reaction picker
// pick, a sent message and an edit.
//
// Keeps unsent uses under 'pendingEmoji' in IndexedDB kv so offline picks survive reloads until the next connect.

import * as store from './store.js';
import * as hub from './hub.js';
import * as db from './offline/db.js';
import { extractPickerEmojis } from './render/text.js';

const PENDING_KEY = 'pendingEmoji';
let pendingEmojis = [];
let flushing = false;

function syncOverlay(inFlightLen = 0, targetSeq = 0) {
  store.syncPendingEmojiOverlay(pendingEmojis, inFlightLen, targetSeq);
}

store.on('user', () => {
  if (!store.state.user) {
    pendingEmojis = [];
    syncOverlay();
  }
});

// Runs beside GET /api/bootstrap on every connect (hub.js), so a pending flush adds no round trip.
hub.onConnected(() => {
  syncOverlay();
  return flushPendingEmojis();
});

async function flushPendingEmojis() {
  if (flushing || !pendingEmojis.length || !hub.connected()) return;
  flushing = true;
  const batch = pendingEmojis.slice();
  const targetSeq = store.currentEmojiSeq() + 1;
  syncOverlay(batch.length, targetSeq);
  const result = await hub.invoke('emojisUsed', batch);   // returns { error }, never throws
  flushing = false;
  if (result?.error || !store.state.user) {
    syncOverlay();
    return;                                               // stays in pendingEmojis for the next connect
  }
  // Slice off only the confirmed batch so uses added while the call was in flight are sent once, not counted twice.
  pendingEmojis = pendingEmojis.slice(batch.length);
  syncOverlay();
  if (!pendingEmojis.length) db.del(db.STORES.kv, PENDING_KEY);
  else {
    db.put(db.STORES.kv, pendingEmojis, PENDING_KEY);
    flushPendingEmojis();
  }
}

// Called from picker click, reaction picker, composer send() and message edit: catches its own errors so it can never abort a send or tap.
export function recordEmojis(emojis) {
  try {
    const list = store.compactEmojis(emojis);
    if (!store.state.user || !list.length) return;
    pendingEmojis = store.boundEmojiQueue([...pendingEmojis, ...list]);
    syncOverlay();
    db.put(db.STORES.kv, pendingEmojis, PENDING_KEY);     // db.js resolves null on failure and never rejects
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
    const valid = store.boundEmojiQueue(stored);
    if (!valid.length) return;
    pendingEmojis = store.boundEmojiQueue([...valid, ...pendingEmojis]);
    syncOverlay();
    flushPendingEmojis();                                 // connect() may have finished while db.get was in flight
  } catch (e) { console.warn('restorePendingEmojis', e); }
}
