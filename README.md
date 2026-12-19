# Chat Monitor (PWA)

Shared inbox for the WhatsApp chats saved by your own listener. Viewers read; admins can also
reply as the company and manage users. Opening a chat here never sends a read receipt to WhatsApp.

## Files

| File | Where it goes |
|---|---|
| `index.html`, `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png` | **Public** GitHub repo, served by GitHub Pages |
| `start-tunnel.sh` | **Phone only** (Termux). Never commit it with your token. |

## Deploy to GitHub Pages ($0)

1. Create a **public** repo, e.g. `chat-monitor`, and upload the five web files.
2. Repo **Settings > Pages > Build and deployment**: Source `Deploy from a branch`, branch `main`, folder `/ (root)`.
3. Open `https://<your-username>.github.io/chat-monitor/`. Tap **Try demo** to check it works.
4. On Android Chrome: menu > **Add to Home screen** (or **Install app**).

Keep the listener/bridge code in a separate **private** repo.

## How the app finds the phone

The quick tunnel address changes every time cloudflared restarts. `start-tunnel.sh` writes the new
address to a secret Gist file `bridge.json`:

```json
{"url": "https://random-words.trycloudflare.com", "updated": 1765884000}
```

Devices get the **Gist ID** only from an admin's invite or device link (`#g=<id>`). The app itself contains no Gist ID. When the bridge stops
answering, the app re-reads the Gist and reconnects on its own. You can also enter a bridge URL
directly for testing.

## Bridge API contract

All times are **milliseconds since epoch**. All responses are JSON. Every route except
`/api/login`, `/api/login/2fa*` and `/api/invite` needs `Authorization: Bearer <token>`; return `401` when the token is missing or expired.

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/login` | `{username, password}` | `{token, name, role, username}`. `401` wrong password, `429` too many attempts |
| GET | `/api/invite?code=` | | `{username, name}` for a valid invite (no sign-in needed) |
| POST | `/api/invite` | `{code, password}` | Sets the password, returns the same as login |
| GET | `/api/me` | | `{username, name, role}` |
| POST | `/api/me/password` | `{current, password}` | Signs out your other devices |
| POST | `/api/chats/:id/send` | `{text, quotedId?}` | **Admin.** `{message}` |
| POST | `/api/chats/:id/upload` | raw file, headers `Content-Type`, `X-File-Name`, `X-Caption`, `X-Quoted-Id` (URL-encoded) | **Admin.** Up to 16 MB. `{message}` |
| GET | `/api/chats/:id/messages?around=<id>` / `?after=<ms>` | | A window around a message, or newer messages: `{messages, hasMore, hasNewer}` |
| GET | `/api/chats/:id/search?q=` / `/api/search?q=` | | Matching messages, newest first |
| POST | `/api/chats/:id/mute` | `{muted}` | Your muted chats: `{muted: [chatId]}` |
| POST | `/api/assistant` | `{messages: [{role, content}], chatId?}` | DeepSeek agent: `{answer, sources: [{ref, chatId, id, ...}], drafts}` |
| GET | `/api/push/key`, POST `/api/push/subscribe` / `unsubscribe` / `test` | | Web Push |
| GET/PATCH | `/api/admin/settings` | `{ai: {key, access, autoHour}, media: {cacheGB}}` | **Admin.** Bridge settings |
| POST | `/api/admin/history/start` / `pause` / `reset` | | **Admin.** Background fetch of older messages |
| POST | `/api/admin/whatsapp/relink` | `{phone, password}` | **Admin.** Unlink and link again (code shows via `pairing` event) |
| GET | `/api/stats?from=YYYY-MM-DD&to=YYYY-MM-DD&chatId=` | | Stats for a date range (up to a year): totals, `split.group`/`split.direct`, `busiestGroups`, `busiestDirect`, `topSendersGroups`, `topSendersDirect` |
| POST | `/api/admin/whatsapp/numbers` | | **Admin.** Look up phone numbers hidden behind private IDs |
| GET | `/api/chats/:id/members` | | Group members `[{jid, name, phone, role, count, member, isMe}]` |
| GET | `/api/chats/:id/info` | | Group or chat info: description, created, picture, members |
| GET | `/api/contacts/:jid` | | Contact info: name, phone, groups in common, direct chat |
| POST | `/api/chats/:id/send` with `mentions: [jid]` | | **Admin.** `@123` in the text becomes a WhatsApp mention |
| GET | `/m/:chatId/:id?e=&s=` | | The media file (signed link from `Message.mediaUrl`, supports Range) |
| GET/POST | `/api/users` | `{username, name, role, password?}` | **Admin.** List, or add (no password returns `invite`) |
| PATCH/DELETE | `/api/users/:username` | `{name?, role?}` | **Admin.** Change or remove |
| POST | `/api/users/:username/reset` / `unlock` | `{password?}` | **Admin.** Reset (no password returns `invite`) or unlock |
| POST | `/api/login/2fa/setup` · `/api/login/2fa/enable` · `/api/login/2fa` | `{ticket, code, remember}` | 2-step sign-in after the password step (`/api/login` returns `{mfa, ticket}` unless the device is remembered) |
| GET | `/api/flags?status=open\|done\|dismissed&monitor=&from=&to=` | | Monitoring items. **Admin:** POST `/api/flags/:id` or `/api/flags/bulk` `{action: keep\|dismiss\|done\|called\|reopen}` |
| GET/POST/PATCH/DELETE | `/api/monitors` | | Built-in and custom monitors (**admin** to change) |
| GET | `/api/response-times?from=&to=&chatId=` | | First-response times: average, median, per agent, groups vs personal |
| GET/POST/DELETE | `/api/quick-replies` · `/api/chats/:id/meta` · `/api/chats/:id/notes` | | Quick replies, assignee/labels/snooze, internal notes (**admin** to change) |
| GET | `/api/admin/audit` | | **Admin.** Audit log |
| POST | `/api/logout` | | `204` |
| GET | `/api/status` | | `{whatsapp: "connected" \| "disconnected", lastEventAt}` |
| GET | `/api/chats` | | `[Chat]` |
| GET | `/api/chats/:id/messages?limit=50&before=<ms>` | | `{messages: [Message], hasMore}` (oldest first or any order) |
| POST | `/api/chats/:id/seen` | | Records that this **app user** opened the chat. Must NOT mark it read on WhatsApp. |
| GET | `/api/chats/:id/analysis` | | `Analysis`, or `404` if none yet |
| POST | `/api/chats/:id/analysis` | | Runs DeepSeek now, returns the new `Analysis` |
| GET | `/api/analysis` | | Latest analysis of every chat: `[Analysis & {chatId, chatName}]` (Analytics tab, "All chats") |
| GET | `/api/stats?days=1\|7\|30&chatId=<id>` | | `Stats` for one chat, or all chats when `chatId` is left out |
| POST | `/api/ask` | `{question, chatId \| null}` | `{answer, sources: [{chatId, chatName, fromName, text, at}]}` |

`:id` is the WhatsApp JID, URL-encoded (e.g. `120363...%40g.us`).

```ts
Chat     = { id, name, isGroup, participants?, subtitle?, unread, lastAt,
             last: { id, fromName, fromMe, text, type, fileName?, deleted? } | null,
             seenBy: [{ user, at }] }            // unread and seenBy are per APP user, not WhatsApp
