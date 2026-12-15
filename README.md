# n8n-nodes-arabybot

[n8n](https://n8n.io) community nodes for [ArabyBot](https://arabybot.com), the Arabic-first platform for selling and serving customers on WhatsApp, Messenger, Instagram and TikTok.

- **ArabyBot**: send WhatsApp templates and texts, send and verify WhatsApp verification codes, and manage store orders and products.
- **ArabyBot Store Trigger**: starts a workflow when an order is created or changes in your ArabyBot store.

## Installation

In n8n, open **Settings → Community Nodes → Install** and enter:

```
n8n-nodes-arabybot
```

For self-hosted n8n you can also run `npm install n8n-nodes-arabybot` in your n8n folder. See the [n8n community nodes guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Credentials

| Credential | Used for | Where to get it |
| --- | --- | --- |
| ArabyBot WhatsApp Send API | WhatsApp Message, WhatsApp Template | ArabyBot dashboard → Developer tools → a send key (`abk_…`) |
| ArabyBot WhatsApp OTP API | Verification Code | ArabyBot dashboard → OTP → your app: public key (`ab_otp_…`), plus the secret (`sk_otp_…`) when «Sign requests» is on |
| ArabyBot Store API | Order, Product, ArabyBot Store Trigger | Store settings → Connect other software → API keys (`abst_…`). Changes, and the trigger, need a key with write access. |

## Operations

**WhatsApp Message**
- Send Template: pick an approved template from the list, then fill its variables, header and buttons under **Additional Fields**.
- Send Text: works only inside the 24 hours after the customer's last message.
- Get Status: accepted, queued, sent, delivered, read or failed.

Give a message a **Reference** (your own ID, e.g. `order-1042-shipped`). If the same reference comes again, the first message is returned instead of sending a second one. This makes retries safe.

**WhatsApp Template**
- Get Many: the account's templates with their status and body. Under **Filters**, **From Number** picks one number when the account has more than one.

**Verification Code**
- Send: sends a one-time code over WhatsApp and returns a `request_id`.
- Verify: checks the code the person typed. A wrong, expired or used-up code does not stop the workflow. The output has `verified: false` and the `reason`, so an IF node can branch on `verified`.
- Resend and Get Status.

**Order**
- Get Many: newest first, filtered by status and creation date.
- Get.
- Update Status: `new`, `confirmed`, `preparing`, `shipped`, `delivered`, `returned` or `cancelled`. Moves the store does not allow are refused. An optional **Note** (under **Additional Fields**) is written in the order's log.
- Add Tracking: the tracking number, with the carrier and the tracking link under **Additional Fields**.

**Simplify** (on by default for Order Get, Order Get Many and Product Get Many) returns ten flat fields: an order's `id`, `number`, `status`, `total`, `currency`, `payment_method`, `customer_name`, `customer_phone`, `city` and `created_at`; a product's `id`, `name`, `sku`, `price`, `stock`, `track_stock`, `visible`, `url`, `image_url` and `variant_count`. Turn it off to get the full record with items, address, tracking and variants.

**Product**
- Get Many: with variants and stock.
- Update Stock: set the quantity, or add or remove a number.
- Update Price: the product's price, or one variant's price.

## Store trigger

1. Add the **ArabyBot Store Trigger** node, choose the events (Order Created, Order Updated) and an **ArabyBot Store API** credential whose key has write access.
2. Activate the workflow. The node adds its address to your store (**Store settings → Connect other software → «Connect your systems (webhooks)»**) and keeps the address's signing secret. Deactivating the workflow removes the address again.

Your n8n must be reachable on a public `https://` address: the store sends only to those. A store holds up to 3 webhook addresses. The store's test button sends a ping, which the node answers without running the workflow.

Every delivery is checked: the signature (`X-ArabyBot-Signature`, HMAC-SHA256 over `timestamp.body`) must match, and the timestamp must be less than 5 minutes old. Anything else is answered with 401.

## Example: confirm cash-on-delivery orders on WhatsApp

ArabyBot Store Trigger (Order Created) → IF `{{$json.order.payment_method}}` is `cod` → ArabyBot (WhatsApp Message → Send Template `order_confirm`, To `{{$json.order.customer.phone}}`, Reference `confirm-{{$json.order.number}}`).

## Limits

The send API allows 600 requests a minute per key, and the store API allows 120. Over the limit, ArabyBot answers 429 with the seconds to wait. The node reports this as an error with that wait.

## Links

- Developers: https://arabybot.com/developers
- WhatsApp OTP API: https://arabybot.com/guides/whatsapp-otp-api
- Store webhooks: https://arabybot.com/guides/store-webhooks
- Node.js SDK: https://www.npmjs.com/package/@arabybot/sdk
- Support: support@arabybot.com

## License

MIT
