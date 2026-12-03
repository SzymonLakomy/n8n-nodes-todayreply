import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';

import { conversationDescription } from './resources/conversation';
import { searchConversations } from './shared/listSearch';

/**
 * Reads the TodayReply inbox through the public API (version 1, read-only: https://todayreply.pl/openapi.json).
 * Response shapes come from that contract and from the TodayReply backend it describes, not from calls to the live
 * service.
 */
export class TodayReply implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'TodayReply',
		name: 'todayReply',
		icon: {
			light: 'file:../../icons/todayreply.svg',
			dark: 'file:../../icons/todayreply.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Read conversations from the TodayReply helpdesk inbox',
		defaults: {
			name: 'TodayReply',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'todayReplyApi', required: true }],
		requestDefaults: {
			baseURL: '={{ ($credentials.baseUrl || "https://todayreply.pl").replace(/\\/+$/, "") }}',
			headers: {
				Accept: 'application/json',
			},
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Conversation',
						value: 'conversation',
					},
				],
				default: 'conversation',
			},
			...conversationDescription,
		],
	};

	methods = {
		listSearch: {
			searchConversations,
		},
	};
}
