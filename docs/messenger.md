# Yap messenger (the next direction of branch `dmonly`)

This document records a design discussion that started on 2026-11-25 and was updated through 2026-12-29. It holds no
implementation plan, and no code changed yet. The branch still works as [dmonly.md](dmonly.md) describes: every
person talks to the admin and to nobody else.

In the new direction, dmonly becomes a standalone messenger in its own repository before coding begins. Users talk
to each other in direct messages and in private groups. The admin is one user with server administration rights.

Each line below has one of four states:

- **Decided.** The owner of the project decided this.
- **Proposed.** An idea or a proposal with no decision yet.
- **Open.** A question with no answer yet.
- **Today.** How the code works today.

## The core offer

- **Decided.** The messenger is Yap for private conversations. It works in the style of Signal, and it has the
  design, the UI and the features of Yap.
- **Decided.** The Yap experience is the offer. It includes GIFs from Klipy, cached video embeds, good media and
  typing indicators.

## First screen

- **Decided.** Every user gets a list of conversations, modelled on the DM screen of the Discord phone app. Each row
  shows the profile picture, the primary name (nickname), the relative time of the last activity, the last line of
  the conversation and an optional row background when the user has a banner.
- **Decided.** This list is the only list of people. A separate friends page does not exist. The search box and the
  "add contact" button sit at the top of the list.
- **Decided.** At the bottom of the conversation list sits a fixed user bar showing the user's own profile picture,
  status and notifications icon. The conversation list scrolls above it while the user bar stays anchored at the
  bottom (visible only on the main screen on phone, and always visible at the bottom of the left panel on desktop).
