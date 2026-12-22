# How to write and respond

Avoid em dashes everywhere. In responses, in thinking, in comments. Prefer shorter more human-like sentences.

# Session Memory

- At the start of every session, read `.gemini-memory/INDEX.md` before doing work. Read any linked notes that match the current task.
- When finishing a session or completing a meaningful task, save a brief note under `.gemini-memory/sessions/yyyy-MM-dd-slug.md` (what changed, decisions made, open items). Update durable topic notes in `.gemini-memory/` if we learned new project or user facts, and add a one-line link in `.gemini-memory/INDEX.md`.
- Keep `.gemini-memory/INDEX.md` short and current. Do not touch `.claude-memory/` (treat it as a read-only historical archive if older context is ever needed).

# Git Workflow

- Commit and push freely without asking. Land directly on `main` unless asked for a branch or PR.
- Commit locally as you complete each coherent unit of work, and push only once the whole task is done (each push to `main` triggers a new Docker image build).
- End every commit you make with a `Co-Authored-By` trailer signed with your Gemini model name, e.g.:
  `Co-Authored-By: Gemini Neon <gemini@yap.local>` (or `Gemini Carbon`, etc.). Keep foreign trailers on external PRs or cherry-picks untouched.

# Yap: Codebase Guide & Architecture Reference

Self-hosted real-time chat for small communities, inspired by Discord aesthetics. Frictionless login, customizable, great with media, fast and polished on both desktop and phone (PWA).

Single-server ASP.NET Core (`.NET 11`) backend with an in-memory authoritative state model, optional SQLite write-behind persistence, SignalR live session hub, resumable `tus` uploads, and a framework-free, zero-build vanilla JS/CSS PWA client.

# Coding Principles

## Core Values
- **Simplicity**: Prefer straightforward solutions over over-engineered ones.
- **Maintainability**: Keep code easy to change. Avoid tight coupling and keep each module focused on its single responsibility (e.g. `hub.js` owns only the SignalR connection and its lifecycle; avoid two-way state coupling).
- **Understandability**: Write for the next developer (including future you).
- **Elegance**: Minimal moving parts, clear intent, no unnecessary complexity.

When in doubt, choose the simpler path. Refactor when patterns emerge, not for hypothetical needs.

## Comments in Code Explain "Why"
Write comments in short active-voice sentences to record what the code cannot show:
- **Record the "why"**: the constraint, bug, or trade-off that shaped the code.
- **Guard invariants at the line**: when a line looks removable or odd but is deliberate (`pointer-events: none`, a static class attribute JS owns, an inverse filename rule, race-condition guards, lock scope boundaries, ordering dependencies, compatibility shims), explain it right at that line.
- **Keep it in the code**, not only in docs or commit messages.

## Desktop (Pointer) + Phone (Touch) Are Both First-Class
Yap is **not** a desktop app shrunk for mobile. Both desktop (mouse/keyboard) and phone (touch/PWA) are first-class targets, with split markup, JS, and CSS:
- **Pickers & Menus (`<= 600px` `phone` in `overlays.js`):** Separate floating Emoji and GIF popouts on desktop vs. a combined bottom-sheet Emoji+GIF picker on phone; floating context/pin/attach menus become bottom sheets with safe-area padding on phone.
- **Navigation & Search (`<= 768px` `narrow` in `sidebar.js`):** Permanent right sidebar, inline header search, and hover profile popouts on desktop vs. slide-over right sidebar, full-screen search, and modal profile cards on narrow screens.
- **Pointer vs. Touch (`@media (hover: none)`):** Hover action toolbars, hover gutter timestamps, and `Enter`-to-send on pointer devices vs. tap-to-reveal (`5s`) action bars, persistent admin gears, `Enter`-for-newline (Send button sends), and `>= 16px` secondary inputs (preventing auto-zoom) on touch devices.
- **Mandatory Rule:** Whenever you build a feature, modify UI/UX, or fix a bug, **always inspect, implement, and verify both desktop/pointer and phone/touch paths.** Never ship a change that handles only one.

