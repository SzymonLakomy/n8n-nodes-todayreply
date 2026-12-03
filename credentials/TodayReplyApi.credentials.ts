import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

/**
 * A TodayReply shop: its API key (Authorization: Bearer hd_...) and, for the TodayReply Trigger, the signing secret
 * of the webhook an admin added in the panel. The key acts as an agent of the shop and sees every channel.
 */
export class TodayReplyApi implements ICredentialType {
	name = 'todayReplyApi';

	displayName = 'TodayReply API';

	icon: Icon = { light: 'file:../icons/todayreply.svg', dark: 'file:../icons/todayreply.dark.svg' };

	documentationUrl = 'https://todayreply.pl/dokumentacja-api';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'hd_...',
			description:
				'Starts with hd_. A TodayReply admin creates it in Ustawienia → Integracje → Klucze API, and the panel shows it only once. The key reads the conversations of every channel of the shop.',
		},
		{
			displayName: 'Webhook Secret',
			name: 'webhookSecret',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description:
				'Only for the TodayReply Trigger: the signing secret TodayReply shows once when you add the webhook in Ustawienia → Integracje → Webhooki. One webhook, one secret: a second trigger needs its own webhook and credential.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://todayreply.pl',
			description: 'Address of the TodayReply panel. Change it only if your shop uses another one.',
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

	// channel_id=0 matches no channel: a valid key gets 200 with an empty list, so the test reads no conversation.
	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{ ($credentials.baseUrl || "https://todayreply.pl").replace(/\\/+$/, "") }}',
			url: '/api/threads',
			qs: { channel_id: 0 },
		},
		rules: [
			{
				type: 'responseCode',
				properties: {
					value: 401,
					message: 'TodayReply rejected the API key: it is wrong or was deleted in the panel',
				},
			},
		],
	};
}
