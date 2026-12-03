import type { INodeProperties } from 'n8n-workflow';

import { conversationGetDescription } from './get';
import { conversationGetManyDescription } from './getAll';
import { simplifyConversation, simplifyConversations } from '../../shared/simplify';

const showOnlyForConversations = {
	resource: ['conversation'],
};

// Read-only on purpose: TodayReply's public contract covers reading only (no replies, notes or status changes).
export const conversationDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: showOnlyForConversations,
		},
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get a conversation',
				description:
					"Get a conversation with its messages, team notes and the customer's orders. Marks it as read.",
				routing: {
					request: {
						method: 'GET',
					},
					output: {
						postReceive: [simplifyConversation],
					},
				},
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many conversations',
				description: 'Get up to 200 conversations of the shop without marking them as read',
				routing: {
					request: {
						method: 'GET',
						url: '/api/threads',
					},
					output: {
						postReceive: [
							{
								type: 'rootProperty',
								properties: {
									property: 'threads',
								},
							},
							simplifyConversations,
						],
					},
				},
			},
		],
		default: 'getAll',
	},
	...conversationGetDescription,
	...conversationGetManyDescription,
	{
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		displayOptions: {
			show: showOnlyForConversations,
		},
		description: 'Whether to return a simplified version of the response instead of the raw data',
	},
];
