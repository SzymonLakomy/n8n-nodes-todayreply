# n8n-nodes-todayreply

[n8n](https://n8n.io/) community nodes for [TodayReply](https://todayreply.pl), a customer service inbox for marketplace sellers (Allegro, e-mail from Erli and Amazon, website chat, Messenger, Instagram, WhatsApp).

- [What's included](#whats-included)
- [Installation](#installation)
- [TodayReply API credential](#todayreply-api-credential)
- [Setting up TodayReply Trigger](#setting-up-todayreply-trigger)
- [Webhook payload](#webhook-payload)
- [Example workflows](#example-workflows)
- [Security and limits](#security-and-limits)
- [What the nodes don't do](#what-the-nodes-dont-do)
- [Compatibility](#compatibility)
- [Development](#development)

## What's included

| Node | What it does |
|---|---|
| **TodayReply** | Reads conversations through the TodayReply public API (version 1, [reference](https://todayreply.pl/dokumentacja-api)). **Conversation → Get Many**: up to 200 of the shop's conversations with the API filters: status, channel, kind (Allegro messages, discussions and claims, ratings, Erli, Amazon), unassigned only, priority, AI-detected topic, needs human only, search; sort and limit. **Conversation → Get**: a conversation with its channel, all messages (team notes too, `direction: note`) and the customer's orders. Getting a conversation marks it as read, like opening it in the panel. Get Many marks nothing. |
| **TodayReply Trigger** | Starts a workflow when TodayReply sends a webhook: new customer message, reply sent, conversation closed. Checks the HMAC-SHA256 signature and its timestamp (at most 5 minutes off). A request without a valid signature gets 401 and does not run the workflow. |

The **Simplify** option (on by default) keeps only the fields described in the API contract, which won't change in version 1. Turned off, it returns the whole response, including fields that may change without notice.

## Installation

- **Self-hosted n8n**: Settings → Community Nodes → Install, package name `n8n-nodes-todayreply` (instance owner or admin). Follow the [n8n community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/). Until the package is verified by n8n, n8n 3.x needs `N8N_UNVERIFIED_PACKAGES_ENABLED=true` to load it.
- **n8n Cloud**: available once the package is verified by n8n (nodes panel, "More from the community").

## TodayReply API credential

1. In TodayReply an admin opens **Ustawienia → Integracje → Klucze API** (Settings → Integrations → API keys) and creates a key, e.g. "n8n". The panel shows the key (`hd_…`) only once.
2. In n8n: **Credentials → Add credential → TodayReply API**, field **API Key**.
3. Leave **Base URL** at `https://todayreply.pl` unless your panel runs at a different address.
4. Fill in **Webhook Secret** only for TodayReply Trigger (below).
5. The credential test sends `GET /api/threads?channel_id=0`: with a valid key the response is an empty list, so the test reads no conversation.

The key acts as a shop agent and sees conversations from all channels. Deleting the key in the panel cuts n8n off immediately.

## Setting up TodayReply Trigger

1. Add **TodayReply Trigger** to a workflow and pick events in **Trigger On**.
2. Expand **Webhook URLs**, switch to **Production URL** and copy the address (`https://<your-n8n>/webhook/<id>/webhook`).
3. In TodayReply: **Ustawienia → Integracje → Webhooki** (Settings → Integrations → Webhooks). Paste the address, tick the same events and click **Dodaj webhook** (Add webhook). The panel shows the **Sekret podpisu** (signing secret) only once.
4. In n8n paste the secret into the **Webhook Secret** field of the TodayReply API credential selected in the node.
5. Publish (activate) the workflow. The production URL answers only then. Without a secret in the credential n8n won't activate the workflow and says why.
6. In the panel click **Wyślij test** (Send test) next to the webhook. "Adres odebrał testowe zdarzenie" (the URL received the test event) means the URL and secret match (the test `ping` event does not run the workflow). `HTTP 401`: the secret in n8n differs from the panel. `HTTP 404`: the workflow isn't published or the URL is wrong.

Important:

- n8n must be reachable from the internet at a public address over HTTPS (port 443). TodayReply rejects internal network addresses and ports other than 80 and 443, including n8n's default `:5678`. n8n Cloud or n8n behind a reverse proxy with HTTPS works. Plain HTTP on port 80 is accepted, but conversation content then travels unencrypted.
- One webhook in the panel has one secret. A second workflow with a trigger needs a second webhook and a second credential with the same API key and the new secret.
- Don't paste the test URL (`/webhook-test/`) into the panel: n8n listens there for 120 seconds and for a single call only. To build a workflow use the examples below (Pin data in n8n) or the first real execution (Executions → Debug in editor).
- A webhook in the panel has its own event list. An event the node doesn't listen to gets 200 and doesn't run the workflow.

## Webhook payload

TodayReply sends `POST` with `Content-Type: application/json` and the header `X-Helpdesk-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.body", key: secret>`. The node outputs the whole event: `{event, created_at, data}`. Times are milliseconds since 1970-01-01 (UTC).

`message.received` (a message from the customer; automatic e-mails and blocked senders don't count):

```json
{
  "event": "message.received",
  "created_at": 1794700800123,
  "data": {
    "thread": {
      "id": 1234,
      "channel_id": 7,
      "channel_type": "allegro",
      "kind": "message",
      "customer": "kupujacy_123",
      "subject": "Pytanie o zamówienie",
      "status": "open",
      "order_ref": "8f2c4a10-4f8e-11f1-9c2b-0b1d2f3a4c5d"
    },
    "message": {
      "id": 98765,
      "author": "customer",
      "body": "Dzień dobry, kiedy wyślecie paczkę?",
      "created_at": 1794700790000
    }
  }
}
```

`message.sent` (a reply sent from TodayReply by a person, AI, an autoresponder or an API key; no `message.id`; `author`: `agent`, `ai` or `auto`):

```json
{
  "event": "message.sent",
  "created_at": 1794700860123,
  "data": {
    "thread": { "id": 1234, "channel_id": 7, "channel_type": "allegro", "kind": "message", "customer": "kupujacy_123", "subject": "Pytanie o zamówienie", "status": "pending", "order_ref": "8f2c4a10-4f8e-11f1-9c2b-0b1d2f3a4c5d" },
    "message": { "author": "agent", "body": "Dzień dobry, paczka wyjdzie dziś do 15:00.", "created_at": 1794700860123 }
  }
}
```

`thread.closed` (closed by a person, a rule, an API key or the marketplace):

```json
{
  "event": "thread.closed",
  "created_at": 1794700920123,
  "data": {
    "thread": { "id": 1234, "channel_id": 7, "channel_type": "allegro", "kind": "message", "customer": "kupujacy_123", "subject": "Pytanie o zamówienie", "status": "closed", "order_ref": "8f2c4a10-4f8e-11f1-9c2b-0b1d2f3a4c5d" }
  }
}
```

The same examples are in `test/fixtures/delivery.json`; TodayReply's tests check that real events have the same fields.

## Example workflows

1. **New message to Slack**: TodayReply Trigger (Message Received) → Slack, text `{{ $json.data.thread.customer }}: {{ $json.data.message.body }}` and link `https://todayreply.pl/inbox/{{ $json.data.thread.id }}`. The conversation isn't read, so it stays unread in the panel.
2. **Conversations handed to a human, every morning**: Schedule Trigger → TodayReply (Conversation → Get Many, Filters: Needs Human Only and Status Open, Sort: Waiting Longest) → e-mail or Slack with `customer`, `snippet` and a panel link.
3. **Closed conversations in a sheet**: TodayReply Trigger (Conversation Closed) → TodayReply (Conversation → Get, Conversation By ID: `{{ $json.data.thread.id }}`) → Google Sheets: customer, channel, message count `{{ $json.messages.length }}`, order number.

## Security and limits

- Keep the secret and API key in the n8n credential: n8n encrypts it and leaves it out of workflow exports.
- A request signed more than 5 minutes before or after the n8n server's time is rejected. Keep the n8n server's clock in sync (NTP).
- Within that window a signed request can be sent again and passes too: the trigger doesn't remember deliveries and TodayReply sends no delivery ID. HTTPS makes this harder but not impossible, since a signed request can end up elsewhere, e.g. in a proxy log. If the workflow does something irreversible, drop repeats with the Remove Duplicates node (*Remove Items Processed in Previous Executions*, since every delivery is a separate execution): `message.received` on `data.message.id`, `message.sent` (no `message.id`) on `data.thread.id` plus `data.message.created_at`, and `thread.closed` on `data.thread.id` plus the event's `created_at`.
- TodayReply sends each event once, without retries. If n8n was down the event is lost: for important processes add a periodic Get Many as a backstop.
- After deleting or deactivating a workflow, delete its webhook in the panel too, otherwise TodayReply keeps sending events and records `HTTP 404` on the webhook.
- Get marks the conversation as read. Get Many has no pagination: at most 200 conversations, pinned first, so narrow the list with filters.

## What the nodes don't do

- **Replies, notes, status changes, assignment, tags**: the TodayReply public API is read-only by design. A message sent to a customer can't be taken back, and closing a conversation sends the customer a survey.
- **Automatic webhook registration**: an API key can't create webhooks; an admin does it in the panel, so you copy the URL and secret by hand.
- **Polling trigger**: the API has no "changed since" filter, so use Schedule Trigger with Get Many instead.

## Compatibility

- `n8nNodesApiVersion` 1, no runtime dependencies.
- Tested on n8n 2.47.7. Other versions untested.
- The package doesn't use `toPathSegment` (requires n8n 2.46.1), so it doesn't raise the minimum n8n version.

## Development

```bash
npm install
npm run build     # n8n-node build
npm run lint      # n8n-node lint (strict mode, default eslint.config.mjs)
npm test          # build and node:test tests from test/
npm run dev       # n8n with this package at http://localhost:5678 (n8n-node dev)
```

Releases are published only from GitHub Actions with npm provenance (`.github/workflows/publish.yml`): `npm run release` on `main` creates the version tag that triggers it.

## License

[MIT](LICENSE.md)
