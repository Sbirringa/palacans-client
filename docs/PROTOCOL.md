# Palacans protocol

This document describes how Palacans encrypts messages and manages keys. It is written for security researchers and
for anyone who wants to check the code. Everything described here runs on the user's device, in the code of this
repository. The server only stores and forwards data that is already encrypted.

The formal proofs of the main properties, and the limits we know about, are in [`formale/README.md`](../formale/README.md).
The overall design and what the server can see are in [`ARCHITECTURE.md`](ARCHITECTURE.md); the attacks it is
designed to resist and its limits are in [`THREAT_MODEL.md`](THREAT_MODEL.md).

Note: identifiers in the code are mostly in Italian. Where it helps, this document gives the Italian name in brackets.

## 1. Building blocks

| Purpose | Primitive | Implementation |
|---|---|---|
| One-to-one sessions between devices | Olm (triple Diffie-Hellman handshake + Double Ratchet, Curve25519, Ed25519) | [vodozemac](https://github.com/matrix-org/vodozemac) (Rust, audited), compiled to WebAssembly in `crypto/palacan-crypto` |
| Group and chat messages | Megolm (symmetric ratchet, AES-256 + HMAC-SHA-256, Ed25519-signed messages) | vodozemac |
| Post-quantum key encapsulation | ML-KEM-768 (FIPS 203) | `libcrux-ml-kem` (Cryspen, formally verified with hax/F*) |
| Post-quantum signatures | ML-DSA-65 (FIPS 204), hedged | `libcrux-ml-dsa` (Cryspen) |
| Post-quantum envelope | HKDF-SHA-256 + XChaCha20-Poly1305 | `crypto/palacan-crypto/src/pq.rs` |
| Sealed boxes for metadata | X25519 + HKDF-SHA-256 + AES-256-GCM | Web Crypto API (non-extractable keys) |
| Local storage | AES-256-GCM with a non-extractable device key | Web Crypto API + IndexedDB |
| Key backup | Argon2id + AES-256-GCM | in the browser, before upload |

The wire formats of Olm and Megolm are those of libolm version 1, so the code stays compatible with the format used
before the move to vodozemac. Curve25519 keys of low order, which would make a Diffie-Hellman result predictable, are
rejected before a session is opened (`crypto/palacan-crypto/tests/chiavi_deboli.rs`).

## 2. Keys

### 2.1 Device keys

Each device (browser) has:

- an **Olm account**: a Curve25519 identity key, an Ed25519 signing key and one-time keys;
- an **ML-DSA-65 signing key** (32-byte seed). Its public key is published together with a *binding proof*: a hybrid
  signature (section 3) of `palacan-pqfirma-legame-v1|<user>|<curve25519 key>`, so the Ed25519 and ML-DSA keys vouch
  for each other. Inside Olm messages only the SHA-256 fingerprint of the ML-DSA key travels; whoever learns it
  downloads the key by fingerprint and accepts it only if the fingerprint matches and the binding proof verifies
  (`src/utils/firmaPq.js`);
- **ML-KEM-768 one-time prekeys** and one **reserve (fallback) prekey** (section 4);
- an **envelope ("busta") key pair**: X25519 (non-extractable) and ML-KEM-768, used for sealed boxes (section 6);
- a **device storage key**: AES-256-GCM, non-extractable, kept in IndexedDB (section 11).

Each person also has a **delivery key** (32 random bytes), kept encrypted on the device and in the backup, used for
anonymous delivery (section 7.5).

The Ed25519 key of another device is learned **inside** Olm messages (an author attestation in the encrypted part),
never only from the server.

### 2.2 Principal key (cross-signing)

Each person has one **principal key** (`chiave principale`): an Ed25519 key (in a dedicated Olm account that is used
only for signing) plus an ML-DSA-65 key (`src/utils/chiavePrincipale.js`).

- It is published with a hybrid **self-signature** of `palacan-principale-v1|<user>|<ed25519>|<ML-DSA fingerprint>`.
- It signs each of the person's devices: `palacan-firma-dispositivo-v1|<user>|<device id>|<curve25519 key>`. Since
  version 2 the signature also vouches for the device's signing key, as in Matrix cross-signing
  (`src/utils/firmaDispositiviV2.js`).
- Senders trust the person once (safety number, section 9) and then trust every device signed by that principal key.
  A device that is **not signed** is shown as such and **does not receive room keys**.
- A new device gets the principal key from the encrypted backup (section 10) or is approved from an existing device
  by comparing a code; the approving device then hands it the principal key in a sealed box addressed to that device
  (`src/utils/consegnaPrincipale.js`), as in Matrix.
- **Signed device list.** The principal key also signs the list of the person's devices (`src/utils/elencoFirmato.js`),
  so a device that the server adds, or a revoked device that the server shows again, is not trusted. Revoking a device
  requires the account password; the device leaves the signed list and its sessions on the server are closed.
- **Only signed devices count.** Messages, group states and room keys are accepted only from devices signed by their
  owner's principal key (`src/utils/garanziaDispositivi.js`, `src/utils/garanziaMittente.js`). A device that has just
  been restored from the backup is given up to 10 minutes to receive its signature.
- The principal key never replaces itself silently: a device keeps its own principal key even if the server shows
  another one, and if a contact's principal key changes, the app shows an identity-change warning. Changing one's own
  principal key requires the account password.

## 3. Hybrid signatures

Every signature that matters for trust is **hybrid**: valid only if **both** Ed25519 **and** ML-DSA-65 verify
(`crypto/palacan-crypto/src/firma_pq.rs`). Both algorithms sign the same text:

    palacan-firma-ibrida-v1|<context>|<Ed25519 public key>|<SHA-256 hex of the ML-DSA-65 public key>|<message>

- Binding both public keys into the text prevents stripping one signature or mixing keys.
- The context (only `[a-z0-9-.:_]`, at most 64 characters) separates the different uses. ML-DSA-65 additionally uses
  `palacan-firma-ibrida-v1` as its FIPS 204 context string.
- ML-DSA signatures are hedged (fresh randomness for each signature).
- The format is proven unambiguous with Kani (`src/formato_pq.rs`): two signatures over different contexts, keys or
  messages never sign the same text.

## 4. Post-quantum prekeys

Each device publishes ML-KEM-768 public keys (`src/utils/chiaviPq.js`):

- **one-time prekeys**, published in batches of 50, at most 100 kept by the server per device; the server hands each
  one out **once** and deletes it;
- one **reserve prekey**, handed out only when the one-time prekeys have run out. It is replaced every 7 days.

Each prekey is signed by the device, with Ed25519 and with the hybrid signature, over:

    palacan-pq-prechiave-v2|<user>|<device id>|<key id>|<type>|<public key>|<creation week in ms>

**Renewal.** Unused one-time prekeys are replaced every 7 days: the device publishes a new batch and the server
deletes the old unused ones. The private seeds of retired prekeys are kept for 30 days, for envelopes already on the
way, and then deleted. The seed of a prekey that has been used is deleted as soon as the envelope is opened.

**Age check.** The signed date says only the week in which the prekey was created, so the server does not learn the exact time.
A sender refuses prekeys whose week began more than **28 days** ago or dated more than one day in the future. A server
therefore cannot keep serving an old, possibly stolen prekey for ever. Prekeys signed without a date (format `v1`,
before this rule) are accepted until 10 December 2026 and refused afterwards. Every device republishes its prekeys
with a date the first time it opens after the update.

## 5. Room keys and messages

Every chat (one-to-one or group) uses **Megolm**:

- each sender has an outbound Megolm session per chat; every message is encrypted and **signed** with the session
  key, so a member who only knows the ratchet key cannot write in someone else's name;
- the session is replaced after **50 messages** or **24 hours**, and whenever a device leaves the chat or membership
  changes. A device that has left does not receive the new session.

The Megolm session key (the **room key**) is sent to **each signed device** of each member over **Olm**, inside a
mandatory **post-quantum envelope** (`src/utils/bustePq.js`):

1. the sender claims one ML-KEM prekey per recipient device and checks its signatures and age (section 4);
2. the room-key message (`m.room_key`, and also `m.forwarded_room_key(s)` for forwarded keys) is sealed with
   ML-KEM-768 and the result is what Olm encrypts. The envelope is:
   - a fresh ML-KEM-768 encapsulation for every envelope;
   - key = HKDF-SHA-256(shared secret, salt = SHA-256(domain ‖ public key ‖ ciphertext), info = domain ‖ context),
     with domain `palacan-pq-busta-v1`;
   - XChaCha20-Poly1305 with a random 24-byte nonce, and the context as associated data;
   - format: version (1 byte) ‖ ML-KEM ciphertext (1088 bytes) ‖ nonce (24 bytes) ‖ ciphertext + tag;
   - context: `palacan-pq-chiave-v1|<sender>|<sender curve25519>|<recipient>|<recipient curve25519>`, so an
     envelope cannot be moved to another conversation or device.

To read a room key, an attacker must break **both** X25519 (Olm) **and** ML-KEM-768. This protects against
"harvest now, decrypt later": traffic recorded today stays protected even against a future quantum computer.

**No downgrade.** A room key is never sent without the post-quantum envelope, not even at first contact, and a room
key that arrives without one is refused. A device that has not published prekeys yet receives the key at the next
share, once it publishes them. The chat messages themselves use only symmetric cryptography (Megolm), which quantum
computers do not break in practice.

**Missing keys.** A device that missed a room key (for example, because it was offline) asks the members of the chat
for it. Forwarded keys travel in the same post-quantum envelope. A member forwards a room key it created itself only to
members who were already in the chat when the key was created, so a newcomer never reads earlier messages this way.
The server does not store when someone joined: it gives each member the **membership version** at which they joined
(the counter that increases whenever someone joins or leaves), and each device records the membership version when it
creates a room key. A key without a recorded version is never forwarded.

**Checks on receipt** (`src/utils/controlliRicezione.js`). Besides the signature checks of section 2.2:

- a room key is valid only in the chat it was created for;
- the same room key is never accepted twice (no replay);
- a forwarded room key (`m.forwarded_room_key`) is accepted only if this device asked for it, and only from another
  device of the same person, signed by the principal key;
- in a private group, room keys are accepted only from members listed in the signed group state (section 7.2), and
  the chat name carried with a key is taken only from the group's creator;
- the app does not send in a group whose current members it does not know: the message stays unsent, with a warning.

**Stuck sessions.** When an Olm message cannot be decrypted, the device publishes new one-time keys and tells the
sender to open a new session. An Olm message that was already opened on this device and is delivered again (for
example after a reload) is recognised by its fingerprint, which the device keeps instead of the message, and is
discarded without any repair (`src/utils/olmMessaggiAperti.js`).

### 5.1 Edits and deletions

- **Edits** (`src/utils/modifiche.js`). An edit is an ordinary encrypted event that names the message it changes and carries
  the new text. A device applies it only if it comes from the author of the message, as shown by the Megolm session and not by the server,
  and within 24 hours of the message, using the times inside the encrypted messages (with 5 minutes of tolerance for
  clocks). The latest edit wins. The original message is not erased.
- **Deletions** (`src/utils/segretoElimina.js`). Each account has a random 256-bit secret, kept in its encrypted personal
  data. The deletion secret of a message or file is HMAC-SHA-256(account secret, `palacans-elimina-v1|<item>`), and the
  server stores only its SHA-256 fingerprint. Presenting the secret proves authorship without saying who the author
  is.

### 5.2 Files

Files are encrypted before upload (`src/utils/allegatiCifrati.js`):

- a random AES-256-GCM key for **each file**, never reused;
- blocks of 4 MB, each with a random 12-byte nonce. The associated data is
  `palacans-file-v1|<block>|<number of blocks>|<padded size>`, so a block cannot be moved, repeated, removed or taken
  from another file;
- a **root**: SHA-256 of the SHA-256 fingerprints of all encrypted blocks. It makes sure that everyone in the chat gets
  the same file;
- the size is padded with Padmé (at most 12% more, minimum 64 KB).

The key, the root, the real size, the name, the type and the random 256-bit code used for the download travel only inside the
encrypted message. The app opens a file only if every block and the root are correct. Whoever can read the message
can read the file: files have the same protection as the message that carries them.

## 6. Sealed delivery of room keys (hiding the sender)

To keep the server from seeing **who** sends a room key to whom, the Olm message is put in a **sealed box**
(`busta sigillata`) addressed to the recipient's envelope key (`src/utils/busta.js`, `src/utils/busteSigillate.js`).
Sender, sender identity key and Olm content are **inside**: the server only sees the recipient.

- **v1** (X25519): ephemeral X25519 key; key = HKDF-SHA-256(shared secret, salt = ephemeral public ‖ recipient
  public, info `palacan-busta-v1`); AES-256-GCM with associated data `palacan-busta-v1`. Format:
  `0x01 ‖ ephemeral public (32) ‖ nonce (12) ‖ ciphertext + tag`.
- **v2** (hybrid, used when the recipient has an ML-KEM envelope key): the v1 box sealed again with the post-quantum
  envelope of section 5, context `palacan-busta-v2|<recipient X25519 key>`, prefixed with `2:`.
- **Authenticated sender.** The box carries a signature made by the sender's device, which the recipient checks
  against the sender's device list signed by their principal key (`src/utils/sigilloMittente.js`). Invitations,
  contact requests and joins without a valid signature, from someone who has a principal key, are discarded, as in
  Signal. Only for people who have no principal key yet, the recipient falls back to checking that the identity key
  inside the box is the one published for the claimed sender.
- **One box per device.** Each device has its own envelope key pair (section 2.1). A room key is sealed separately
  for every device of the recipient, and also for the sender's own other devices. The server records which device a
  box is for, and deletes the boxes still waiting for a device when that device is revoked.
- **Signed envelope keys.** Envelope keys are signed by the person's principal key (context `busta`): each device's
  keys over `palacans-busta-dispositivo-v1|<user>|<device id>|<X25519 key>|<ML-KEM key>`; the first version, one
  key per person, over `palacan-busta-v1|<user>|<X25519 key>|<ML-KEM key>`. If the sender has already seen the
  recipient's principal key, or the server delivers a valid one, a box is sealed **only** to keys with a valid
  signature.
- **No fallback.** Room keys for other people travel only in sealed boxes: there is no path that shows the server
  the sender.
- **Group invitations.** Invitations to private groups, with the group's name and secret, are sealed in the same way
  (section 7.4), so the server never sees them.
- **Contact requests** of personal accounts and their answers are sealed boxes too (section 7.6).

## 7. Private chats and contacts of personal accounts

For personal accounts the server does not keep chat memberships, contacts, requests or blocks. This section explains
how the app works without them (`frontend/my-react-app/vite-project/src/utils/segretiStanze.js`,
`frontend/my-react-app/vite-project/src/utils/statoGruppo.js`). Company chats are managed by the server, because their
organisation is declared ([`ARCHITECTURE.md`](ARCHITECTURE.md), section 3.2).

### 7.1 Chat secret, token and verifier

Every private chat has a **secret** of 32 random bytes that only its members know. It travels inside the room keys
(section 5) and inside sealed invitations (section 7.4), and it is stored encrypted on the device. From the secret the
app derives, by itself:

    token    = HMAC-SHA-256(secret, "palacan-accesso-v1")      (hex)
    verifier = SHA-256(token in hex)                            (hex)

The server stores only the **verifier**. A request that carries the token (header `X-Palacan-Room-Token`) is accepted
for that chat if its hash matches the verifier: the server learns that "someone with the secret" is asking, not who.
A device uses or shares a secret only once it is **confirmed**, that is, once its verifier matches the one the server
accepted for the chat. If two members create a secret at the same time, the first one accepted wins.

### 7.2 Group state

The members of a private chat, its name and its creator are kept in a small **group state** that the server stores
without being able to read it:

- encrypted with AES-256-GCM, with a key derived from the chat secret (HKDF-SHA-256, info `palacan-stato-v1`) and
  associated data `palacan-stato-v1:<chat id>`, so a state cannot be moved to another chat;
- signed by the device of whoever changes it, over the canonical text of the state (keys in a fixed order): Ed25519,
  plus the hybrid signature of section 3 (context `stato-gruppo`). The signing key must be the one published for the
  author;
- with a version that always grows;
- vouched for by the author's principal key, through the signed device list (section 2.2). States restored from the
  encrypted backup are checked the same way (`src/utils/unioneStatiGruppi.js`).

The rules are enforced by the app of every member, not by the server: only the creator renames the group or removes
other members; anyone can leave; any member can add members; the creator never changes. The app sends room keys to
the members listed in the latest valid state.

Each device keeps the last valid state of every group, so a server cannot take a group back to an older state,
split it into two versions or change its creator, not even after a reload.

The chat secret and the group state change together: when the secret is rotated, the state is encrypted again with
the new secret in the same request, and the server refuses a new secret for a chat that has a state without it.

### 7.3 Creating a chat

The app of whoever creates a chat generates the secret and sends the server only the verifier: the server creates a
chat with no name, no creator and no members. For a **one-to-one chat**, the app of the person who accepts a contact
creates it, with a first state that contains both people, and the other person receives the invitation in a sealed
box. Before creating a new one-to-one chat, the app looks for an existing one with the same person.

### 7.4 Invitations

An invitation to a private group is a sealed box (section 6) in the invitee's box, with the chat's identifier, its
secret and its name. The server sees only the recipient of the box. When the invitee accepts, the app learns the
secret and the name from the box and joins with the token.

### 7.5 Anonymous channels and delivery

- **Chat channel.** The live channel of a private chat (WebSocket) and its history are opened with the token alone,
  without the user's login. On that channel the server forwards encrypted messages, reactions and deletions to
  everyone connected with the token. When a device resets its sessions it announces it there, with its name encrypted
  with the chat secret.
- **Delivery key.** Each person has a delivery key (section 2.1). The server knows only its SHA-256. The key travels
  inside room keys, so the members of a person's chats learn it. A delivery key declared by someone is accepted only
  if the declarer is the creator of the room key, as verified by Olm, so nobody can pass off a key as someone else's.
  When a person blocks someone, the key changes and is never put in room keys for a chat that includes a blocked
  person.
- **Anonymous delivery** (like Signal's "sealed sender"). A sealed box for someone whose delivery key we know is sent
  without logging in: the server checks that the key matches the recipient's hash, stores the box for the recipient
  and does not know the sender. After sending on a chat channel, the app tells the other members' devices that
  something is new in the same anonymous way: the server learns "this person has something new", not who wrote or in
  which chat. Without the delivery key, a box goes through the recipient's own channel, and the server still sees only
  the recipient.

### 7.6 Contacts, requests and blocks

- The **address book**, the **contact requests** sent and received, the **blocks** and the **personal chat lists**
  are stored encrypted on the device and in the encrypted backup
  (`frontend/my-react-app/vite-project/src/utils/rubricaLocale.js`,
  `frontend/my-react-app/vite-project/src/utils/richiesteContatto.js`,
  `frontend/my-react-app/vite-project/src/utils/blocchiLocali.js`,
  `frontend/my-react-app/vite-project/src/utils/listeLocali.js`).
- A **contact request** is a sealed box that carries the requester's delivery key, so the answer can be delivered
  anonymously. An "accepted" answer counts only if we had asked; two people who ask each other become contacts at
  once.
- An **invitation link** carries the inviter's delivery key after `#`, a part of the address that the browser never
  sends to the server. The server only checks that the link is valid and marks it as used; the request then leaves
  the device as a sealed box.
- A **block** lives on the device: the app silently discards sealed boxes, requests and call signals from the blocked
  person, and the block period is counted in message sequence numbers of the one-to-one chat.

## 8. Calls

Voice and video calls use WebRTC. The call signalling (offer, answer, ICE candidates) is encrypted end to end with
the chat's Megolm key and authenticated, with replay protection and a validity of 5 minutes. The DTLS fingerprints
travel encrypted, so the server cannot put itself in the middle of a call. Media is always relayed through a TURN
server, so the other person never sees the user's IP address.

### 8.1 Our own encryption of audio and video

WebRTC encrypts media with DTLS-SRTP, whose key exchange is chosen by the browsers and is not always post-quantum. Palacans adds
its own layer above it, applied to every piece of audio and every video frame in a worker before the browser sends it
(`src/utils/chiaveChiamata.js`, `src/utils/cifraFotogrammi.js`, `src/utils/cifraMedia.worker.js`).

**Key of a call.** The invitation carries a one-time ML-KEM-768 public key and 32 random bytes; the answer carries 32 random bytes
sealed to that key. Both travel inside the encrypted and authenticated signalling, so the server cannot replace them. The keys are
HKDF-SHA-256(caller's bytes || callee's bytes), bound to the chat and the two people, with a separate AES-256-GCM key and nonce
base for each direction and for audio and video. Consequences:

- the key does not depend on the browser's key exchange and is protected against "harvest now, decrypt later";
- someone who later obtains the keys of the chat cannot open a recorded call: the one-time ML-KEM secret existed only in memory;
- if ML-KEM were broken, the caller's bytes would still be protected by the chat, and DTLS remains underneath.

**Each piece.** AES-256-GCM with a 16-byte tag and a 32-bit counter that never repeats under a key. Pieces that are altered, repeated or
too old are discarded, and so is any piece without this layer once it is active. A few bytes that the browser needs in order to send the
piece (1 for audio, 3 or 10 for VP8, the slice header and parameter sets for H.264) stay outside this layer but inside DTLS-SRTP; all
except the H.264 parameter sets are authenticated.

**Constant-size audio.** The app asks for constant bitrate, so the size of audio packets does not follow what is being said.
Each packet also carries a copy of the previous one (RED), so a lost packet does not become a lost word; the size stays constant.

**Video that nobody is watching.** When the call is minimised or the window is hidden, the app tells the other device, which stops sending
video until it is visible again. The message is one character on a WebRTC data channel, protected by DTLS between the two devices (not by
the layer described here): the relay cannot read it, but can see that there is less traffic.

**When it is active.** Both devices need an app version and a browser with support (`RTCRtpScriptTransform`). Otherwise the call keeps
DTLS-SRTP alone and the call screen says so. The choice is made inside the encrypted signalling, so the server cannot force it. An
invalid key ends the call; it never falls back.

The TURN server is our own (coturn, on Fly.io). The app asks for a new random credential for every call; it expires
after 12 hours and contains nothing about the account. The relay forwards only between two clients connected to it
and is configured to keep no logs. Google's public STUN servers are not used. When the network changes during a call, the new connection
offer is encrypted like the rest of the signalling. A call to someone whose app is closed arrives as a push wake-up
with no content, identical to the one for messages.

## 9. Verifying contacts

- Device keys are trusted on first use (TOFU), per device. If a contact's key changes, the app shows a warning.
- The **safety number** and the **QR code** (version 2) are computed from the two people's principal keys. Comparing
  them face to face or on a call proves that nobody is in the middle. The QR check works in both directions.
- Towards a contact the user has verified, messages and calls are **blocked** if a key appears that was never seen
  before.

## 10. Key backup

The Olm account, the Megolm room keys, the ML-DSA seed and the principal key can be saved in an encrypted backup on
the server:

- the backup key is derived from the user's passphrase with **Argon2id**; the backup is encrypted with AES-256-GCM
  in the browser before it is uploaded. The server never sees the passphrase or the keys;
- devices of the same account merge their backups instead of overwriting each other, so no room key is lost;
- the backup also carries, encrypted, the person's chat list, chat names and secrets, group keys and the last valid
  group states, so the person's devices stay in sync. Only one upload runs at a time.

A new device can restore everything from the backup; it then creates its own device identity instead of reusing the
identity of the device that made the backup. Without a backup, it must be approved from an existing device
(section 2.2).

## 11. Storage on the device

- On first start the browser creates a 256-bit AES-GCM **device key** that is **non-extractable**, so not even the
  app's own code can read it, and keeps it in IndexedDB.
- The Olm and Megolm state, the ML-KEM and ML-DSA seeds, the principal key, login data, drafts and the local message
  history are stored **encrypted** with that key, each item bound to its own name.
- The local history is deleted when the user logs out. Self-deleting messages are removed from the screen, from
  memory and from the local history when their timer runs out, together with their reactions and quotes.
- The times of chats are not kept in clear on the device either.
- Files already opened are kept in IndexedDB as the same encrypted blocks received from the server; their keys are only in
  the encrypted messages. They are deleted on sign-out.
- In browsers without IndexedDB the app runs in a reduced mode ("reserve" mode) with weaker local protection.

This protects against someone reading the browser's files and against other websites. It does not protect against
malware that controls the computer while the user is logged in.

### 11.1 Company chats: the two-part key

A device that is switched off cannot be erased remotely. So that removing a person from a department takes effect at
once, what a device keeps of a company chat opens only with two halves (`src/utils/sigilloStanze.js`,
`src/utils/chiaviSigillate.js`):

- the **device half** is the device key above and never leaves the device;
- the **server half** is 32 random bytes for each person and chat. The server gives it to current members and to people left with
  read-only history. The app keeps it **only in memory**, never in storage or in the backup.

**What is sealed.** The Megolm keys of company chats are pickled with a key that depends on both halves. Messages,
edits, reactions, previews, sent texts and drafts are encrypted with AES-256-GCM under
HKDF-SHA-256(server half, info = `palacans-sigillo-v1|<chat>`), with the chat identifier as associated data, before
they are stored with the device key. In the backup the same keys and data need the server half as well as the passphrase.

**Removal.** When a person is removed without history, the server deletes its half in the same transaction. The device
forgets it as soon as it is told or is refused, and in any case after about 5 minutes without contact with the server. With history, the half stays
and the chat is read-only up to the last message at that moment.

**What the server half is not.** It opens nothing without the device or the backup passphrase, so the server still cannot
read company chats. Company chats cannot be read offline. Data that cannot be opened for lack of a half is treated as
closed and is never deleted as corrupted. Personal accounts do not use this mechanism.

## 12. Formal verification

- **ProVerif** (symbolic model): the post-quantum envelope against "harvest now, decrypt later", the hybrid signature,
  the Megolm and Olm ratchets, and the renewal of post-quantum prekeys after theft of a device's state.
- **Kani** (model checking of the Rust code that ships): the formats of the envelope and of the hybrid signature.
- **proptest** and **mutation testing** on the cryptography module.

Results, exact claims and limits: [`formale/README.md`](../formale/README.md). How to rerun everything:
[`VERIFICATION.md`](VERIFICATION.md).

## 13. Known limits

- **Trust on first use.** Keys are learned the first time they are seen, as in Signal and Matrix. An attacker who
  already has a quantum computer when the keys are first learned is not covered, as with every hybrid protocol today.
- **Stolen device.** A stolen recipient device can read the Megolm history it had already received. After the theft
  of a device's state, Olm becomes secure again only after a round of new keys that the attacker does not tamper
  with. Post-quantum prekeys stolen with the state stay usable until they are renewed (at most 7 days with the app
  open), and an attacker who also controls the server can keep serving them for at most 28 days from their creation,
  or publish new ones signed with the stolen signing keys until the device is removed.
- **Revoking a device does not change the principal key.** The revoked device leaves the signed device list, but if
  it was compromised it may have learned the principal key. The owner can change the principal key (with the account
  password); contacts then see an identity-change warning.
- **Signed envelope keys.** If the sender has never seen the recipient's principal key and the server does not
  deliver it, the envelope key is used without a signature (trust on first use).
- **Group rules are enforced by the members' apps** (section 7.2). A modified app can break them on its own screen,
  but the other members reject a group state that is not validly signed or whose version goes backwards.
- **Two-part key.** It is enforced by the official app and by the server. It does not cover copies made while the person had
  access, a modified app that saved the server half, or a server that keeps a half it should have deleted
  (section 11.1).
- **Edits and deletions do not erase copies** that other people have already read or saved.
- **Metadata.** See [`ARCHITECTURE.md`](ARCHITECTURE.md), section 3.4 ("What the server can still see"), and
  [`THREAT_MODEL.md`](THREAT_MODEL.md).