## Responsiveness on Slow & High-Latency Connections
Real users connect over **very slow, high-latency, or flaky networks**:
- **Never block UI on network round-trips** when optimistic state or local cache can respond immediately (IndexedDB `snapshot.js` zero-RTT cold start, `outbox.js` immediate pending rows, local draft persistence).
- **Preserve resumability & idempotency:** Message sends stay idempotent over HTTP and media uploads stay resumable via `tus` so drops and retries never duplicate or lose work.
- **Avoid payload bloat & visual jank:** Respect conditional/build-stamped payloads (`emojiImages`, Service Worker shell/emoji/media cache), serve lightweight thumbnails/posters first, honor `prefers-reduced-motion`, and keep the `400ms` anti-flicker delay (`250ms` on GIFs) before spinners.

## Testing & Verification Rules

These rules apply to dev sessions. A **Test Implementer** session follows its own prompt for writing, repairing, and running tests.

### 1. Fast Dev Loop (Default)
- **Do NOT run existing test suites** (unit, integration, or E2E) during normal development unless explicitly asked.
- **Do NOT write or modify automated tests** during normal feature or bug-fix work unless explicitly asked.
  - Exception: mechanical edits to keep the build green (renames, changed signatures). Never change assertions.
- Verify **only** what you changed:
  - Run fast static checks (compile, build, typecheck).
  - Run the app/code and verify your change directly.
  - For non-trivial web UI changes, use **Playwright** to inspect the running UI (flow works, no console/network errors). Live verification only; do not commit Playwright test files during the dev loop. Skip Playwright for trivial edits (copy, minor styling).
  - For non-UI changes, run the app directly or use the closest equivalent.
- Always set explicit timeouts on verification commands so nothing hangs.
- In your reply, state what you verified and how, and plainly state what you did not verify.
- Once verified (and after adding any `tests-backlog/` proposal per section 2), commit + push or open a PR per the active workflow.

### 2. Proposing Tests (`tests-backlog/`)
Instead of writing tests in the dev loop, leave a short black-box E2E proposal for the standalone **Test Implementer**:
- **When to log:** Only for new user-visible features, changed user flows, or user-reported bug fixes. **Skip** trivial changes (copy edits, minor styling, pure internal refactors).
- **Where & naming:** One file per proposal in `tests-backlog/yyyy-MM-dd-slug-name.txt`. Repo files only; do not open GitHub issues for them.
- **Commit it with the change** so history links the proposal to the code.
- **Do not touch other proposals:** Never edit or delete proposals from other sessions. Only the Test Implementer removes them.
- **Keep it black-box and brief** (no internal function names or mock details):

```text
Change: <1-line summary of what changed>
Preconditions: <starting state / user role / seed data needed>
User Flow: <step-by-step real user actions in the app>
Expected Result: <verifiable visible UI state, persisted data, or API effect>
Edge Cases: <optional; a specific edge or failure case worth a check>
Bug Repro: <bug fixes only; the steps that showed the bug before the fix>
```

### 3. Running the Test Suite (On Demand Only)
- Only run automated test suites when explicitly asked.
- Enforce hard timeouts (both per-test and overall command timeout).
- **Reporting:** In interactive sessions, report results in the reply. In unattended runs, file one GitHub issue per failed flow (check open issues first to avoid duplicates).
- **On failure:** Report the failure. Do not start repairing tests or code unless asked.

## What Yap Is (Product Mental Model)

