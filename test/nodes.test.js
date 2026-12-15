'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { context, hookContext } = require('./harness.js');
const { ArabyBot } = require('../dist/nodes/ArabyBot/ArabyBot.node.js');
const { ArabyBotStoreTrigger } = require('../dist/nodes/ArabyBotStoreTrigger/ArabyBotStoreTrigger.node.js');
const pkg = require('../package.json');

const node = new ArabyBot();
const run = (ctx) => node.execute.call(ctx);

test('send template: POST with the bearer key, empty optional fields left out', async () => {
  const ctx = context(
    { resource: 'whatsappMessage', operation: 'sendTemplate', to: '966500000000', template: 'order_ready', additionalFields: { reference: 'o-1042', variables: ['Sara', '1042'] } },
    () => ({ status: 200, body: { success: true, id: 5, status: 'accepted' } }),
  );
  const [out] = await run(ctx);
  assert.equal(out[0].json.id, 5);
  assert.deepEqual(out[0].pairedItem, { item: 0 });
  const req = ctx.sent[0];
  assert.equal(req.credName, 'arabyBotSendApi');
  assert.equal(req.method, 'POST');
  assert.equal(req.baseURL + req.url, 'https://app.arabybot.com/api/v1/messages/template');
  assert.equal(req.headers.Authorization, 'Bearer abk_test');
  assert.deepEqual(req.body, { to: '966500000000', template: 'order_ready', variables: ['Sara', '1042'], reference: 'o-1042' });
});

test('a refusal stops the item with ArabyBot’s code and English message', async () => {
  const ctx = context(
    { resource: 'whatsappMessage', operation: 'sendText', to: '1', text: 'hi', additionalFields: {} },
    () => ({ status: 409, body: { success: false, error_code: 'NO_NUMBER', message: 'لا يوجد رقم', message_en: 'No WhatsApp number is connected.' } }),
  );
  await assert.rejects(run(ctx), (e) => e.message === 'NO_NUMBER: No WhatsApp number is connected.' && e.httpCode === '409');
});

test('continue on fail turns the refusal into an output item', async () => {
  const ctx = context(
    { resource: 'order', operation: 'get', orderNumber: '77' },
    () => ({ status: 404, body: { ok: false, error: 'not_found' } }),
    { continueOnFail: true },
  );
  const [out] = await run(ctx);
  assert.match(out[0].json.error, /^not_found/);
});

test('OTP send is signed over the exact body that leaves', async () => {
  const ctx = context(
    { resource: 'verificationCode', operation: 'send', phone: '201000000000', otpFields: { length: 6, metadata: '{"user":9}' } },
    () => ({ status: 200, body: { success: true, request_id: 'r-1', expires_in: 300 } }),
  );
  const [out] = await run(ctx);
  assert.equal(out[0].json.request_id, 'r-1');
  const req = ctx.sent[0];
  assert.equal(typeof req.body, 'string');
  assert.deepEqual(JSON.parse(req.body), { phone: '201000000000', length: 6, metadata: { user: 9 } });
  assert.equal(req.headers['X-Public-Key'], 'ab_otp_pub');
  assert.equal(req.headers['X-Signature'], 'sha256=' + createHmac('sha256', 'sk_otp_secret').update(req.body).digest('hex'));
});

test('OTP verify: a wrong code is an output with verified=false, sent once', async () => {
  const ctx = context(
    { resource: 'verificationCode', operation: 'verify', requestId: 'r-1', code: '123456' },
    () => ({ status: 401, body: { success: false, error_code: 'invalid_code', message: 'Wrong code', attempts_remaining: 2 } }),
  );
  const [out] = await run(ctx);
  assert.deepEqual(out[0].json, { verified: false, request_id: 'r-1', reason: 'invalid_code', message: 'Wrong code', attempts_remaining: 2 });
  assert.equal(ctx.sent.length, 1);
});

