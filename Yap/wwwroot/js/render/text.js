// Message text to DOM nodes. The only transformations are links (MR-12, MR-13) and emoji (MR-15 to MR-17):
// Unicode emoji become images from one set, ":shortcode:" becomes a pack image, the rest is text nodes
// (MR-10). Nothing here uses innerHTML. The file also holds the random pick of a configured text (pick, fill,
// GEN-12), the retry of an image that did not load (imageFailed), and safeHref for a URL from the server.

import { el } from './dom.js';

// One random pick from a configured list, with {0} {1} filled in; the caller keeps it while its context lasts (GEN-12).
export function pick(list, fallback, ...args) { return fill(pickTemplate(list, fallback), ...args); }

// The pick alone, unfilled: for a caller that keeps the template and fills in a value that can change (the room header).
export function pickTemplate(list, fallback) {
  const texts = Array.isArray(list) && list.length ? list : [fallback];
  return texts[Math.floor(Math.random() * texts.length)] || fallback;
}

export function fill(text, ...args) { return text.replace(/\{(\d)\}/g, (_, i) => args[+i] ?? ''); }

// The emoji matcher of the old server renderer, kept as it was: it decides what is "an emoji".
const EMOJI = /(?:[✀-➿]|(?:\ud83c[\udde6-\uddff]){2}|[\ud800-\udbff][\udc00-\udfff]|[#-9]️?⃣|㊙|㊗|〽|〰|Ⓜ|\ud83c[\udd70-\udd71]|\ud83c[\udd7e-\udd7f]|🆎|\ud83c[\udd91-\udd9a]|\ud83c[\udde6-\uddff]|\ud83c[\ude01-\ude02]|🈚|🈯|\ud83c[\ude32-\ude3a]|\ud83c[\ude50-\ude51]|‼|⁉|[▪-▫]|▶|◀|[◻-◾]|©|®|™|ℹ|🀄|[☀-⛿]|⬅|⬆|⬇|⬛|⬜|⭐|⭕|⌚|⌛|⌨|⏏|[⏩-⏳]|[⏸-⏺]|🃏|⤴|⤵|[←-⇿])/g;
const SKIN_TONE = /^[\ud83c][\udffb-\udfff]/;      // U+1F3FB..1F3FF
const ZWJ = '‍';
const VS16 = '️';

// One emoji sequence: a match, then any run of skin tone, ZWJ + next emoji, variation selectors (MR-15).
// Returns [{ text } | { emoji }] segments.
function splitEmoji(text) {
  const out = [];
  let last = 0;
  EMOJI.lastIndex = 0;
  let m;
  while ((m = EMOJI.exec(text))) {
    const start = m.index;
    let end = start + m[0].length;
    for (;;) {
      const rest = text.slice(end);
      if (rest.startsWith(VS16)) { end += 1; continue; }
      const tone = SKIN_TONE.exec(rest);
      if (tone) { end += tone[0].length; continue; }
      if (rest.startsWith(ZWJ)) {
        EMOJI.lastIndex = 0;
        const next = EMOJI.exec(rest.slice(1));
        if (next && next.index === 0) { end += 1 + next[0].length; continue; }
      }
      break;
    }
    if (start > last) out.push({ text: text.slice(last, start) });
    out.push({ emoji: text.slice(start, end) });
    last = end;
    EMOJI.lastIndex = end;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

// Twemoji's file name: hex code points joined with "-", FE0F dropped unless the sequence has a ZWJ.
function twemojiName(emoji) {
  const hasZwj = emoji.includes(ZWJ);
  const points = [];
  for (const ch of emoji) {
    const cp = ch.codePointAt(0);
    if (cp === 0xfe0f && !hasZwj) continue;
    points.push(cp.toString(16));
  }
  return points.join('-');
}

// The self-hosted override's file name: every code point, FE0F kept, padded to four digits.
function overrideName(emoji) {
  return [...emoji].map(ch => ch.codePointAt(0).toString(16).padStart(4, '0')).join('-');
}

let images = null;           // { twemojiBase, overridesBase, overrides: Set }
let packs = new Map();       // shortcode -> url

// Called with the bootstrap's emojiImages (store.js), before the first paint: the stored copy carries them, so no
// row is ever drawn with the device's own emoji font and then redrawn (GEN-20). Null before any bootstrap: text.
export function useImages(rules) {
  images = rules && { ...rules, overrides: new Set(rules.overrides) };
  packs = new Map(rules?.packs.flatMap(p => p.emojis.map(e => [e.shortcode, e.url])) ?? []);
}

function emojiUrl(emoji) {
  if (!images) return null;
  const key = overrideName(emoji);
  if (images.overrides.has(key)) return `${images.overridesBase}/${key}.png`;
  return `${images.twemojiBase}/${twemojiName(emoji)}.svg`;
}

// <span class="emoji-slot"><img class="emoji" ...></span>: the size classes are emoji-inline (names, 1em), emoji-text
// (1.2em), emoji-big (emoji-only rows, 3em) and emoji-pill (18px). The slot carries the size too (emoji-slot-big), because
// app.css sizes the image and the glyph from the slot. Eager by default so emoji never pop in while reading (MR-18).
// data-glyph is the device's own emoji. The slot draws it in place of an image that is still on its way after a second
// (app.css): on a slow link, or with no network at all, the row shows the emoji instead of an empty box (MR-15). The
// image's load hides the glyph for good: Twemoji's SVGs have clear corners, and the glyph would show through them.
export function emojiImage(emoji, size = 'text', { lazy = false } = {}) {
  const src = emojiUrl(emoji);
  if (!src) return document.createTextNode(emoji);
  // crossorigin: the CDN answers with CORS headers, so the service worker can store a real response, not an opaque one.
  const img = el('img', { class: `emoji emoji-${size}`, src, alt: emoji, draggable: 'false', crossorigin: 'anonymous', loading: lazy ? 'lazy' : null, onerror: imageFailed, onload: imageLoaded });
  return el('span', { class: `emoji-slot emoji-slot-${size}`, 'data-glyph': emoji }, img);
}
function imageLoaded(event) { event.target.parentElement.classList.add('loaded'); }

// An image that did not arrive (a poor connection, a short outage of the CDN, the device offline) would stay a
// broken picture or a grey box for as long as the row is on screen: the browser never retries an <img> on its own.
// The service worker only caches a good answer, so a retry is a real second chance. Retries at growing delays
// while the device believes it is online (a poor connection keeps the hub up, so nothing else would fire), then
// a retry when the network comes back (hub.js calls retryFailedImages). Emoji, gallery images and GIFs share it
// (MR-15, MR-24); message.js passes it as the onerror of its pictures.
const RETRY_DELAYS = [3000, 10000, 30000];
const failed = new Set();
export function imageFailed(event) {
  const img = event.target;
  const attempts = (Number(img.dataset.attempts) || 0) + 1;
  img.dataset.attempts = attempts;
  const delay = RETRY_DELAYS[attempts - 1];
  if (delay && navigator.onLine) { setTimeout(() => reload(img), delay); return; }
  failed.add(img);
}
function reload(img) { if (img.isConnected) { const src = img.src; img.removeAttribute('src'); img.src = src; } }

// Every image that failed and is still on screen loads again, with its attempts reset so the delays start over.
// Called when the connection returns.
export function retryFailedImages() {
  for (const img of failed) { delete img.dataset.attempts; reload(img); }
  failed.clear();
}

// The same slot as emojiImage, for the layout; a pack image has no glyph of the device's own, so the slot stays empty
// while the image is on its way.
export function packImage(shortcode, size = 'text', { lazy = false } = {}) {
  const url = packs.get(shortcode);
  if (!url) return null;
  const img = el('img', { class: `emoji emoji-${size} emoji-custom`, src: url, alt: `:${shortcode}:`, draggable: 'false', loading: lazy ? 'lazy' : null, onerror: imageFailed });
  return el('span', { class: `emoji-slot emoji-slot-${size}` }, img);
}

const SHORTCODE = /:([a-zA-Z0-9_-]+):/g;

// Text and emoji only, no links: display names, room names, the typing strip, the reply quote (MR-03, MR-32).
export function inline(text, size = 'inline') {
  const nodes = [];
  for (const part of splitShortcodes(text)) {
    if (part.shortcode) { nodes.push(packImage(part.shortcode, size) ?? document.createTextNode(`:${part.shortcode}:`)); continue; }
    for (const seg of splitEmoji(part.text)) nodes.push(seg.emoji ? emojiImage(seg.emoji, size) : document.createTextNode(seg.text));
  }
  return nodes;
}

function splitShortcodes(text) {
  const out = [];
  let last = 0;
  SHORTCODE.lastIndex = 0;
  let m;
  while ((m = SHORTCODE.exec(text))) {
    if (!packs.has(m[1])) continue;                 // an unknown shortcode stays text (MR-17)
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ shortcode: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

// ---- links (MR-12) ----

// A URL from the server as a link target: http and https only, never another scheme (a javascript: link). The link
// cards of a row (MR-19) and of a pin (SH-48) use it.
export const safeHref = url => /^https?:\/\//i.test(url ?? '') ? url : '#';

// Named LINK, not URL: a const named URL would hide the global URL class for the whole module.
const LINK = /(?:https?:\/\/|www\.)[^\s<>"']*[^\s<>"'.,;:!?-]|(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+(?:com|org|net|io|dev|app|co|me|info|edu|gov)\b(?:\/[^\s<>"']*)?/gi;

// Trailing punctuation stays outside the link; a ")" that balances a "(" in the address stays inside.
function trimLink(url) {
  let open = 0, close = 0;
  for (const c of url) { if (c === '(') open++; else if (c === ')') close++; }
  while (close > open && url.endsWith(')')) { url = url.slice(0, -1); close--; }
  while (url.length && '.,:;!?'.includes(url.at(-1))) url = url.slice(0, -1);
  return url;
}

// Addresses in text, as the server finds them for the preview cards.
function findLinks(text) {
  const links = [];
  LINK.lastIndex = 0;
  let m;
  while ((m = LINK.exec(text))) {
    const url = trimLink(m[0]);
    if (!url) continue;
    if (text[m.index - 1] === '@') continue;        // the domain of an e-mail address is not a link (MR-13)
    links.push({ start: m.index, end: m.index + url.length, text: url, href: /^https?:\/\//i.test(url) ? url : `https://${url}` });
  }
  return links;
}

// The message body: links as <a>, emoji and pack images, plain text between. Returns the nodes and whether
// the message is emoji only (MR-16). Line breaks stay as text; CSS pre-wraps them (MR-10).
export function messageText(text) {
  const links = findLinks(text);
  const emojiOnly = links.length === 0 && isEmojiOnly(text);
  const size = emojiOnly ? 'big' : 'text';
  const nodes = splitAtLinks(text, links).flatMap(part => part.link
    ? [el('a', { class: 'message-link', href: part.link.href, target: '_blank', rel: 'noopener noreferrer' }, part.link.text)]
    : inline(part.text, size));
  return { nodes, emojiOnly };
}

// The text cut at its links, in text order: { link } for a link, { text } for the text before, between and after.
function splitAtLinks(text, links) {
  const parts = [];
  let last = 0;
  for (const link of links) {
    if (link.start > last) parts.push({ text: text.slice(last, link.start) });
    parts.push({ link });
    last = link.end;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

function isEmojiOnly(text) {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const withoutPacks = trimmed.replace(SHORTCODE, (m, code) => packs.has(code) ? '' : m);
  const withoutEmoji = withoutPacks.replace(EMOJI, '');
  const rest = withoutEmoji.replace(/[️‍\s]|[\ud83c][\udffb-\udfff]/g, '');
  const hadEmoji = withoutPacks !== trimmed || withoutEmoji !== withoutPacks;
  return rest.length === 0 && hadEmoji;
}

// ---- picker emoji extraction for Frequent (PK-07) ----

const TONE_GLOBAL = /\ud83c[\udffb-\udfff]/g;
const MOD_BASE = /^\p{Emoji_Modifier_Base}/u;
const stripFe0f = s => s.replace(/\ufe0f/g, '');

let pickerLoad = null;   // Promise<Map<string, string> | null>, built once on the first message with Unicode emoji

function ensurePickerMap() {
  return pickerLoad ??= import('../data/emoji-list.js')
    .then(m => new Map(m.categories.flatMap(c => c.emojis).map(e => [stripFe0f(e), e])))
    .catch(() => { pickerLoad = null; return null; });
}

function hasPackShortcode(text) {
  SHORTCODE.lastIndex = 0;
  let m;
  while ((m = SHORTCODE.exec(text))) if (packs.has(m[1])) return true;
  return false;
}

function resolvePickerEmoji(seg, byKey) {
  const exact = byKey.get(stripFe0f(seg));
  if (exact) return exact;
  if (seg.match(TONE_GLOBAL)?.length === 1 && MOD_BASE.test(seg) && byKey.has(stripFe0f(seg.replace(TONE_GLOBAL, '')))) return seg;
  return null;
}

// Every picker emoji (or single-skin-tone variant of one) and known :shortcode: in text, outside links, in text order.
export async function extractPickerEmojis(text) {
  if (!text) return [];
  EMOJI.lastIndex = 0;   // EMOJI has /g: reset before .test() so an earlier match cannot make a concurrent call miss
  const hasUnicode = EMOJI.test(text);
  if (!hasUnicode && !hasPackShortcode(text)) return [];
  const byKey = hasUnicode ? await ensurePickerMap() : null;
  const slices = splitAtLinks(text, findLinks(text)).filter(part => !part.link).map(part => part.text);

  const out = [];
  for (const slice of slices) {
    for (const part of splitShortcodes(slice)) {
      if (part.shortcode) { out.push(`:${part.shortcode}:`); continue; }
      if (!byKey) continue;
      for (const seg of splitEmoji(part.text)) {
        if (!seg.emoji) continue;
        const resolved = resolvePickerEmoji(seg.emoji, byKey);
        if (resolved) out.push(resolved);
      }
    }
  }
  return out;
}