- **Live Single-Community Hangout (Not an Async Messenger):** Each deployment hosts **one** community (`10` to `2,000+` members; no multi-server switcher rail), centered on real-time shared rooms (`#lobby` default + admin-ordered rooms with optional admin-only posting, pin rules, and history cutoffs) plus unencrypted 1-on-1 DMs (including the `@ping` system bot).
- **Frictionless Passwordless Identity:** Lowercase `@username` (`2-23` chars) only, with no passwords, emails, or phone numbers. First user becomes Admin. Returning users sign in via **Smart Login** on familiar networks, personal login links (`color-animal-1234`), or invite links (open, invite, or admin-approval registration gates).
- **Fun, Customizable & Polished:** Randomized phrase pools (`FunnyTexts`) across login, typing, join/leave, headers, and placeholders; drop-in custom `:shortcode:` emojis (`Data/custom-emojis/`); Twemoji rendering (`3em` jumbo emoji-only messages); server & personal GIF libraries (Klipy + custom packs); 11 built-in themes (including the 13-scene solar/time-of-day **Tea House** theme); and `14px` to `20px` root font scaling (`rem` layout scales while pixel controls/hit targets stay fixed).
- **Rich, Self-Contained Media & Interactions:** Replies, edits, deletes, custom/standard emoji reactions, up to 6 pins per conversation, accent/case-insensitive search (quoted whole-word match + jump-to-message), `1-10` image inline galleries with lightbox, inline videos, waveform voice messages (up to 5 min), and async link previews that download/cache supported social videos (TikTok/YouTube/etc.) for inline playback.
- **Distinct Two-Column Frame:** Desktop uses a **left main column** (`flex: 1`) + **fixed `240px` right sidebar** (`ROOMS` + unified `PEOPLE`/DMs list, swapped for search results when searching), a **top-right header status/account pill** (no bottom-left user bar), and a **`3px` context accent strip** below the header (**turquoise** in rooms/settings, **purple** in DMs). Welcome (`/`), `/login` + `/verify` + `/invite`, `/admin`, and 404 are standalone full-viewport screens. Installable PWA (carrying the session across first launch) with unread badges, sound alerts, and Web Push.

---

## Directory Map

```text
Yap/
├── CONFIG_README.md            # Configuration & Data/ override guide
├── Yap.slnx                    # Solution file
├── themes/                     # Asset/CSS generators (patterns/, teahouse/gen_theme_css.py)
├── vapidgen.cs                 # Standalone C# script for WebPush VAPID keys
└── Yap/                        # Main ASP.NET Core Web project
    ├── Program.cs              # Composition root, startup load order, static-file pipeline, routes
    ├── appsettings.json        # Default config (superseded at runtime if Data/appsettings.json exists!)
    ├── Configuration/          # ServerConfig.cs, PersistenceSettings.cs
    ├── Data/                   # Runtime state: appsettings.json, yap.db, *-settings.json, custom-emojis/,
    │                           #   branding/, welcome/, media-cache/, gif-cache/, RequestLogs/
    ├── Endpoints/              # Minimal API groups, ChatHub.cs, ChatHubBroadcaster.cs, ShellEndpoints.cs
    ├── Extensions/             # PersistenceServiceExtensions.cs, OutboundFetchExtensions.cs (SSRF guard)
    ├── Helpers/                # IpHelper, TrustedProxies, TextFold, UsernameRules, FileProviderWithout...
    ├── Middleware/             # RequestLoggingMiddleware.cs
    ├── Migrations/             # EF Core SQLite migrations
    ├── Models/                 # Domain & DTO types: Accounts/, Admin/, Chat/, Gifs/, Media/, Notifications/
    ├── Services/               # Singleton domain services:
    │   ├── Accounts/           # UserService, SignInService, YapCookieAuthHandler, AccessLinkService, ThemeRegistry...
    │   ├── Admin/              # DiagnosticsCollectorService, LoadCounters, LoadMetrics, ProxyWatch, UserActionLogService
    │   ├── Chat/               # ChatService, MessageMapper, SystemBotService, LinkPreviewService, MediaCacheService...
    │   ├── Emoji/              # CustomEmojiService, EmojiImages
    │   ├── Gifs/               # GifService (+ .Library), KlipyGifProvider, GifFfmpegHelper, GifAdminSettingsService
    │   ├── Media/              # ImageService (ImageSharp), VideoService, VoiceService, UploadPaths, MediaCleanupService...
    │   ├── Notifications/      # PushNotificationService, NotificationSettingsService, PushSubscriptionStore...
    │   ├── Persistence/        # ChatDbContext, PersistenceWriter, Loads.cs, Writes.cs
    │   └── Presence/           # PresenceService (10s sweep), Session
    └── wwwroot/                # Zero-build static SPA
        ├── index.html          # Shell page + inline pre-paint theme/sun script + all <template id="t-*">
        ├── service-worker.js   # Templated offline shell/emoji/media cache + Web Push + background sync
        ├── app.css, themes.css # Base tokens (:root), reset, theme overrides
        ├── themes/teahouse.css # Generated Tea House scene CSS (DO NOT hand-edit)
        ├── css/                # Ordered global stylesheets (see css/README.md!)
        ├── js/                 # Plain ES modules (auto-mapped with ?v= build stamps by ShellAssets.cs)
        │   ├── main.js         # Boot sequence, page mounting, frame vs standalone switching
        │   ├── store.js        # Single reactive client state + on()/changed() pub-sub
        │   ├── router.js       # History API router + in-page history steps
        │   ├── hub.js, api.js  # SignalR client wrapper & fetch wrapper
        │   ├── sender.js, upload.js, push.js, pwa.js, notify.js, session.js, update.js, scene.js
        │   ├── offline/        # IndexedDB (db.js), bootstrap/tail/draft cache (snapshot.js), outbox.js
        │   ├── pages/          # chat.js, login.js, invite.js, verify.js, settings.js, channel-settings.js, admin.js
        │   ├── render/         # dom.js (clone/icon), text.js (markdown/emoji), avatar.js, badge.js, thumb.js, time.js
        │   └── ui/             # frame.js, sidebar.js, timeline.js, message.js, composer.js, search.js, pins.js,
        │                       #   emoji-picker.js, gif-picker.js, gif-library.js, gallery.js, video.js, voice.js,
        │                       #   recorder.js, overlays.js, confirm.js, tooltip.js, entry.js
        └── lib/                # Vendored browser libs (SignalR, tus-js-client)
```

