# Palacans architecture

This document explains where each part of Palacans runs and what the server stores and sees, for personal accounts
and for companies. The cryptographic details are in [`PROTOCOL.md`](PROTOCOL.md); the threat model, with the attacks
Palacans is designed to resist and its declared limits, is in [`THREAT_MODEL.md`](THREAT_MODEL.md); how to check all
of this yourself is in [`VERIFICATION.md`](VERIFICATION.md).

## 1. Components

| Component | Where it runs | In this repository |
|---|---|---|
| Web app (React, Vite) | in the user's browser | yes: `frontend/my-react-app/vite-project/src` |
| Cryptography module (Rust: vodozemac, ML-KEM-768, ML-DSA-65) | in the browser, as WebAssembly | yes: `crypto/palacan-crypto` |
| Static website hosting (nginx, strict Content-Security-Policy) | server | configuration only: `frontend/my-react-app/vite-project/nginx`, `frontend/my-react-app/vite-project/sicurezza` |
| Backend API and WebSocket relay (Python, FastAPI, PostgreSQL) | server | no |
| Storage of encrypted files (Cloudflare R2, European Union jurisdiction) | third-party service, reached only by the backend | no |
| TURN relay for calls (coturn) | server: our own machine on Fly.io, in Frankfurt | no |
| **Palacans Verifica** browser extension | in the user's browser | yes: `frontend/my-react-app/vite-project/estensione` |

**Why the server code is not published.** All encryption and decryption happen on the user's device, in the code of
this repository, before anything leaves it. The server only stores and forwards data that is already encrypted and
never has the keys. To check that messages are protected, what matters is the code running on the device, and that
code is here, together with a way to prove that the website serves exactly this code ([`VERIFICATION.md`](VERIFICATION.md)).
What the server stores and sees is described below, and section 6 says what you can and cannot check about it.

## 2. What runs where

**On the device:**

- generating and storing all private keys (Olm, Megolm, ML-KEM, ML-DSA, principal key, envelope keys, delivery key);
- encrypting and decrypting messages, edits, files, reactions, call signalling, group names, group state and room keys;
- verifying every signature (device keys, prekeys, principal keys, envelope keys, group state, release signature of
  the website);
- for personal accounts: the address book, contact requests, blocks and personal chat lists, kept encrypted on the
  device and in the encrypted backup;
- the encrypted local history and the encrypted key backup;
- keeping the last valid state of every private group and checking the person's device list, which is signed by
  their principal key, so that the server can neither take a group back to an older state nor add a device unnoticed.

**On the server:**

- accounts (username and password hash; no email or phone number is required) and sessions. Rate limits and login
  lockouts live only in the server's memory and are never written to the database;
- public keys, signatures and the encrypted backup, stored and handed out without being able to forge them;
- relaying encrypted messages, room keys and sealed boxes, and storing them until they are delivered or expire;
- storing encrypted files (section 3.6) and, for company chats, the server's half of the two-part key
  ([`PROTOCOL.md`](PROTOCOL.md), section 11.1);
- for companies: separate workspaces, admin roles, employee accounts, departments and tasks;
- sessions bound to the device that opened them: revoking a device, which requires the account password, closes
  its sessions at once.

The servers run on Fly.io and the database on Neon (Amazon Web Services), both in Frankfurt (Germany). The server
connects to the database over TLS with a verified certificate. Encrypted files are stored on Cloudflare R2, in a
bucket restricted to the European Union.

## 3. What the server stores and sees

The server **cannot** read messages, files, reactions, call content, group names, group state or room keys, and it cannot
forge signatures. Some metadata is needed to deliver messages; Palacans keeps it as small as it can, and the rules are
different for personal accounts and for company workspaces.

### 3.1 Personal accounts (free)

The server does **not** know who talks to whom:

- **Contacts.** The address book, contact requests and their answers, blocks and personal chat lists live only on
  the device, encrypted, and in the encrypted backup. Requests and answers travel in sealed boxes
  ([`PROTOCOL.md`](PROTOCOL.md), section 6). The server keeps no contact list, no request, no notification and no
  block for personal accounts.
- **Invitation links.** The server only checks that a link is valid and marks it as used. It does not record who
  used it, and no request or chat is created on the server. The part of the link after `#`, which carries the
  inviter's delivery key, is never sent to the server by the browser.