test('OTP verify: a key problem still stops the workflow, without sending the code again', async () => {
  const ctx = context(
    { resource: 'verificationCode', operation: 'verify', requestId: 'r-1', code: '1' },
    () => ({ status: 401, body: { success: false, error_code: 'invalid_key', message: 'Invalid or inactive public key' } }),
  );
  await assert.rejects(run(ctx), (e) => e.message.startsWith('invalid_key'));
  assert.equal(ctx.sent.length, 1);
});

test('OTP verify: a right code is verified=true', async () => {
  const ctx = context(
    { resource: 'verificationCode', operation: 'verify', requestId: 'r-1', code: '482913' },
    () => ({ status: 200, body: { success: true, request_id: 'r-1', phone: '2010', verified_at: '2026-12-04T10:00:00+02:00' } }),
  );
  const [out] = await run(ctx);
  assert.equal(out[0].json.verified, true);
  assert.equal(out[0].json.phone, '2010');
});

test('orders: limit 60 reads two pages and returns one item per order', async () => {
  const page = (n, more) => ({ status: 200, body: { ok: true, orders: Array.from({ length: 50 }, (_, k) => ({ number: `${n}-${k}` })), page: n, has_more: more } });
  const ctx = context(
    { resource: 'order', operation: 'getAll', returnAll: false, limit: 60, filters: { status: 'new' } },
    (opts, nth) => page(nth, true),
  );
  const [out] = await run(ctx);
  assert.equal(out.length, 60);
  assert.equal(ctx.sent.length, 2);
  assert.deepEqual(ctx.sent[1].qs, { status: 'new', page: 2 });
  assert.equal(ctx.sent[0].headers.Authorization, 'Bearer abst_test');
});

const fullOrder = {
  id: 9, number: '1042', status: 'new', cancel_reason: null, payment_method: 'cod', payment_status: 'pending', currency: 'EGP',
  subtotal: 500, discount: 0, shipping: 50, fee: 0, vat: 0, total: 550, refunded: 0, coupon: null, note: null, tags: null,
  customer: { name: 'Mona Adel', phone: '+201000000000' },
  shipping_address: { country: 'EG', region: 'Cairo', city: 'Nasr City', address: '12 Street', pickup: false },
  items: [{ product_id: 3, qty: 2 }], created_at: '2026-12-04 10:00:00',
};

test('Simplify (on by default): an order is ten flat fields; off returns it as ArabyBot sent it', async () => {
  const on = context({ resource: 'order', operation: 'get', orderNumber: '1042' }, () => ({ status: 200, body: { ok: true, order: fullOrder } }));
  const [[a]] = await run(on);
  assert.deepEqual(a.json, {
    id: 9, number: '1042', status: 'new', total: 550, currency: 'EGP', payment_method: 'cod',
    customer_name: 'Mona Adel', customer_phone: '+201000000000', city: 'Nasr City', created_at: '2026-12-04 10:00:00',
  });
  assert.ok(Object.keys(a.json).length <= 10, 'n8n: Simplify returns at most 10 fields');
  const off = context({ resource: 'order', operation: 'get', orderNumber: '1042', simplify: false }, () => ({ status: 200, body: { ok: true, order: fullOrder } }));
  const [[b]] = await run(off);
  assert.deepEqual(b.json, fullOrder);
});

test('Simplify: a product keeps ten fields and its variants become a count', async () => {
  const product = { id: 3, name: 'Cotton T-shirt', sku: 'TS-1', price: 250, price_on_request: false, compare_at_price: null, track_stock: true, stock: 40, visible: true, url: 'https://s/p/t', image_url: '', variants: [{ id: 1 }, { id: 2 }] };
  const ctx = context({ resource: 'product', operation: 'getAll', returnAll: true }, () => ({ status: 200, body: { ok: true, products: [product], has_more: false } }));
  const [[x]] = await run(ctx);
  assert.equal(Object.keys(x.json).length, 10);
  assert.equal(x.json.variant_count, 2);
  assert.equal(x.json.compare_at_price, undefined);
});