---

## Core Backend Architecture & Rules

### 1. Memory-First State + Async Write-Behind Persistence
- **Singleton Services Own State:** Every domain service (`UserService`, `ChatService`, `PresenceService`, `NotificationSettingsService`, `GifService`, `AccessLinkService`, etc.) is a singleton holding live state in memory. Reads and mutations happen in memory without waiting on disk I/O.
- **Strict Startup Hydration Order (`Program.cs`):**
  1. `InitializePersistenceAsync()` (applies EF Core SQLite migrations when `ChatSettings:Persistence:Enabled` is `true`)
  2. `UserService.LoadUsersAsync()`
  3. `AccessLinkService.LoadAsync()`
  4. `NotificationSettingsService.InitializeAsync()`
  5. `ChatService.InitializeAsync()`
  6. `VideoService` & `VoiceService` instantiation (runs `ffmpeg` probe up front)
  7. `GifService.InitializeAsync()` -> `ChatService.RefreshPinMedia()` -> `VideoPosterBackfill.Start()`
  8. `PushSubscriptionStore.InitializeAsync()` -> `SystemBotService.InitializeAsync()`
- **Write-Behind Queue (`PersistenceWriter`):**
  - Services mutate memory first, then call `PersistenceWriter.Enqueue(Write)` (commits up to 500 writes/tx, calling `db.ChangeTracker.Clear()` after each write to avoid $O(N^2)$ tracking) or `PersistenceWriter.EnqueueCoalesced(key, Write)` (flushed every 2s for latest-value rows like `ChannelReadState`).
  - When persistence is disabled, `PersistenceWriter` is a no-op and everything runs in memory.
  - Host shutdown timeout is 60s (`Program.cs`), and `PersistenceWriter.StopAsync` drains all queued and coalesced writes before exit.
- **EF Core Model Rule (`ChatDbContext.cs`):**
  - **Never** use a bare `HasConversion` on `List<T>` properties. Always use `StoreAsJsonList<T>` (or `StoreAsJson<T>` for immutable optional records) so EF Core gets a `ValueComparer` and does not drop list mutations or emit warning 10620.

