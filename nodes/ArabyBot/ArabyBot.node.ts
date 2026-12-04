import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestMethods,
	type ILoadOptionsFunctions,
	type INodeExecutionData,
	type INodePropertyOptions,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';

type Context = IExecuteFunctions | ILoadOptionsFunctions;
type Resource = 'whatsappMessage' | 'whatsappTemplate' | 'verificationCode' | 'order' | 'product';

const BASE_URL = 'https://app.arabybot.com';
const ORDER_STATUSES = ['new', 'confirmed', 'preparing', 'shipped', 'delivered', 'returned', 'cancelled'];

const CREDENTIAL_OF: Record<Resource, string> = {
	whatsappMessage: 'arabyBotSendApi',
	whatsappTemplate: 'arabyBotSendApi',
	verificationCode: 'arabyBotOtpApi',
	order: 'arabyBotStoreApi',
	product: 'arabyBotStoreApi',
};

const statusOptions: INodePropertyOptions[] = ORDER_STATUSES.map((s) => ({
	name: s.charAt(0).toUpperCase() + s.slice(1),
	value: s,
}));

const show = (resource: Resource, operation?: string | string[]) => ({
	show: { resource: [resource], ...(operation ? { operation: ([] as string[]).concat(operation) } : {}) },
});

export class ArabyBot implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'ArabyBot',
		name: 'arabyBot',
		icon: { light: 'file:../../icons/arabybot.svg', dark: 'file:../../icons/arabybot.dark.svg' },
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Send WhatsApp templates and texts, WhatsApp verification codes, and manage ArabyBot store orders and products',
		defaults: { name: 'ArabyBot' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'arabyBotSendApi',
				required: true,
				displayOptions: { show: { resource: ['whatsappMessage', 'whatsappTemplate'] } },
			},
			{
				name: 'arabyBotOtpApi',
				required: true,
				displayOptions: { show: { resource: ['verificationCode'] } },
			},
			{
				name: 'arabyBotStoreApi',
				required: true,
				displayOptions: { show: { resource: ['order', 'product'] } },
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Order', value: 'order' },
					{ name: 'Product', value: 'product' },
					{ name: 'Verification Code', value: 'verificationCode' },
					{ name: 'WhatsApp Message', value: 'whatsappMessage' },
					{ name: 'WhatsApp Template', value: 'whatsappTemplate' },
				],
				default: 'whatsappMessage',
			},

			// ── WhatsApp message ──────────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: show('whatsappMessage'),
				options: [
					{ name: 'Get Status', value: 'get', action: 'Get a message status', description: 'Where a message is: accepted, queued, sent, delivered, read or failed' },
					{ name: 'Send Template', value: 'sendTemplate', action: 'Send a template message', description: 'Send an approved template to a number' },
					{ name: 'Send Text', value: 'sendText', action: 'Send a text message', description: 'Send a text inside the 24 hours after the customer’s last message' },
				],
				default: 'sendTemplate',
			},
			{
				displayName: 'To',
				name: 'to',
				type: 'string',
				required: true,
				default: '',
				placeholder: '966501234567',
				description: 'The recipient’s number with its country code',
				displayOptions: show('whatsappMessage', ['sendTemplate', 'sendText']),
			},
			{
				displayName: 'Template Name or ID',
				name: 'template',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getTemplates' },
				required: true,
				default: '',
				description: 'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
				displayOptions: show('whatsappMessage', 'sendTemplate'),
			},
			{
				displayName: 'Variables',
				name: 'variables',
				type: 'string',
				typeOptions: { multipleValues: true, multipleValueButtonText: 'Add Variable' },
				default: [],
				description: 'The values of the template body’s variables, in order',
				displayOptions: show('whatsappMessage', 'sendTemplate'),
			},
			{
				displayName: 'Text',
				name: 'text',
				type: 'string',
				typeOptions: { rows: 4 },
				required: true,
				default: '',
				description: 'Up to 4,096 characters',
				displayOptions: show('whatsappMessage', 'sendText'),
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: show('whatsappMessage', ['sendTemplate', 'sendText']),
				options: [
					{
						displayName: 'Buttons',
						name: 'buttons',
						type: 'string',
						typeOptions: { multipleValues: true, multipleValueButtonText: 'Add Button Value' },
						default: [],
						description: 'Values of the template’s variable buttons, in order (templates only)',
					},
					{
						displayName: 'From Number',
						name: 'from',
						type: 'string',
						default: '',
						description: 'The number to send from when the account has more than one',
					},
					{
						displayName: 'Header',
						name: 'header',
						type: 'string',
						default: '',
						description: 'The template header’s value: the image, video or document link, or the header variable’s text (templates only)',
					},
					{
						displayName: 'Language',
						name: 'language',
						type: 'string',
						default: '',
						placeholder: 'ar',
						description: 'The template language, when it has more than one (templates only)',
					},
					{
						displayName: 'Reference',
						name: 'reference',
						type: 'string',
						default: '',
						description: 'Your own ID for this message, up to 100 characters. The same reference never sends twice.',
					},
				],
			},
			{
				displayName: 'Message ID',
				name: 'messageId',
				type: 'string',
				required: true,
				default: '',
				description: 'The ID returned when the message was sent',
				displayOptions: show('whatsappMessage', 'get'),
			},

			// ── WhatsApp template ─────────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: show('whatsappTemplate'),
				options: [{ name: 'Get Many', value: 'getAll', action: 'Get many templates', description: 'The account’s templates with their status and body' }],
				default: 'getAll',
			},
			{
				displayName: 'From Number',
				name: 'from',
				type: 'string',
				default: '',
				description: 'The number whose templates to list, when the account has more than one',
				displayOptions: show('whatsappTemplate', 'getAll'),
			},

			// ── Verification code ─────────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: show('verificationCode'),
				options: [
					{ name: 'Get Status', value: 'getStatus', action: 'Get a verification status', description: 'Pending, verified, expired, consumed or failed' },
					{ name: 'Resend', value: 'resend', action: 'Resend a verification code' },
					{ name: 'Send', value: 'send', action: 'Send a verification code', description: 'Send a one-time code over WhatsApp' },
					{ name: 'Verify', value: 'verify', action: 'Verify a code', description: 'Check the code the person typed' },
				],
				default: 'send',
			},
			{
				displayName: 'Phone',
				name: 'phone',
				type: 'string',
				required: true,
				default: '',
				placeholder: '966501234567',
				description: 'International format, e.g. 966501234567',
				displayOptions: show('verificationCode', 'send'),
			},
			{
				displayName: 'Additional Fields',
				name: 'otpFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: show('verificationCode', 'send'),
				options: [
					{ displayName: 'Code Length', name: 'length', type: 'number', typeOptions: { minValue: 4, maxValue: 8 }, default: 6, description: 'Never shorter than the app’s own setting' },
					{ displayName: 'Expiry (Seconds)', name: 'expiry_seconds', type: 'number', typeOptions: { minValue: 60, maxValue: 900 }, default: 300 },
					{ displayName: 'Language', name: 'lang', type: 'string', default: '', placeholder: 'ar' },
					{ displayName: 'Metadata (JSON)', name: 'metadata', type: 'json', default: '{}', description: 'Your own key/values, stored with the request' },
				],
			},
			{
				displayName: 'Request ID',
				name: 'requestId',
				type: 'string',
				required: true,
				default: '',
				description: 'The request_id returned by Send',
				displayOptions: show('verificationCode', ['verify', 'resend', 'getStatus']),
			},
			{
				displayName: 'Code',
				name: 'code',
				type: 'string',
				required: true,
				default: '',
				description: 'The code the person typed',
				displayOptions: show('verificationCode', 'verify'),
			},
			{
				displayName:
					'A wrong, expired or used-up code does not stop the workflow: the output has <code>verified: false</code> and the reason, so an IF node can branch on it.',
				name: 'verifyNotice',
				type: 'notice',
				default: '',
				displayOptions: show('verificationCode', 'verify'),
			},

			// ── Order ─────────────────────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: show('order'),
				options: [
					{ name: 'Add Tracking', value: 'addTracking', action: 'Add tracking to an order' },
					{ name: 'Get', value: 'get', action: 'Get an order' },
					{ name: 'Get Many', value: 'getAll', action: 'Get many orders', description: 'Newest first' },
					{ name: 'Update Status', value: 'updateStatus', action: 'Update an order status' },
				],
				default: 'getAll',
			},
			{
				displayName: 'Order Number',
				name: 'orderNumber',
				type: 'string',
				required: true,
				default: '',
				displayOptions: show('order', ['get', 'updateStatus', 'addTracking']),
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				options: statusOptions,
				required: true,
				default: 'confirmed',
				description: 'The new status. Moves the store does not allow are refused.',
				displayOptions: show('order', 'updateStatus'),
			},
			{
				displayName: 'Note',
				name: 'note',
				type: 'string',
				default: '',
				description: 'Up to 200 characters, written in the order’s log',
				displayOptions: show('order', 'updateStatus'),
			},
			{
				displayName: 'Carrier',
				name: 'carrier',
				type: 'string',
				default: '',
				displayOptions: show('order', 'addTracking'),
			},
			{
				displayName: 'Tracking Number',
				name: 'trackingNumber',
				type: 'string',
				default: '',
				displayOptions: show('order', 'addTracking'),
			},
			{
				displayName: 'Tracking URL',
				name: 'trackingUrl',
				type: 'string',
				default: '',
				placeholder: 'https://…',
				displayOptions: show('order', 'addTracking'),
			},
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				description: 'Whether to return all results or only up to a given limit',
				displayOptions: { show: { resource: ['order', 'product'], operation: ['getAll'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: { show: { resource: ['order', 'product'], operation: ['getAll'], returnAll: [false] } },
			},
			{
				displayName: 'Filters',
				name: 'filters',
				type: 'collection',
				placeholder: 'Add Filter',
				default: {},
				displayOptions: show('order', 'getAll'),
				options: [
					{ displayName: 'Status', name: 'status', type: 'options', options: statusOptions, default: 'new' },
					{ displayName: 'Created Since', name: 'since', type: 'dateTime', default: '' },
				],
			},

			// ── Product ───────────────────────────────────────────────────────────
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: show('product'),
				options: [
					{ name: 'Get Many', value: 'getAll', action: 'Get many products', description: 'With variants and stock' },
					{ name: 'Update Price', value: 'updatePrice', action: 'Update a product price' },
					{ name: 'Update Stock', value: 'updateStock', action: 'Update a product stock' },
				],
				default: 'getAll',
			},
			{
				displayName: 'Product ID',
				name: 'productId',
				type: 'number',
				required: true,
				default: 0,
				displayOptions: show('product', ['updateStock', 'updatePrice']),
			},
			{
				displayName: 'Stock Change',
				name: 'stockMode',
				type: 'options',
				options: [
					{ name: 'Set To', value: 'stock', description: 'The new quantity as it is' },
					{ name: 'Add or Remove', value: 'delta', description: 'A positive number adds, a negative one takes away' },
				],
				default: 'stock',
				displayOptions: show('product', 'updateStock'),
			},
			{
				displayName: 'Quantity',
				name: 'quantity',
				type: 'number',
				required: true,
				default: 0,
				displayOptions: show('product', 'updateStock'),
			},
			{
				displayName: 'Price',
				name: 'price',
				type: 'number',
				typeOptions: { minValue: 0, numberPrecision: 2 },
				required: true,
				default: 0,
				displayOptions: show('product', 'updatePrice'),
			},
			{
				displayName: 'Additional Fields',
				name: 'productFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: show('product', ['updateStock', 'updatePrice']),
				options: [
					{
						displayName: 'Compare-at Price',
						name: 'compare_at_price',
						type: 'number',
						typeOptions: { minValue: 0, numberPrecision: 2 },
						default: 0,
						description: 'Kept if greater than the price, otherwise cleared (product price only)',
					},
					{
						displayName: 'Variant ID',
						name: 'variant_id',
						type: 'number',
						default: 0,
						description: 'Required for the stock of a product with sizes; for a price, only that variant changes',
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			async getTemplates(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const res = await call(this, 'whatsappTemplate', 'GET', '/api/v1/templates');
				const templates = (res.templates as IDataObject[] | undefined) ?? [];
				return templates
					.filter((t) => String(t.status).toUpperCase() === 'APPROVED')
					.map((t) => ({
						name: `${String(t.name)} (${String(t.language)})`,
						value: String(t.name),
						description: String(t.body ?? '').slice(0, 120),
					}));
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as Resource;
				const operation = this.getNodeParameter('operation', i) as string;
				const result = await run(this, resource, operation, i);
				for (const json of ([] as IDataObject[]).concat(result)) {
					out.push({ json, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					const context = (error as { context?: IDataObject }).context ?? {};
					out.push({ json: { error: (error as Error).message, ...context }, pairedItem: { item: i } });
					continue;
				}
				// the request helpers already wrapped ArabyBot's refusals: re-wrapping hands back the same error
				if (error instanceof NodeApiError) throw new NodeApiError(this.getNode(), error as unknown as JsonObject);
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [out];
	}
}

interface Answer {
	status: number;
	body: IDataObject | null;
}

interface RequestParts {
	body?: IDataObject;
	qs?: IDataObject;
}

function clean(obj: IDataObject): IDataObject {
	const res: IDataObject = {};
	for (const [k, v] of Object.entries(obj)) {
		if (v === undefined || v === null || v === '') continue;
		if (Array.isArray(v) && v.length === 0) continue;
		res[k] = v;
	}
	return res;
}

/** One request; an HTTP refusal comes back as {status, body}, never as a thrown error. */
async function request(
	ctx: Context,
	resource: Resource,
	method: IHttpRequestMethods,
	url: string,
	{ body, qs }: RequestParts = {},
): Promise<Answer> {
	const res = (await ctx.helpers.httpRequestWithAuthentication.call(ctx, CREDENTIAL_OF[resource], {
		method,
		baseURL: BASE_URL,
		url,
		qs: qs ? clean(qs) : undefined,
		body: body !== undefined ? clean(body) : undefined,
		json: true,
		headers: { Accept: 'application/json' },
		ignoreHttpStatusErrors: true,
		returnFullResponse: true,
	})) as { statusCode?: number; body?: unknown } | undefined;
	let data: unknown = res?.body;
	if (typeof data === 'string') {
		try {
			data = JSON.parse(data);
		} catch {
			data = null;
		}
	}
	return {
		status: Number(res?.statusCode) || 0,
		body: data && typeof data === 'object' ? (data as IDataObject) : null,
	};
}

function refused(r: Answer): boolean {
	return (
		!(r.status >= 200 && r.status < 300) ||
		r.body === null ||
		r.body.success === false ||
		r.body.ok === false
	);
}

async function call(
	ctx: Context,
	resource: Resource,
	method: IHttpRequestMethods,
	url: string,
	parts: RequestParts = {},
	itemIndex = 0,
): Promise<IDataObject> {
	let r: Answer;
	try {
		r = await request(ctx, resource, method, url, parts);
	} catch (error) {
		throw new NodeApiError(ctx.getNode(), error as JsonObject, { itemIndex });
	}
	if (!refused(r)) return r.body as IDataObject;
	return fail(ctx, r, itemIndex);
}

function fail(ctx: Context, r: Answer, itemIndex: number): never {
	const b = r.body ?? {};
	const code = String(b.error_code ?? b.error ?? 'HTTP_' + r.status);
	const message = String(
		b.message_en ??
			b.message ??
			(r.body === null ? 'ArabyBot answered without JSON' : 'ArabyBot refused the request'),
	);
	throw new NodeApiError(
		ctx.getNode(),
		{ ...b, message, httpCode: String(r.status) } as JsonObject,
		{
			itemIndex,
			httpCode: String(r.status),
			message: code + ': ' + message,
			description: b.retry_after ? 'Try again after ' + String(b.retry_after) + ' seconds.' : undefined,
		},
	);
}

async function pages(
	ctx: IExecuteFunctions,
	resource: Resource,
	url: string,
	key: string,
	qs: IDataObject,
	returnAll: boolean,
	limit: number,
	itemIndex: number,
): Promise<IDataObject[]> {
	const all: IDataObject[] = [];
	for (let page = 1; page <= 1000; page++) {
		const res = await call(ctx, resource, 'GET', url, { qs: { ...qs, page } }, itemIndex);
		all.push(...((res[key] as IDataObject[] | undefined) ?? []));
		if (!returnAll && all.length >= limit) return all.slice(0, limit);
		if (!res.has_more) break;
	}
	return all;
}

const VERIFY_SOFT = ['invalid_code', 'expired', 'already_resolved', 'too_many_attempts', 'not_found'];

async function run(
	ctx: IExecuteFunctions,
	resource: Resource,
	operation: string,
	i: number,
): Promise<IDataObject | IDataObject[]> {
	const p = (name: string, fallback?: unknown) => ctx.getNodeParameter(name, i, fallback);
	const text = (name: string) => String(p(name)).trim();

	if (resource === 'whatsappMessage') {
		if (operation === 'sendTemplate') {
			const extra = p('additionalFields', {}) as IDataObject;
			return call(
				ctx,
				resource,
				'POST',
				'/api/v1/messages/template',
				{
					body: {
						to: p('to') as string,
						template: p('template') as string,
						variables: p('variables', []) as string[],
						language: extra.language,
						header: extra.header,
						buttons: extra.buttons,
						from: extra.from,
						reference: extra.reference,
					},
				},
				i,
			);
		}
		if (operation === 'sendText') {
			const extra = p('additionalFields', {}) as IDataObject;
			return call(
				ctx,
				resource,
				'POST',
				'/api/v1/messages/text',
				{ body: { to: p('to') as string, text: p('text') as string, from: extra.from, reference: extra.reference } },
				i,
			);
		}
		if (operation === 'get') {
			return call(ctx, resource, 'GET', '/api/v1/messages/' + encodeURIComponent(text('messageId')), {}, i);
		}
	}

	if (resource === 'whatsappTemplate' && operation === 'getAll') {
		const res = await call(ctx, resource, 'GET', '/api/v1/templates', { qs: { from: p('from', '') as string } }, i);
		return (res.templates as IDataObject[] | undefined) ?? [];
	}

	if (resource === 'verificationCode') {
		if (operation === 'send') {
			const extra = p('otpFields', {}) as IDataObject;
			let metadata: IDataObject | undefined;
			if (extra.metadata !== undefined && extra.metadata !== '' && extra.metadata !== '{}') {
				try {
					metadata =
						typeof extra.metadata === 'string'
							? (JSON.parse(extra.metadata) as IDataObject)
							: (extra.metadata as IDataObject);
				} catch {
					throw new NodeOperationError(ctx.getNode(), 'Metadata is not valid JSON', { itemIndex: i });
				}
			}
			return call(
				ctx,
				resource,
				'POST',
				'/wa_otp_api/send',
				{
					body: {
						phone: p('phone') as string,
						lang: extra.lang,
						length: extra.length,
						expiry_seconds: extra.expiry_seconds,
						metadata,
					},
				},
				i,
			);
		}
		if (operation === 'verify') {
			const requestId = text('requestId');
			const parts = { body: { request_id: requestId, code: text('code') } };
			let r: Answer;
			try {
				r = await request(ctx, resource, 'POST', '/wa_otp_api/verify', parts);
			} catch (error) {
				throw new NodeApiError(ctx.getNode(), error as JsonObject, { itemIndex: i });
			}
			if (!refused(r)) return { verified: true, ...r.body };
			const code = r.body?.error_code;
			if (typeof code === 'string' && VERIFY_SOFT.includes(code)) {
				return clean({
					verified: false,
					request_id: requestId,
					reason: code,
					message: r.body?.message,
					attempts_remaining: r.body?.attempts_remaining,
				});
			}
			// anything else (the key, the app, the plan) stops the workflow; the code is never sent twice
			return fail(ctx, r, i);
		}
		if (operation === 'resend') {
			return call(ctx, resource, 'POST', '/wa_otp_api/resend', { body: { request_id: text('requestId') } }, i);
		}
		if (operation === 'getStatus') {
			return call(ctx, resource, 'GET', '/wa_otp_api/status/' + encodeURIComponent(text('requestId')), {}, i);
		}
	}

	if (resource === 'order') {
		const number = () => encodeURIComponent(text('orderNumber'));
		if (operation === 'getAll') {
			const filters = p('filters', {}) as IDataObject;
			return pages(
				ctx,
				resource,
				'/store_api/v1/orders',
				'orders',
				{ status: filters.status, since: filters.since },
				p('returnAll') as boolean,
				p('limit', 50) as number,
				i,
			);
		}
		if (operation === 'get') {
			return (await call(ctx, resource, 'GET', '/store_api/v1/orders/' + number(), {}, i)).order as IDataObject;
		}
		if (operation === 'updateStatus') {
			const res = await call(
				ctx,
				resource,
				'POST',
				'/store_api/v1/orders/' + number() + '/status',
				{ body: { status: p('status') as string, note: p('note', '') as string } },
				i,
			);
			return res.order as IDataObject;
		}
		if (operation === 'addTracking') {
			const res = await call(
				ctx,
				resource,
				'POST',
				'/store_api/v1/orders/' + number() + '/tracking',
				{
					body: {
						carrier: p('carrier', '') as string,
						number: p('trackingNumber', '') as string,
						url: p('trackingUrl', '') as string,
					},
				},
				i,
			);
			return res.order as IDataObject;
		}
	}

	if (resource === 'product') {
		if (operation === 'getAll') {
			return pages(
				ctx,
				resource,
				'/store_api/v1/products',
				'products',
				{},
				p('returnAll') as boolean,
				p('limit', 50) as number,
				i,
			);
		}
		const id = Number(p('productId'));
		if (!Number.isInteger(id) || id <= 0) {
			throw new NodeOperationError(ctx.getNode(), 'Product ID must be a positive whole number', { itemIndex: i });
		}
		const extra = p('productFields', {}) as IDataObject;
		const variant = extra.variant_id ? Number(extra.variant_id) : undefined;
		if (operation === 'updateStock') {
			return call(
				ctx,
				resource,
				'POST',
				`/store_api/v1/products/${id}/stock`,
				{ body: { [p('stockMode') as string]: Number(p('quantity')), variant_id: variant } },
				i,
			);
		}
		if (operation === 'updatePrice') {
			return call(
				ctx,
				resource,
				'POST',
				`/store_api/v1/products/${id}/price`,
				{
					body: {
						price: Number(p('price')),
						compare_at_price: extra.compare_at_price ? Number(extra.compare_at_price) : undefined,
						variant_id: variant,
					},
				},
				i,
			);
		}
	}

	throw new NodeOperationError(ctx.getNode(), `The operation "${operation}" is not known for "${resource}"`, {
		itemIndex: i,
	});
}