- **Private chats** (one-to-one and groups) are created by the app, not by the server. For each chat the server
  stores only: a random identifier, an **access verifier** (a hash of a token that only members can derive from the
  chat's secret), the **group state** encrypted and signed by the members, a message counter and the encrypted
  messages. It does not store the members, the creator, the name, or who sent or received a message.
- **Anonymous chat channel.** The app opens the live channel of a private chat, and reads its history, with the chat
  token alone, without logging in: the server knows that "someone with the secret" is connected, not who.
- **Anonymous delivery.** A sealed box (room key, invitation, contact request or answer, key request) addressed to
  someone who has given us their delivery key is sent **without logging in**, like Signal's "sealed sender": the
  server checks the key and stores the recipient and the box, and does not know the sender. Without that key the
  box goes through the recipient's own channel, and the server sees the recipient, never the sender. The "you have
  something new" signal is sent anonymously as well.

### 3.2 Company workspaces

Inside a company the organisation is **declared**, because the admin manages it:

- the server knows the name of the company, how many people it has, which departments and chats exist and which codes
  are in each of them, the company's contacts, the permissions of each role and who has it, and which tasks exist (not who created
  them or who they are assigned to: that is inside the encrypted content);
- **employees have no name on the server.** Each person is a random, fixed code (`d-` and 32 hexadecimal digits), used
  for routing, keys and membership. The real name is encrypted with the company key described below, with the code in
  the authenticated data, so the server cannot swap or invent names. The company key goes only to people whose
  encrypted name opens with it;
- **sign-in without a name or a password.** The app derives two values from the name, the password and a random salt of
  the company (Argon2id, 64 MiB, 3 passes, then HKDF-SHA256): one finds the account (the server keeps only a keyed
  fingerprint of it), the other takes the place of the password (the server keeps only its bcrypt hash). To test a
  name, whoever holds the server has to guess the name and the password together;
- **recovery code.** 100 random bits created on the person's device. The server receives a value derived from it, used
  to find the account, and a copy of the company key encrypted with another value derived from it, which it cannot
  open. The code works once. An emergency code issued by the operator gives back access only, never the company key. If
  the admins lose all their devices and the code, the names cannot be recovered;
- **names are encrypted.** The names of departments, company chats and roles (with the role's description and
  colour) and the colour of the company's app are encrypted with a **company key**: 32 random bytes created on the first admin's device, kept in the
  admins' encrypted backup and delivered to every device of the company in a sealed box signed by the sender's
  principal key. The server stores only the key's fingerprint and, once it is set, refuses names in clear. Until the
  company state is signed by the admin, the server could swap the names of two departments or roles of the same company (not read them), and
  the list of devices that receive the key comes from the server;
- company accounts are fully separate from personal accounts: employees cannot find or contact personal accounts or
  employees of other companies;
- **senders.** The server needs to know who is sending while it relays a message (to apply mutes and permissions),
  but it does not store the sender at all: only the members of a chat see who wrote a message;
- department work (tasks and the record of completed tasks): the server stores a list of opaque encrypted entries per
  department, in order. It does not know who wrote an entry, when, what it says or what kind of entry it is; it sees how many
  entries there are and which ones belong to the same task. Entries are encrypted with a random AES-256-GCM department key that
  travels inside the department chat's own encryption, so members who join later can read past work, and a new key is created
  whenever membership changes. Every entry is signed (Ed25519) by the device that wrote it. Limits: times are those of the
  author's device, and the server could withhold an entry, but not alter it;
- older tasks: the due date is encrypted together with the title and the description;
- tasks: the creator and the assignee are inside the encrypted content too. The server keeps only the SHA-256
  fingerprints of two tokens created on the creator's device: the edit token (edit, delete, change status) and the
  status token (change status only), which reaches the assignee in a signed sealed envelope. The token travels in
  the `X-Palacan-Task-Token` header; the company admin can always act. Reassigning a task replaces the status token;
- admin log: who acted, on whom and the details are sealed (X25519 sealed box, HKDF-SHA256, AES-256-GCM) to a public
  key derived from the company key on the admins' devices; the server keeps only the action and the target type, and
  cannot open the sealed part;
- the admin log records admin actions in order, without any time;
- **departments.** An admin can see every department and who is in it, but reads only the chats they are a member of.
  When an admin removes or moves a person, they choose between read-only history and immediate loss of access. The
  server stores, for each person and company chat, its half of the two-part key (encrypted with the database key), whether
  that person has read-only history and, if so, the number of the last message they may read. Without history the
  half is deleted in the same transaction that removes the person;
- **deleted messages.** A deleted company message leaves an empty place: the server erases its content and its deletion
  fingerprint and does not record who deleted it. The admin can turn deletion off for the whole company.

### 3.3 For everyone