### 2. Configuration & `Data/` Precedence
- If `Yap/Data/appsettings.json` exists, `Program.cs` **replaces** `Yap/appsettings.json` in `builder.Configuration.Sources` (preventing .NET array-index merging). If `Data/` exists without it, `Yap/appsettings.json` is copied there on first run.
- **Gotcha:** Editing `Yap/appsettings.json` will **not** affect a local environment that already has `Yap/Data/appsettings.json`. Update both or edit `Data/appsettings.json` when testing config changes.
- Admin runtime settings live in separate JSON files in `Yap/Data/`: `registration-settings.json`, `bot-settings.json`, `gif-settings.json`, `link-preview-settings.json`, and `push-subscriptions.json`.

### 3. Transport Split: SignalR (`/hub`) vs HTTP (`/api`)
- **JSON Wire Convention:** Minimal APIs and SignalR both serialize enums as `camelCase` strings (`JsonStringEnumConverter(JsonNamingPolicy.CamelCase)`). `MessageMapper` is the single mapper from `ChatMessage` to `MessageDto`.
- **SignalR (`ChatHub` + `ChatHubBroadcaster`):**
  - `ChatHub` (`/hub`, `[Authorize]`) is stateless per call; sessions live in `PresenceService`.
  - Handles: `OpenRoom`, `OpenDm`, `Leave`, `Older`, `Around`, `Search`, `MarkRead`, `Typing`, `Heartbeat`, `ReportLoad`, `BeaconNonce`, `SetStatus`, `React`, `Edit`, `Delete`, `Pin`, `Unpin`, `EmojiUsed`.
  - Rooms use SignalR groups (`channel:{id}`); DMs target the two participant users directly.
  - `ChatHubBroadcaster` (`BackgroundService`) subscribes to domain service events and pushes updates via `IHubContext<ChatHub>`.
- **HTTP Endpoints:**
  - `GET /api/bootstrap` (`BootstrapEndpoints`): Anonymous callers get `{ config: { projectName }, texts }`; signed-in callers get full `BootstrapDto` (user, config, themes, texts, rooms, users, presence, DMs, unreads, mutes, recent/quick emojis, favorite GIFs, stamp-conditional `emojiImages`). Refreshes the 1-year auth cookie (`YapCookieAuthHandler`).
  - `POST /api/channels/{channelId}/messages` & `POST /api/dm/{username}/messages` (`MessagesEndpoints`): **Sending messages is always HTTP, never SignalR**, idempotent on `(senderId, clientId)`, so offline outbox and Service Worker sync work without a hub. Media URLs must pass `UploadPaths.IsUploadUrl`.
  - Other groups: `SignInEndpoints` (passwordless/smart login, verify, invite claim), `RoomsEndpoints` (`/api/rooms`), `AccountEndpoints` (`/api/account`), `GifEndpoints` (`/api/gifs`), `TusEndpoints` (`/api/tus` resumable uploads), `PushEndpoints` (`/api/push`), `PwaEndpoints` (`/manifest.webmanifest` tokenized `start_url` & `/pwa-launch`), `AdminEndpoints` (`/api/admin/...`), `BeaconEndpoints`.

### 4. Static Files, Security & SSRF Guards
- **Upload Isolation (`Program.cs`):** `/uploads` enforces a strict extension allowlist (`jpg`, `jpeg`, `png`, `gif`, `webp`, `mp4`, `webm`, `mov`, `avi`, `mkv`, `m4a`) + `X-Content-Type-Options: nosniff` + `FileProviderWithout` (hiding `tus-temp` from `/uploads` and `/uploads` from `wwwroot`). **Never** allow active document types (`.html`, `.svg`, `.js`, `.xml`, `.pdf`) in `/uploads`.
- **Outbound HTTP (`OutboundFetchExtensions.cs`):** `LinkPreview`, `MediaFetch`, and `Klipy` `HttpClient`s use `.FetchesPublicAddressesOnly()` (`NetworkSecurityHelper` / `SafeRedirectHandler`) to block private/loopback IPs on every hop.
- **Reverse Proxies (`IpHelper` / `TrustedProxies` / `ProxyWatch`):** Only proxies in `ChatSettings:TrustedProxies` (plus loopback and auto-refreshed Cloudflare ranges) may supply forwarded client IPs; untrusted `X-Forwarded-For` triggers `ProxyWatch` warnings and disables smart IP login.

