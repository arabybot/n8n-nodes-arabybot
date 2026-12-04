import { createHmac } from 'crypto';
import type {
	ICredentialDataDecryptedObject,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';

/**
 * An OTP app's public key, and its secret when the app has «Sign requests» on: every request
 * then carries X-Signature = sha256=<HMAC-SHA256 of the exact body sent>.
 */
export class ArabyBotOtpApi implements ICredentialType {
	name = 'arabyBotOtpApi';

	displayName = 'ArabyBot WhatsApp OTP API';

	icon: Icon = { light: 'file:../icons/arabybot.svg', dark: 'file:../icons/arabybot.dark.svg' };

	documentationUrl = 'https://arabybot.com/guides/whatsapp-otp-api';

	properties: INodeProperties[] = [
		{
			displayName: 'Public Key',
			name: 'publicKey',
			type: 'string',
			default: '',
			required: true,
			placeholder: 'ab_otp_…',
			description: 'The public key of your OTP app (ArabyBot dashboard → OTP)',
		},
		{
			displayName: 'Secret',
			name: 'secret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			placeholder: 'sk_otp_…',
			description:
				'Needed only when the app has «Sign requests» switched on. Every request is then signed with it.',
		},
	];

	async authenticate(
		credentials: ICredentialDataDecryptedObject,
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const headers: Record<string, string> = {
			...((requestOptions.headers as Record<string, string> | undefined) ?? {}),
		};
		const options: IHttpRequestOptions = { ...requestOptions, headers };
		headers['X-Public-Key'] = String(credentials.publicKey ?? '');
		if (credentials.secret) {
			let raw = '';
			if (typeof options.body === 'string') {
				raw = options.body;
			} else if (
				options.body &&
				typeof options.body === 'object' &&
				Object.keys(options.body).length > 0
			) {
				raw = JSON.stringify(options.body);
				options.body = raw; // what is signed is exactly what is sent
				headers['Content-Type'] = 'application/json';
			}
			headers['X-Signature'] =
				'sha256=' + createHmac('sha256', String(credentials.secret)).update(raw).digest('hex');
		}
		return options;
	}

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://app.arabybot.com',
			url: '/wa_otp_api/ping',
			method: 'GET',
		},
	};
}