test('a refusal says what happened and how to solve it, without the words n8n asks to avoid', async () => {
  const cases = [
    [401, { ok: false, error: 'unauthorized', message: 'Missing or unknown API key.' }, /credential/],
    [403, { ok: false, error: 'read_only_key', message: 'This key can only read.' }, /write access/],
    [404, { ok: false, error: 'not_found' }, /number or ID/],
    [429, { ok: false, error: 'rate_limited', retry_after: 12 }, /Wait 12 seconds/],
    [503, { ok: false, error: 'busy' }, /in a minute/],
  ];
  for (const [status, body, hint] of cases) {
    const ctx = context({ resource: 'order', operation: 'get', orderNumber: '1' }, () => ({ status, body }));
    await assert.rejects(run(ctx), (e) => {
      assert.match(e.message, new RegExp('^' + body.error));
      assert.match(e.description, hint);
      assert.doesNotMatch(e.description, /\b(error|problem|failure|mistake)\b/i);
      return true;
    });
  }
});

test('stock: «add or remove» sends delta and the variant', async () => {
  const ctx = context(
    { resource: 'product', operation: 'updateStock', productId: 311, stockMode: 'delta', quantity: -2, productFields: { variant_id: 87 } },
    () => ({ status: 200, body: { ok: true, product_id: 311, stock: 10 } }),
  );
  await run(ctx);
  assert.equal(ctx.sent[0].url, '/store_api/v1/products/311/stock');
  assert.deepEqual(ctx.sent[0].body, { delta: -2, variant_id: 87 });
});

test('order status and tracking return the order itself', async () => {
  const order = { number: '1042', status: 'shipped' };
  const ctx = context(
    { resource: 'order', operation: (i) => (i === 0 ? 'updateStatus' : 'addTracking'), orderNumber: '1042', status: 'shipped', statusFields: { note: '' }, trackingNumber: '345', trackingFields: { carrier: 'Aramex', trackingUrl: '' } },
    () => ({ status: 200, body: { ok: true, order } }),
    { items: [{ json: {} }, { json: {} }] },
  );
  const [out] = await run(ctx);
  assert.deepEqual(out.map((o) => o.json), [order, order]);
  assert.deepEqual(ctx.sent[0].body, { status: 'shipped' });
  assert.deepEqual(ctx.sent[1].body, { carrier: 'Aramex', number: '345' });
});

test('template list for the dropdown shows approved templates only', async () => {
  const ctx = context({}, () => ({
    status: 200,
    body: { success: true, templates: [{ name: 'a', language: 'ar', status: 'APPROVED', body: 'Hi {{1}}' }, { name: 'b', language: 'en', status: 'PENDING', body: '' }] },
  }));
  const options = await node.methods.loadOptions.getTemplates.call(ctx);
  assert.deepEqual(options, [{ name: 'a (ar)', value: 'a', description: 'Hi {{1}}' }]);
});

test('optional fields sit in a collection, never at the top of the form (n8n review 2026-12)', () => {
  const top = (n) => node.description.properties.filter((p) => p.name === n);
  for (const n of ['from', 'note', 'carrier', 'trackingUrl', 'variables']) assert.equal(top(n).length, 0, n + ' is at the top level');
  // every top-level field n8n's scanner checks is either required or a mode with a default (2026-12-15: 0 warnings)
  for (const n of ['trackingNumber', 'stockMode']) assert.equal(top(n)[0].required, true, n + ' must be required');
  const coll = (name, op) => node.description.properties.find((p) => p.name === name && p.type === 'collection' && p.displayOptions.show.operation.includes(op));
  assert.deepEqual(coll('filters', 'getAll').options.map((o) => o.name).filter((n) => n === 'from'), ['from']);
  assert.deepEqual(coll('statusFields', 'updateStatus').options.map((o) => o.name), ['note']);
  assert.deepEqual(coll('trackingFields', 'addTracking').options.map((o) => o.name), ['carrier', 'trackingUrl']);
  assert.equal(node.description.properties.filter((p) => p.type === 'notice' && p.displayOptions?.show?.resource?.includes('verificationCode')).length, 0);
  const trig = new ArabyBotStoreTrigger().description.properties.find((p) => p.type === 'notice');
  assert.ok(!/write access|Store settings/.test(trig.displayName), 'setup steps belong in the README');
});

