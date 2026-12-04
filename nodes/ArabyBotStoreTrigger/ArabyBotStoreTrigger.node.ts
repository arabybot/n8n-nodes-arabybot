import { howToSolve } from '../ArabyBot/hints';
import { createHmac, timingSafeEqual } from 'crypto';
import {
	NodeApiError,
	NodeConnectionTypes,
	type IDataObject,
	type IHookFunctions,
	type IHttpRequestMethods,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
	type JsonObject,
} from 'n8n-workflow';

const BASE_URL = 'https://app.arabybot.com';
const TOLERANCE_SECONDS = 300;

function sameSignature(given: string, expected: string): boolean {
	const a = Buffer.from(given.replace(/^sha256=/i, ''), 'utf8');
	const b = Buffer.from(expected, 'utf8');
	return a.length === b.length && timingSafeEqual(a, b);
}

/** One store API call with the store key; a refusal stops with ArabyBot's own code and words. */
async function storeApi(
	ctx: IHookFunctions,
	method: IHttpRequestMethods,
	url: string,
	body?: IDataObject,
): Promise<{ status: number; body: IDataObject }> {
	const res = (await ctx.helpers.httpRequestWithAuthentication.call(ctx, 'arabyBotStoreApi', {
		method,
		baseURL: BASE_URL,
		url,
		body,
		json: true,
		headers: { Accept: 'application/json' },
		ignoreHttpStatusErrors: true,
		returnFullResponse: true,
	})) as { statusCode?: number; body?: unknown } | undefined;
	const status = Number(res?.statusCode) || 0;
	const data = res?.body && typeof res.body === 'object' ? (res.body as IDataObject) : {};
	return { status, body: data };
}

function refusal(ctx: IHookFunctions, r: { status: number; body: IDataObject }): NodeApiError {
	const code = String(r.body.error_code ?? r.body.error ?? 'HTTP_' + r.status);
	const message = String(r.body.message_en ?? r.body.message ?? 'ArabyBot refused the request');
	return new NodeApiError(ctx.getNode(), { ...r.body, message } as JsonObject, {
		httpCode: String(r.status),
		message: code + ': ' + message,
		description: howToSolve(r.status, r.body.retry_after),
	});
}

export class ArabyBotStoreTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'ArabyBot Store Trigger',
		name: 'arabyBotStoreTrigger',
		icon: { light: 'file:../../icons/arabybot.svg', dark: 'file:../../icons/arabybot.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when an order is created or changes in an ArabyBot store',
		defaults: { name: 'ArabyBot Store Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'arabyBotStoreApi', required: true }],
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
					'When the workflow is switched on, this node adds its address to your ArabyBot store (Store settings → Connect other software → «Connect your systems (webhooks)») and removes it when switched off. The store key needs write access. Every delivery is checked against the address’s signing secret.',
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
					{
						name: 'Order Updated',
						value: 'order.updated',
						description: 'An order’s status or details changed',
					},
				],
				default: ['order.created'],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (data.webhookId === undefined) return false;
				const r = await storeApi(this, 'GET', '/store_api/v1/webhooks');
				if (r.status < 200 || r.status >= 300) throw refusal(this, r);
				const url = this.getNodeWebhookUrl('default');
				const hooks = (r.body.webhooks as IDataObject[] | undefined) ?? [];
				if (hooks.some((h) => Number(h.id) === Number(data.webhookId) && h.url === url)) return true;
				// removed in the store settings meanwhile: forget it, so it is added again
				delete data.webhookId;
				delete data.secret;
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const r = await storeApi(this, 'POST', '/store_api/v1/webhooks', {
					url: this.getNodeWebhookUrl('default'),
					events: this.getNodeParameter('events', []) as string[],
				});
				const hook = r.body.webhook as IDataObject | undefined;
				if (r.status < 200 || r.status >= 300 || hook?.id === undefined || !hook.secret) {
					throw refusal(this, r);
				}
				const data = this.getWorkflowStaticData('node');
				data.webhookId = hook.id;
				data.secret = hook.secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const data = this.getWorkflowStaticData('node');
				if (data.webhookId !== undefined) {
					const r = await storeApi(this, 'DELETE', '/store_api/v1/webhooks/' + String(data.webhookId));
					// already gone from the store is fine; anything else keeps it to try again
					if ((r.status < 200 || r.status >= 300) && r.status !== 404) return false;
				}
				delete data.webhookId;
				delete data.secret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		const res = this.getResponseObject();
		const secret = String(this.getWorkflowStaticData('node').secret ?? '');

		const raw =
			req.rawBody !== undefined
				? Buffer.from(req.rawBody).toString('utf8')
				: JSON.stringify(req.body ?? {});
		const timestamp = String(req.headers['x-arabybot-timestamp'] ?? '');
		const signature = String(req.headers['x-arabybot-signature'] ?? '');

		const reject = (status: number, reason: string): IWebhookResponseData => {
			res.status(status).json({ ok: false, error: reason });
			return { noWebhookResponse: true };
		};

		if (!secret || !signature || !/^\d+$/.test(timestamp)) return reject(401, 'missing_signature');
		if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > TOLERANCE_SECONDS) {
			return reject(401, 'stale_timestamp');
		}
		const expected = createHmac('sha256', secret)
			.update(timestamp + '.' + raw)
			.digest('hex');
		if (!sameSignature(signature, expected)) return reject(401, 'bad_signature');

		let event: IDataObject;
		try {
			event = JSON.parse(raw) as IDataObject;
		} catch {
			return reject(400, 'bad_json');
		}

		// The store's «test» button sends a ping: answered, never run as an order.
		if (event.event === 'ping') return { webhookResponse: { ok: true } };

		const wanted = this.getNodeParameter('events', []) as string[];
		if (!wanted.includes(String(event.event))) {
			return { webhookResponse: { ok: true, ignored: event.event } };
		}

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