Message  = { id, chatId, fromMe, fromName, fromPhone?, sentBy?, text, at,
             media?: { mime, size, width, height, seconds }, thumb?: base64 jpeg, mediaUrl?: "/m/...",
             type: "text"|"image"|"video"|"audio"|"document"|"sticker"|"location"|"contact"|"poll",
             fileName?, caption-as-text, edited?, deleted?, quoted?: { fromName, text, type } }
Analysis = { summary, actionItems: [{ text, owner?, due? } | string],
             openQuestions: [string], generatedAt, messageCount }
Stats    = { totalMessages, activeChats, activeMembers,
             perDay: [{ day, count }],          // one entry per day, day = local midnight in ms, oldest first
             byHour: [24 numbers],              // index 0 = 00:00-00:59, phone's local time
             topSenders: [{ name, count }],     // highest first, up to 10
             busiestChats: [{ chatId, name, count }] }   // highest first, up to 10
```

`days=1` means today since midnight; `days=7` means today plus the 6 days before it.

### Live updates

WebSocket at `wss://<tunnel>/ws?token=<token>`. Close with code `4001` if the token is invalid.
The app sends `{"type":"ping"}` every 25 s; ignore it (it keeps Cloudflare from closing an idle socket).

```json
{"type":"message", "message": Message}          // new message
{"type":"message_update", "message": Message}   // edited or deleted
{"type":"seen", "chatId":"...", "user":"Jordan", "at": 1765884000000}
{"type":"status", "whatsapp":"disconnected"}
{"type":"chats_changed"}                          // new group, rename: app reloads the list
{"type":"me_changed"}                             // your role or name changed: app reloads /api/me
{"type":"analysis_updated", "chatId":"..."}       // e.g. after a nightly DeepSeek run
```

### CORS (required, the app runs on github.io)

- `Access-Control-Allow-Origin: https://<your-username>.github.io` (exact origin, not `*`)
- `Access-Control-Allow-Headers: Authorization, Content-Type`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`, and answer `OPTIONS` preflight with `204`
- On the WebSocket, reject connections whose `Origin` header isn't your github.io origin

## Security checklist for the bridge

- Hash the password (bcrypt/argon2); lock out after ~5 failed logins for 15 minutes.
- Random session tokens (32+ bytes) with an expiry; one per app user, so `seenBy` knows who is who.
- Treat the tunnel URL as public. The password is the only lock.
- No read-receipt or presence calls. Sending only through the admin-only routes.
- Answer AI requests within ~90 s: Cloudflare closes requests that take longer than 100 s.
- Never commit the WhatsApp session folder, the database, `.env` or `start-tunnel.sh` with a real token.