- **Times.** The server stores **no times**: not when a message was sent or read, not when an account, session,
  device, key, contact, invitation, notification, report, chat, membership, block or task was created or last used,
  not when an admin action happened. Where an order is needed, rows carry a sequence number instead. The time shown
  next to a message comes from inside the encrypted message. Expiries the server must enforce travel inside the item,
  signed by the server (refresh tokens, invitation links), so the database does not hold them either. The only stored
  time is the server's own clock: the quarter-hour of its last cleanup round, tied to no person, chat or license.
  The file storage provider is an exception outside our database: it records when each encrypted block was written
  (section 3.6).
  A company license keeps only two DAYS, never a time: the day it was redeemed and its last valid day (valid until 23:59
  in the company's time zone). The license revocation notice, the next deletion round of each private chat and the 30 days after which a
  device that never comes back is revoked are kept only as a countdown of minutes left, which every cleanup round
  lowers for all of them at once. Self-deleting messages disappear from each device (screen, memory and encrypted
  history, with their reactions and quotes) when their timer runs out, counted from when they reached that device;
  the server deletes its encrypted copies later, in rounds, by sequence number, without knowing when any message was
  sent.
- **IP addresses and browsers.** Not stored: sessions keep no IP address and no user agent.
- **Order of chats.** The server does not know when a chat was last active. The app orders the chat list on the
  device, using the times inside the encrypted messages; the server only gives the sequence number of the last
  message of each chat.
- **Length.** Messages of private chats are padded, so their exact length is hidden.
- **Group names.** Private group names are end-to-end encrypted, also in invitations.
- **Retention.** Delivery data, used items and dead sessions are cleaned up by count and by state, never by date.
  Messages can delete themselves after a time the user chooses (by sequence number). Company messages are never
  deleted automatically.
- **Edits and deletions.** An edit is a small encrypted event, stored like a reaction: the server cannot tell that it is
  an edit or which message it changes, and it keeps the original encrypted message. To delete a message for everyone, the app
  presents a secret whose fingerprint was stored with the message, so the server learns that the author is asking, not
  who they are. In personal chats the row is deleted.
- **Copies of the database.** Rows deleted from the live database can remain for a limited time in the
  database's safety copies.
- **Server logs.** In production the logs contain no identifiers, not even stable pseudonyms, no IP addresses and no
  per-request access log, and the server writes only warnings and errors. The hosting platform adds its own timestamp
  to each log line that is written. The web server that delivers the website keeps no access log either.
- **Usernames.** The server routes messages, connections and key requests by account identifier, not by username,
  and compares usernames by their fingerprint (the same one used to look them up).

### 3.4 What the server can still see

- **Usernames on request.** To find someone, the app asks the server for an **exact** username (there is no partial
  search and no list of users). The server sees which account asked for which name.
- **Public keys.** When a device starts encrypting for another person, it downloads that person's public keys. These
  requests can show the server that one account is interested in another.
- **Connections.** While it is delivering messages, and only at that moment: which accounts and devices are
  connected, their transport-level IP addresses and the timing of their connections. These are not stored, but the
  hosting provider of the server sees the IP addresses of connections as well.
- **Chats.** For each chat, how many messages it has (sequence numbers) and the size of the encrypted data.
- **Calls.** That a call is taking place in a chat, and its start and end. The TURN relay, a
  machine of ours on Fly.io, sees the IP addresses of the two sides while the call lasts (each side's address is hidden
  from the other, not from the relay) and is configured to keep no logs. TURN credentials are random, new for every
  call and not tied to an account, but the server that issues them knows which account asked. Google's public STUN servers
  are not used.
- **Keys and backup.** Public keys and signatures, the number of prekeys left, the size of the encrypted backup and
  its version number, and the creation week that each device signs into its post-quantum prekeys
  ([`PROTOCOL.md`](PROTOCOL.md), section 4).
- **Devices.** The list of each account's devices (signed by the account's principal key, so the server cannot add
  one unnoticed) and, while they are connected, which of them is connected and whether the app is in the foreground,
  so that a push wake-up goes only to the devices that need it.
- **Push notifications** are optional, per device. If the user turns them on, the server stores that browser's push
  subscription (an address at the browser's push service, two encryption keys and the random identifier of the
  device). When something new arrives for a device that is not connected, the server sends it an encrypted wake-up
  with no content. Every wake-up looks the same from outside, so the push service (Apple, Google, Mozilla or
  Microsoft) cannot tell a message from a call: it learns that something arrived for that browser, and when. The
  subscription is deleted when notifications are turned off, on sign-out, when the device is revoked, when the push
  service reports it expired, and when the account is deleted.
- **Reports.** When a user reports someone, the report (who reported whom, the reason, the optional description, and
  the chat and message concerned) is sent to the server on purpose, so that it can be reviewed.
- **Company metadata** as listed in section 3.2.

### 3.5 Deleting an account