- **Decided.** Tapping the bottom user bar opens a drop-up menu (richer than Yap's top account menu) showing the
  user's profile picture, status controls, bio, edit profile action and link to Settings.
- **Decided.** Pinned conversations stay at the top of the list, as in Signal, and use the word "pin" and the pin
  icon, the same as a pinned message.
- **Decided.** The messenger uses its own shell layout instead of main's right-sidebar frame. On desktop and web, the
  conversation list panel sits on the left side and the open conversation sits on the right side.
- **Today.** Main already has the data for the list (`ChatService.DmConversations`, made for its right sidebar), and
  places the user status and account pill in the top-right chat header instead of a bottom bar.
- **Today.** The server does not send the last message text of a conversation, and user profiles have no banner
  field.

## Chat header and chat detail

- **Decided.** Because the user's own account menu moved to the bottom of the conversation list, the top header
  inside an open conversation holds only that conversation's controls: the profile picture, the primary name
  (nickname) with a `>` link, the pins button and the search button (plus a back arrow on phone).
- **Decided.** Opening the `>` link opens the Chat Detail page for that conversation, showing its participants,
  shared media and pinned messages. On phone it opens as a full screen, and on desktop it replaces the message area
  in the right pane (with a back arrow to return to the messages, like Yap's Settings page).
- **Today.** Yap has no Chat Detail page for direct messages.

## Archived chats

- **Decided.** A user can manually archive a conversation, as in Signal. An archived conversation leaves the main
  conversation list.
- **Decided.** The user can open the Archived view to read archived conversations and manually unarchive them.
- **Decided.** An archived conversation still receives incoming messages. Settings includes a global "Keep muted
  chats archived" switch (enabled by default, as in Signal): when enabled, an unmuted archived conversation returns
  to the main conversation list on a new message while a muted archived conversation stays in Archived; when
  disabled, every archived conversation returns to the main list on a new message.
- **Today.** No conversation archive exists on main or dmonly.

## Finding people

- **Decided.** Users do not see each other. No public list of accounts exists.
- **Decided.** A user sees only the people who share a conversation with them. This one rule covers direct messages
  and groups.
- **Decided.** A user adds a person with the exact username. This opens a new conversation.
- **Decided.** The username lookup has a rate limit, because an answer shows whether a username exists.
- **Decided.** A new contact can write one message. The other person then accepts, blocks or deletes.
- **Decided.** That first message is text only. The sender sees no profile and no presence before the accept.
- **Decided.** A request from a stranger appears directly in the main conversation list, as in Signal, and the
  conversation opens with the buttons Accept, Block and Delete.
- **Decided.** Delete removes the stranger request without blocking, so that person can send a new request later.
  Block drops all future messages and requests from that account until the user unblocks them in Settings.
- **Decided.** A new user starts with two contacts: the person who invited them, and the bot.
- **Decided.** A user can give a contact a nickname. No other person sees it. Signal and Discord have the same
  feature.
- **Decided.** The server stores the nickname with the account of the user, so every device of the user shows it and
  push notifications use it.
- **Decided.** The nickname replaces the name of the contact everywhere for this user. That includes the list of
  conversations, the messages, the notifications and the groups.
- **Decided.** The nickname is the primary name of the contact. The original username shows in the profile of the
  contact as a secondary line in smaller text.
- **Decided.** The search finds a contact by the nickname and by the username.
- **Today.** dmonly already sends each person a small directory (the admin, the bot, themself).

## Sign-in

- **Decided.** The sign-in must change. It stays without a password, and it becomes more secure than in Yap.
- **Decided.** The passkey comes first. A Nostr key can follow later as a second sign-in method, so an account has
  a list of sign-in methods.
- **Decided.** A Nostr key is only a sign-in method for the account on this server. It is not a portable identity
  that a person carries across servers.
- **Decided.** Smart login is removed.
- **Decided.** Any user can create an invite, and the Admin settings include a global switch so the admin can allow
  invites from all users or restrict invite creation to the admin only.
- **Decided.** A user can generate multiple active single-use invite links at the same time. The invited person opens
  a link, picks a username and sets up a passkey.
- **Decided.** Each single-use invite stops working after the first passkey exists (or later, the first Nostr key).
- **Decided.** A second device signs in with a synced passkey, or with a QR code that the phone confirms.
- **Decided.** For a lost passkey, the admin makes a new invite for the account.
- **Today.** Smart login signs a device in with the username alone, on a network that the account used before.
- **Today.** Each user has one link. It is the login link, and an unused link is the invite.
- **Today.** Passkeys are built on the branch `worktree-passkeys`. That branch is not merged.

## Conversation theme

- **Decided.** A user can set a theme for one conversation (the background and the colours), as in Signal. The
  different look shows quickly which conversation is open.
- **Decided.** The theme of a conversation shows only for the user who set it.
- **Decided.** The server stores the user's per-conversation theme choice so every device of that user shows the same
  look.
- **Decided.** A user can offer their theme of a conversation to the other person. The offer is a special message
  with the button "Use this look", and it stays in the history.
- **Today.** One theme applies to the whole app.

## App lock and chat lock

- **Decided.** The feature names are "App lock" for locking the whole app and "Chat lock" for locking individual
  conversations. The UI text keeps lock passcodes separate from a pinned message and a pinned conversation.
- **Decided.** Chat lock lets the user lock selected conversations behind an optional passcode.
- **Decided.** A conversation with Chat lock stays in the main conversation list with its preview text hidden, prompts
  for the lock passcode when opened and uses generic text in push notifications.
- **Decided.** App lock lets the user lock the whole app after it was closed or inactive for a set time.
- **Decided.** App lock and Chat lock share one lock passcode, with a separate second passcode for duress. Signing out
  and signing back in with a passkey resets a forgotten local lock passcode.
- **Decided.** Entering the duress passcode wipes local data on the device, signs out and notifies the server (queued
  if the device is currently offline).
- **Decided.** When the server receives a duress notice, it signs out all devices of that account, suppresses push
  notifications and returns fake error responses everywhere when a client tries to restore conversations or run app
  logic for an admin-configurable period (one hour by default), so the app appears broken to an attacker.
- **Decided.** The duress fake-error window ends automatically when the timer expires, and the admin can also clear it
  early in the Admin panel.

## Encryption

- **Decided.** The experience comes before the highest security. Chats are not end-to-end encrypted, and the UI
  says so.
- **Decided.** There is one type of chat. A split into "secret chats" and normal chats is rejected.
- **Decided.** Full-chat encryption is excluded from this initial build and remains parked for future investigation,
  under the rule that it must not take away a part of the Yap experience.

## The bot

- **Decided.** The bot stays. Each user has the bot as a contact with its own conversation.
- **Today.** On dmonly, the bot writes inside the person's conversation with the admin.

## Groups

- **Decided.** Rooms do not come back. A group is a private conversation for more than two people, modelled on
  Signal.
- **Decided.** A group is never public.
- **Decided.** Private group chats are part of the initial messenger work instead of a later phase.
- **Decided.** Group chats are kept as a separate conversation type with a member list, unless a unified
  conversation model is clearly superior during implementation planning.
- **Decided.** Any user can create a group, and any member of a group can add or remove members and edit the group
  profile (name and optional photo).
- **Decided.** A member can add only their accepted contacts to a group, and added contacts join the group directly.
- **Decided.** A newly added group member sees only messages sent after they joined, matching Signal.
- **Decided.** The members of a group see each other inside the group, also when they are not 1-on-1 contacts.
- **Decided.** The server admin manages accounts, invites and server health (including deleting accounts), and never
  sees private DMs or private groups unless participating in them.
- **Today.** The code has no member list. A room on main is open to every account, and a direct message stores two
  people.

## Repository and implementation plan

- **Decided.** The messenger splits into its own repository before coding begins, so Yap and the messenger can each
  be structured in the best way for their own design. Extension seams on main for cherry-picking are not needed.
- **Decided.** The implementation sequence stays open for the session that writes the implementation plan.
- **Open.** What name will the new repository and application use (to be chosen when splitting the repository)?
- **Today.** On main, any two users can already talk in a direct message.
- **Today.** On dmonly, a pair is valid only with the admin on one side (`ChatService.GetOrCreateDm`), and the
  directory and presence are limited to the admin.