test('template list: From Number filter reaches the query; without it nothing is sent', async () => {
  const body = { success: true, templates: [] };
  const a = context({ resource: 'whatsappTemplate', operation: 'getAll', filters: { from: '966500000001' } }, () => ({ status: 200, body }));
  await run(a);
  assert.equal(a.sent[0].qs.from, '966500000001');
  const b = context({ resource: 'whatsappTemplate', operation: 'getAll' }, () => ({ status: 200, body }));
  await run(b);
  assert.ok(!b.sent[0].qs || !b.sent[0].qs.from);
});

test('status note and tracking carrier/link from their collections reach the body', async () => {
  const order = { number: '7', status: 'confirmed' };
  const ctx = context(
    { resource: 'order', operation: (i) => (i === 0 ? 'updateStatus' : 'addTracking'), orderNumber: '7', status: 'confirmed', statusFields: { note: 'called the customer' }, trackingNumber: '88', trackingFields: { carrier: 'SMSA', trackingUrl: 'https://example.com/t/7' } },
    () => ({ status: 200, body: { ok: true, order } }),
    { items: [{ json: {} }, { json: {} }] },
  );
  await run(ctx);
  assert.deepEqual(ctx.sent[0].body, { status: 'confirmed', note: 'called the customer' });
  assert.deepEqual(ctx.sent[1].body, { carrier: 'SMSA', number: '88', url: 'https://example.com/t/7' });
});

test('every operation has an action, every node file is listed in package.json', () => {
  const ops = node.description.properties.filter((p) => p.name === 'operation');
  for (const o of ops) for (const opt of o.options) assert.ok(opt.action, opt.value);
  for (const f of [...pkg.n8n.nodes, ...pkg.n8n.credentials]) assert.ok(require('node:fs').existsSync(require('node:path').join(__dirname, '..', f)), f);
  assert.ok(pkg.keywords.includes('n8n-community-node-package'));
});

// ── trigger ───────────────────────────────────────────────────────────────────

function hook(body, { secret = 'whsec', ts = Math.floor(Date.now() / 1000), sign = true, events = ['order.created'] } = {}) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  const headers = {
    'x-arabybot-timestamp': String(ts),
    'x-arabybot-delivery': '991',
    ...(sign ? { 'x-arabybot-signature': 'sha256=' + createHmac('sha256', secret).update(ts + '.' + raw).digest('hex') } : {}),
  };
  const answer = {};
  const ctx = {
    getRequestObject: () => ({ rawBody: Buffer.from(raw), body: JSON.parse(raw), headers }),
    getResponseObject: () => ({ status(c) { answer.status = c; return this; }, json(b) { answer.body = b; return this; } }),
    getWorkflowStaticData: () => ({ webhookId: 7, secret: 'whsec' }),
    getNodeParameter: (name, fallback) => (name === 'events' ? events : fallback),
  };
  return { ctx, answer };
}

const trigger = new ArabyBotStoreTrigger();

test('trigger: a signed order.created runs the workflow with the order', async () => {
  const { ctx } = hook({ event: 'order.created', store_id: 4, sent_at: 'x', order: { number: '1042', total: 240.0 } });
  const r = await trigger.webhook.call(ctx);
  assert.equal(r.workflowData[0][0].json.order.number, '1042');
  assert.equal(r.workflowData[0][0].json.delivery_id, '991');
});

test('trigger: a wrong secret, a missing signature or an old timestamp is refused', async () => {
  for (const opts of [{ secret: 'other' }, { sign: false }, { ts: Math.floor(Date.now() / 1000) - 600 }]) {
    const { ctx, answer } = hook({ event: 'order.created', order: {} }, opts);
    const r = await trigger.webhook.call(ctx);
    assert.deepEqual(r, { noWebhookResponse: true });
    assert.equal(answer.status, 401);
  }
});

