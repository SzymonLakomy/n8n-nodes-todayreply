import type { INodeProperties } from 'n8n-workflow';

const showOnlyForConversationGet = {
	operation: ['get'],
	resource: ['conversation'],
};

export const conversationGetDescription: INodeProperties[] = [
	{
		displayName:
			'Getting a conversation marks it as read in TodayReply, the same way opening it in the panel does',
		name: 'readNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: showOnlyForConversationGet },
	},
	{
		displayName: 'Conversation',
		name: 'conversationId',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		displayOptions: { show: showOnlyForConversationGet },
		description: 'The conversation to get',
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: {
					searchListMethod: 'searchConversations',
					searchable: true,
				},
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. 1234',
				validation: [
					{
						type: 'regex',
						properties: {
							regex: '^[0-9]+$',
							errorMessage:
								'A conversation ID is a number, e.g. data.thread.id from the TodayReply Trigger',
						},
					},
				],
			},
			{
				displayName: 'By URL',
				name: 'url',
				type: 'string',
				placeholder: 'https://todayreply.pl/inbox/1234',
				extractValue: {
					type: 'regex',
					regex: 'https?://[^/]+/(?:#/)?inbox/([0-9]+)',
				},
				validation: [
					{
						type: 'regex',
						properties: {
							regex: 'https?://[^/]+/(?:#/)?inbox/([0-9]+).*',
							errorMessage: 'Paste the address of a conversation opened in the TodayReply panel',
						},
					},
				],
			},
		],
		routing: {
			request: {
				url: '=/api/threads/{{ encodeURIComponent($value) }}',
			},
		},
	},
];
