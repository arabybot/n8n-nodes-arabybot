import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ArabyBotStoreApi implements ICredentialType {
	name = 'arabyBotStoreApi';

	displayName = 'ArabyBot Store API';

	icon: Icon = { light: 'file:../icons/arabybot.svg', dark: 'file:../icons/arabybot.dark.svg' };

	documentationUrl = 'https://arabybot.com/guides/store-api-orders';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			placeholder: 'abst_…',
			description:
				'A store key from Store settings → Connect other software → API keys. Changing orders, stock or prices needs a key with write access.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://app.arabybot.com',
			url: '/store_api/v1/store',
			method: 'GET',
		},
	};
}