A personal account can be deleted by its owner from the app (account menu, then "Delete account"), after typing the
username and the password. The server then removes, in a single transaction, the account and everything that points
to it: devices, all public keys and signatures, the encrypted backup, recovery codes, sessions, contacts, contact
requests, invitations, blocks, notifications, push subscriptions, reports and the delivery mailbox. Rows that belong
to other people and
only mention the deleted account keep existing without that reference (for example, a chat it created). The device
that deleted the account also erases its keys and its local chat history.

- **What stays.** Messages already delivered stay on the devices of the people who received them. Messages of
  private chats carry no sender on the server, so the server cannot tell which of them were written by the deleted
  account; they follow the normal retention of their chat.
- **The username.** Only a fingerprint of the username is kept (the same one used to look it up), with no date
  and nothing else, so that the name can never be registered again and nobody can pretend to be the person who left.
  A retired name gets the same answer as a name already in use.
- **Files.** A stored file has no sender, so the server cannot tell which files belonged to the deleted account; they
  follow the times in section 3.6.
- **Company accounts** are not deleted by their users: the company manages them.

### 3.6 Files

Photos, videos, voice messages and documents are encrypted on the device ([`PROTOCOL.md`](PROTOCOL.md), section 5.2).
For each file the server stores only:

- the SHA-256 fingerprint of a random code that is inside the encrypted message (reading the database is not enough to
  download a file), and the fingerprint of the secret needed to delete it;
- its padded size, the number of blocks and which of them have arrived;
- the company whose space it uses, or nothing for personal accounts;
- a countdown of minutes and whether it was sent in a chat with a timer.

It does not store the sender, the recipients, the chat, the name, the type, the real size or a date.

**What it sees in transit.** Personal accounts and guests upload with the chat token, without logging in: at that moment the server
sees the chat and the IP address, not the account. Company accounts upload while logged in. A download shows the server
which file is requested and from which IP address. None of this is stored. A daily limit per network is counted only in the
server's memory. The monthly amount of a personal account is counted by the app, not by the server.

**Storage.** The encrypted blocks are on Cloudflare R2. Only the backend talks to it, so Cloudflare does not see the
addresses of users. It sees the encrypted blocks, their size, a name made of the fingerprint above and the block
number, and when each block was written and read by our server.

**How long.** Personal accounts: at least 30 days; then the file stays while there is room, and the oldest are deleted
first. Files sent in a chat with a timer are deleted after 30 days in any case. Companies: until deleted, and 60 days
after the licence ends. Unfinished uploads: one day. Deletions happen in cleanup rounds, so they can take a little longer.

**Metadata inside files.** Before encrypting a photo or a video the app removes its location, date and phone details, also
when the original quality is kept; photos keep only their orientation. Camera RAW and TIFF files lose the location but keep
the camera details needed to open them. If a file cannot be cleaned, it is not sent. Other documents (PDF, office files,
archives) are sent unchanged.

## 4. Threat model in short

Palacans is designed to protect against a **network attacker**, a **malicious or compromised server** (it cannot read
content, replace keys without being detected, remove the post-quantum protection or, for users of the Palacans
Verifica extension, serve modified website code without being detected), **"harvest now, decrypt later"** attacks
with a future quantum computer, the **theft of a device's state** (within the limits of the ratchets) and someone who
reads the **browser's files**.

It does not protect against malware on an unlocked device, a first contact intercepted before the safety number is
compared (trust on first use), denial of service by the server, or the metadata listed in section 3.4. The full
threat model, with assets, attackers, guarantees and limits, is in [`THREAT_MODEL.md`](THREAT_MODEL.md).

## 5. Formal and automated checks

Every change to the code runs automatically:

- unit tests of the web app (Vitest) and of the server (pytest), and end-to-end tests with real browsers (Playwright);
- the reproducible build and the publication of its fingerprints;
- ProVerif, Kani, proptest and mutation tests on the cryptography.

The full register of guarantees, with the commit and the proof for each one, is in
[`formale/README.md`](../formale/README.md). That register is written in Italian; this document,
[`PROTOCOL.md`](PROTOCOL.md) and [`THREAT_MODEL.md`](THREAT_MODEL.md) summarise it in English.

## 6. What you can check, and what you cannot

Everything that protects the **content** (encryption, signatures, sealed boxes, what the app sends) is in this
repository, and you can check that the website runs exactly this code ([`VERIFICATION.md`](VERIFICATION.md)). The
app is also what decides **what the server receives**: for example, you can read in the code that a private chat is
opened with the chat token alone, or that a contact request leaves the device in a sealed box.

The server code is not public, so you cannot check what the server does with what it receives, for example whether
it keeps connection data it is not supposed to keep. Section 3 describes what it stores today.