test('trigger: the store’s test ping and events not chosen are answered without running', async () => {
  let { ctx } = hook({ event: 'ping', store_id: 4 });
  assert.deepEqual(await trigger.webhook.call(ctx), { webhookResponse: { ok: true } });
  ({ ctx } = hook({ event: 'order.updated', order: {} }, { events: ['order.created'] }));
  const r = await trigger.webhook.call(ctx);
  assert.equal(r.workflowData, undefined);
  assert.equal(r.webhookResponse.ignored, 'order.updated');
});

// ── trigger: the store address follows the workflow ──────────────────────────

test('switching on adds the address to the store with the store key and keeps its secret', async () => {
  const ctx = hookContext(() => ({ status: 200, body: { ok: true, webhook: { id: 7, url: 'https://n8n.example.com/webhook/abc', events: ['order.created', 'order.updated'], active: true, secret: 'whsec' } } }), {
    events: ['order.created', 'order.updated'],
  });
  assert.equal(await trigger.webhookMethods.default.create.call(ctx), true);
  const req = ctx.sent[0];
  assert.equal(req.credName, 'arabyBotStoreApi');
  assert.equal(req.method, 'POST');
  assert.equal(req.baseURL + req.url, 'https://app.arabybot.com/store_api/v1/webhooks');
  assert.equal(req.headers.Authorization, 'Bearer abst_test');
  assert.deepEqual(req.body, { url: 'https://n8n.example.com/webhook/abc', events: ['order.created', 'order.updated'] });
  assert.deepEqual(ctx.staticData, { webhookId: 7, secret: 'whsec' });
});

test('switching on says why the store refused (a read-only key, three addresses already, an http address)', async () => {
  const ctx = hookContext(() => ({ status: 409, body: { ok: false, error: 'webhook_limit', message: 'This store already has 3 webhook addresses. Remove one first.' } }));
  await assert.rejects(trigger.webhookMethods.default.create.call(ctx), (e) => e.message === 'webhook_limit: This store already has 3 webhook addresses. Remove one first.');
  assert.deepEqual(ctx.staticData, {});
});

test('checkExists: nothing saved asks nothing; the saved address is found; one removed in the store is forgotten', async () => {
  let ctx = hookContext(() => assert.fail('no request without a saved address'));
  assert.equal(await trigger.webhookMethods.default.checkExists.call(ctx), false);

  const list = { status: 200, body: { ok: true, webhooks: [{ id: 7, url: 'https://n8n.example.com/webhook/abc', events: ['order.created'], active: true }] } };
  ctx = hookContext(() => list, { staticData: { webhookId: 7, secret: 'whsec' } });
  assert.equal(await trigger.webhookMethods.default.checkExists.call(ctx), true);
  assert.equal(ctx.sent[0].method, 'GET');

  ctx = hookContext(() => ({ status: 200, body: { ok: true, webhooks: [] } }), { staticData: { webhookId: 7, secret: 'whsec' } });
  assert.equal(await trigger.webhookMethods.default.checkExists.call(ctx), false);
  assert.deepEqual(ctx.staticData, {});
});

test('switching off removes the address; already gone is fine; a failure keeps it to try again', async () => {
  let ctx = hookContext(() => ({ status: 200, body: { ok: true, deleted: true, id: 7 } }), { staticData: { webhookId: 7, secret: 'whsec' } });
  assert.equal(await trigger.webhookMethods.default.delete.call(ctx), true);
  assert.equal(ctx.sent[0].method, 'DELETE');
  assert.equal(ctx.sent[0].url, '/store_api/v1/webhooks/7');
  assert.deepEqual(ctx.staticData, {});

  ctx = hookContext(() => ({ status: 404, body: { ok: false, error: 'not_found' } }), { staticData: { webhookId: 7, secret: 'whsec' } });
  assert.equal(await trigger.webhookMethods.default.delete.call(ctx), true);
  assert.deepEqual(ctx.staticData, {});

  ctx = hookContext(() => ({ status: 500, body: { ok: false, error: 'server_error' } }), { staticData: { webhookId: 7, secret: 'whsec' } });
  assert.equal(await trigger.webhookMethods.default.delete.call(ctx), false);
  assert.deepEqual(ctx.staticData, { webhookId: 7, secret: 'whsec' });
});
