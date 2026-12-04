'use strict';

const { createHmac, timingSafeEqual } = require('crypto');

const TOLERANCE_SECONDS = 300;

function sameSignature(given, expected) {
  const a = Buffer.from(String(given || '').replace(/^sha256=/i, ''), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

class ArabyBotStoreTrigger {
  constructor() {
    this.description = {
      displayName: 'ArabyBot Store Trigger',
      name: 'arabyBotStoreTrigger',
      icon: 'file:arabybot.svg',
      group: ['trigger'],
      version: 1,
      subtitle: '={{$parameter["events"].join(", ")}}',
      description: 'Starts the workflow when an order is created or changes in an ArabyBot store',
      defaults: { name: 'ArabyBot Store Trigger' },
      inputs: [],
      outputs: ['main'],
      credentials: [{ name: 'arabyBotWebhookApi', required: true }],
      webhooks: [
        {
          name: 'default',
          httpMethod: 'POST',
          responseMode: 'onReceived',
          path: 'webhook',
        },
      ],
      properties: [
        {
          displayName:
            'Copy the Production URL above into your ArabyBot store: Store settings → Connect other software → «Connect your systems (webhooks)». Then put that address’s «Signing secret» in this node’s credential. Every delivery is checked against it.',
          name: 'setupNotice',
          type: 'notice',
          default: '',
        },
        {
          displayName: 'Events',
          name: 'events',
          type: 'multiOptions',
          required: true,
          options: [
            { name: 'Order Created', value: 'order.created', description: 'A new order arrived' },
            { name: 'Order Updated', value: 'order.updated', description: 'An order’s status or details changed' },
          ],
          default: ['order.created'],
        },
      ],
    };
  }

  async webhook() {
    const req = this.getRequestObject();
    const res = this.getResponseObject();
    const credentials = await this.getCredentials('arabyBotWebhookApi');
    const secret = String((credentials && credentials.secret) || '');

    const raw = req.rawBody !== undefined ? Buffer.from(req.rawBody).toString('utf8') : JSON.stringify(req.body || {});
    const timestamp = String(req.headers['x-arabybot-timestamp'] || '');
    const signature = String(req.headers['x-arabybot-signature'] || '');

    const reject = (status, reason) => {
      res.status(status).json({ ok: false, error: reason });
      return { noWebhookResponse: true };
    };

    if (!secret || !signature || !/^\d+$/.test(timestamp)) return reject(401, 'missing_signature');
    if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > TOLERANCE_SECONDS) return reject(401, 'stale_timestamp');
    const expected = createHmac('sha256', secret).update(timestamp + '.' + raw).digest('hex');
    if (!sameSignature(signature, expected)) return reject(401, 'bad_signature');

    let event;
    try {
      event = JSON.parse(raw);
    } catch {
      return reject(400, 'bad_json');
    }

    // The store's «test» button sends a ping: answered, never run as an order.
    if (event.event === 'ping') return { webhookResponse: { ok: true } };

    const wanted = this.getNodeParameter('events', []);
    if (!wanted.includes(event.event)) return { webhookResponse: { ok: true, ignored: event.event } };

    return {
      workflowData: [
        [
          {
            json: {
              event: event.event,
              store_id: event.store_id,
              sent_at: event.sent_at,
              delivery_id: req.headers['x-arabybot-delivery'],
              ...(event.order ? { order: event.order } : {}),
            },
          },
        ],
      ],
    };
  }
}

module.exports = { ArabyBotStoreTrigger };
