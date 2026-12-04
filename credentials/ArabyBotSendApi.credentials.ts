import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ArabyBotSendApi implements ICredentialType {
	name = 'arabyBotSendApi';

	displayName = 'ArabyBot WhatsApp Send API';

	icon: Icon = { light: 'file:../icons/arabybot.svg', dark: 'file:../icons/arabybot.dark.svg' };

	documentationUrl = 'https://arabybot.com/developers';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			placeholder: 'abk_…',
			description: 'The send key from «Developer tools» in your ArabyBot dashboard',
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
			url: '/api/v1/me',
			method: 'GET',
		},
	};
}
