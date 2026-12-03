import type { INodeProperties } from 'n8n-workflow';

const showOnlyForConversationGetMany = {
	operation: ['getAll'],
	resource: ['conversation'],
};

// Query parameters of GET /api/threads. The API treats an empty value as "no filter", which is what a boolean filter
// that was added but left off sends, and what Channel ID sends at its default 0 (channel_id=0 would match no channel).
export const conversationGetManyDescription: INodeProperties[] = [
	{
		displayName:
			'TodayReply returns at most 200 conversations, pinned ones first, and has no paging: narrow the list with filters',
		name: 'listNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: showOnlyForConversationGetMany },
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		displayOptions: { show: showOnlyForConversationGetMany },
		typeOptions: {
			minValue: 1,
			maxValue: 200,
		},
		default: 50,
		routing: {
			output: {
				maxResults: '={{$value}}',
			},
		},
		description: 'Max number of results to return',
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show: showOnlyForConversationGetMany },
		options: [
			{
				displayName: 'Channel ID',
				name: 'channelId',
				type: 'number',
				default: 0,
				description:
					'Only conversations from this channel, or from every channel when 0. Its ID is in the channel field of Get and in data.thread.channel_id of the TodayReply Trigger.',
				routing: {
					send: { type: 'query', property: 'channel_id', value: '={{ $value > 0 ? $value : "" }}' },
				},
			},
			{
				displayName: 'Kind',
				name: 'kind',
				type: 'options',
				default: 'message',
				options: [
					{ name: 'Allegro Claims', value: 'claim' },
					{ name: 'Allegro Discussions', value: 'dispute' },
					{ name: 'Allegro Discussions and Claims', value: 'cases' },
					{ name: 'Allegro Ratings', value: 'rating' },
					{ name: 'Amazon', value: 'amazon' },
					{ name: 'Erli', value: 'erli' },
					{
						name: 'Messages',
						value: 'message',
						description: 'Messages, e-mails and chats, including Erli and Amazon',
					},
					{
						name: 'Purchase Problems',
						value: 'issue',
						description: 'Allegro purchase problems and Kaufland buyer tickets',
					},
				],
				routing: { send: { type: 'query', property: 'kind' } },
			},
			{
				displayName: 'Needs Human Only',
				name: 'needsHuman',
				type: 'boolean',
				default: true,
				description: 'Whether to return only conversations the AI handed over to a person',
				routing: {
					send: { type: 'query', property: 'needs_human', value: '={{ $value ? "1" : "" }}' },
				},
			},
			{
				displayName: 'Priority',
				name: 'priority',
				type: 'options',
				default: 'high',
				options: [
					{ name: 'High', value: 'high' },
					{ name: 'Low', value: 'low' },
					{ name: 'Normal', value: 'normal' },
				],
				routing: { send: { type: 'query', property: 'priority' } },
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description:
					'Part of the customer name, subject, order number or message text, case-insensitive, up to 200 characters',
				routing: {
					send: { type: 'query', property: 'search', value: '={{ String($value).slice(0, 200) }}' },
				},
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'open',
				description: 'Spam is left out unless you ask for it here',
				options: [
					{ name: 'Closed', value: 'closed' },
					{ name: 'Open', value: 'open' },
					{ name: 'Pending', value: 'pending', description: 'Waiting for the customer' },
					{ name: 'Snoozed', value: 'snoozed' },
					{ name: 'Spam', value: 'spam' },
				],
				routing: { send: { type: 'query', property: 'status' } },
			},
			{
				displayName: 'Topic',
				name: 'topic',
				type: 'options',
				default: 'wysylka',
				description: 'The topic the AI recognized',
				options: [
					{ name: 'Complaint', value: 'reklamacja' },
					{ name: 'Invoice', value: 'faktura' },
					{ name: 'Order', value: 'zamowienie' },
					{ name: 'Other', value: 'inne' },
					{ name: 'Payment', value: 'platnosc' },
					{ name: 'Product', value: 'produkt' },
					{ name: 'Return', value: 'zwrot' },
					{ name: 'Shipping', value: 'wysylka' },
				],
				routing: { send: { type: 'query', property: 'topic' } },
			},
			{
				displayName: 'Unassigned Only',
				name: 'unassigned',
				type: 'boolean',
				default: true,
				description: 'Whether to return only conversations nobody on the team is assigned to',
				routing: {
					send: { type: 'query', property: 'assignee', value: '={{ $value ? "none" : "" }}' },
				},
			},
		],
	},
	{
		displayName: 'Sort',
		name: 'sort',
		type: 'options',
		default: 'newest',
		displayOptions: { show: showOnlyForConversationGetMany },
		options: [
			{ name: 'Newest Message First', value: 'newest' },
			{ name: 'Oldest Message First', value: 'oldest' },
			{
				name: 'Priority',
				value: 'priority',
				description: 'Conversations the AI handed to a person first, then by priority',
			},
			{
				name: 'Waiting Longest',
				value: 'sla',
				description: 'Conversations waiting longest for a reply first',
			},
		],
		routing: {
			send: { type: 'query', property: 'sort', value: '={{ $value === "newest" ? "" : $value }}' },
		},
	},
];
