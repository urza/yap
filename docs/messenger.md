# Yap messenger (the next direction of branch `dmonly`)

This document records a design discussion that started on 2026-11-25 and was updated on 2026-12-28. It holds no
implementation plan, and no code changed yet. The branch still works as [dmonly.md](dmonly.md) describes: every
person talks to the admin and to nobody else.

In the new direction, dmonly becomes a standalone messenger in its own repository before coding begins. Users talk
to each other in direct messages and in private groups. The admin is one user with admin rights.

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

- **Decided.** Every user gets a list of conversations. The model is the DM section of the Discord phone app. Each
  entry shows the photo, the name and the last line of the conversation.
- **Decided.** This list is the only list of people. A separate friends page does not exist. Search and "add
  contact" are above the list, and Settings is at the bottom.
- **Decided.** Pinned conversations stay at the top of the list, as in Signal.
- **Decided.** A pinned conversation uses the word "pin" and the pin icon, the same as a pinned message. Signal does
  the same.
- **Decided.** The messenger uses its own shell layout instead of main's right-sidebar frame. On desktop and web, the
  conversation list sits on the left side and the open conversation sits on the right side, matching Signal and
  Discord DMs.
- **Today.** Main already has the data for the list (`ChatService.DmConversations`, made for its right sidebar).
- **Today.** The server does not send the last message text of a conversation.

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
- **Open.** What is the exact difference between Block and Delete on a stranger request (for example, Delete removes
  the request and allows a future request, while Block drops future requests until unblocked in Settings)?
- **Today.** dmonly already sends each person a small directory (the admin, the bot, themself).

## Sign-in

- **Decided.** The sign-in must change. It stays without a password, and it becomes more secure than in Yap.
- **Decided.** The passkey comes first. A Nostr key can follow later as a second sign-in method, so an account has
  a list of sign-in methods.
- **Decided.** A Nostr key is only a sign-in method for the account on this server. It is not a portable identity
  that a person carries across servers.
- **Decided.** Smart login is removed.
- **Decided.** Any user (not only the admin) can create an invite. The invited person opens it, picks a username and
  sets up a passkey.
- **Decided.** The invite stops working after the first passkey exists (or later, the first Nostr key).
- **Decided.** A second device signs in with a synced passkey, or with a QR code that the phone confirms.
- **Decided.** For a lost passkey, the admin makes a new invite for the account.
- **Open.** Can the admin disable user invites globally (or set a per-user invite limit) in the Admin settings?
- **Open.** Can a user generate multiple active single-use invite links at the same time (for example, to invite
  several friends), or only one active unused invite at a time?
- **Today.** Smart login signs a device in with the username alone, on a network that the account used before.
- **Today.** Each user has one link. It is the login link, and an unused link is the invite.
- **Today.** Passkeys are built on the branch `worktree-passkeys`. That branch is not merged.

## Conversation theme

- **Decided.** A user can set a theme for one conversation (the background and the colours), as in Signal. The
  different look shows quickly which conversation is open.
- **Decided.** The theme of a conversation shows only for the user who set it.
- **Decided.** A user can offer their theme of a conversation to the other person. The offer is a special message
  with the button "Use this look", and it stays in the history.
- **Open.** Does the server store a user's per-conversation theme choice so all devices of that user show the same
  look?
- **Today.** One theme applies to the whole app.

## App lock and chat lock

- **Decided.** The feature names are "App lock" for locking the whole app and "Chat lock" for locking individual
  conversations. The UI text keeps lock passcodes separate from a pinned message and a pinned conversation.
- **Decided.** Chat lock lets the user lock selected conversations behind an optional passcode.
- **Decided.** App lock lets the user lock the whole app after it was closed or inactive for a set time.
- **Decided.** An optional duress passcode is supported. Entering the duress passcode wipes local data, signs the
  device out and notifies the server (queued if the device is currently offline). When the server receives the
  duress notice, it returns fake error responses when a client tries to restore conversations or run app logic for
  an admin-configurable period (one hour by default), so the app appears broken to an attacker.
- **Open.** While the server duress fake-error window is active, what happens on the user's other signed-in devices
  and to incoming push notifications?
- **Open.** Does the duress fake-error window end automatically when the timer expires (with an option for the admin
  to clear it early), or does it stay active until cleared?
- **Open.** How does a conversation with Chat lock appear in the conversation list and in push notifications (for
  example, stay in the list with hidden preview text and generic notification text, or move into a hidden section)?
- **Open.** Do App lock and Chat lock share one lock passcode (with a second code for duress), and does signing out
  and signing back in with a passkey reset a forgotten local lock passcode?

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
- **Decided.** The members of a group see each other inside the group, also when they are not 1-on-1 contacts.
- **Open.** Who can create a group, and who can add or remove members (for example, group admins vs any member, or a
  per-group toggle as in Signal)?
- **Open.** Can a user add only accepted contacts to a group, or any exact username, and does the added person join
  immediately or receive a group request?
- **Open.** What profile fields does a group have (name, photo, optional description), and does a newly added member
  see past group messages or only messages sent after joining?
- **Open.** Does the server admin stay completely outside private DMs and private groups unless participating in
  them, while keeping account deletion and server administration powers?
- **Today.** The code has no member list. A room on main is open to every account, and a direct message stores two
  people.

## Repository and implementation plan

- **Decided.** The messenger splits into its own repository before coding begins, so Yap and the messenger can each
  be structured in the best way for their own design. Extension seams on main for cherry-picking are not needed.
- **Decided.** The implementation sequence stays open for the session that writes the implementation plan.
- **Open.** What name will the new repository and application use?
- **Today.** On main, any two users can already talk in a direct message.
- **Today.** On dmonly, a pair is valid only with the admin on one side (`ChatService.GetOrCreateDm`), and the
  directory and presence are limited to the admin.