---

## Core Frontend Architecture & Rules (`Yap/wwwroot/`)

### 1. Build-Stamped Shell & Zero-Build Modules
- `Yap.csproj` generates `BuildInfo.Time` (`yyyy-MM-dd-HHmm` UTC) before compile.
- `ShellEndpoints.cs` + `ShellAssets.cs` scan `wwwroot/js/` and CSS folders, injecting `{{build}}`, `{{project}}`, `{{importmap}}` (`./foo.js` -> `/js/foo.js?v=<build>`), `{{modulepreload}}`, `{{shell}}`, and `{{routes}}` into `index.html` and `/service-worker.js` (per-request in `Development`, cached in `Production`).
- **Adding a JS file:** Any `.js` file under `wwwroot/js/` is auto-added to the importmap and modulepreloads.
- **Adding a client route:** Update `Endpoints/ShellEndpoints.cs` (`Routes`), `wwwroot/js/router.js` (`patterns`), `wwwroot/js/main.js` (`pages` + `framed`/`anonymous`), and if auth-sensitive, `session.js`, `update.js`, and `service-worker.js` (`SERVER_FIRST`).

### 2. Single Store, Offline-First Boot & Templates
- **State (`js/store.js`):** Single `state` object mutated only via `store.js` functions firing `changed(part, detail)` to `on(part, fn)` subscribers. UI modules subscribe and render without duplicating state.
- **Startup (`js/main.js` + `js/offline/`):** Reads cached bootstrap from IndexedDB (`snapshot.js`) for zero-RTT paint, connects `hub.js` (refreshing bootstrap), restores drafts, and mounts either `frame.js` (`chat`, `settings`, `channel-settings`) or standalone pages (`login`, `verify`, `invite`, `admin`). Outgoing messages queue in IndexedDB (`outbox.js` / `sender.js`) and render immediately as pending rows.
- **Templates & Icons (`index.html` + `js/render/dom.js`):** Templates live in `index.html` (`<template id="t-...">`) and clone via `clone('t-name')`. Icons live in `<template id="t-icons">` and inline via `<svg data-icon="name">` or `icon('name')` (do **not** use `<use href="#...">`, which breaks under `<base href="/">` on non-root routes).

### 3. Stylesheet Cascade & Token Conventions (`wwwroot/css/README.md`)
- All CSS is global and loaded upfront in `index.html` in a **load-bearing order**:
  `app.css` -> `themes.css` -> `themes/teahouse.css` -> `frame.css` -> `search.css` -> `pickers.css` -> `timeline.css` -> `composer.css` -> `message.css` -> `signin.css` -> `pages.css` -> `admin.css` -> `channel-settings.css` -> `settings.css`.
- **Theme Tokens Only:** Always use CSS variables (`var(--token)`) and `color-mix(in srgb, var(--token) 15%, transparent)`. Never hardcode theme colors. On `--accent-primary` backgrounds, use `var(--accent-ink)` (not `white` or `--text-white`, which is dark in light themes).
- **Root Class Scoping:** Prefix colliding selectors with their container root class (`.page-admin`, `.page-settings`, `.page-channel`, `.page-login`, `.chat-header`, `.users-sidebar`, `.message-group`, `.message-input-container`, `.emoji-picker`, `.gif-picker`, `.gif-library`). Never put `.page-*` on `<body>`.
- **Responsive Breakpoints:** `<= 768px` (`narrow` in `sidebar.js`: slide-over sidebar, dedicated search screen) and `<= 600px` (`phone` in `overlays.js`: bottom-sheet menus/pickers). Touch rules use `@media (hover: none)`.
- **Generated Theme CSS:** `wwwroot/themes/teahouse.css` is generated by `themes/teahouse/gen_theme_css.py`. Edit the Python generator, not the CSS output.
