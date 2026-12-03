import type { IDataObject, IExecuteSingleFunctions, INodeExecutionData } from 'n8n-workflow';

// The fields of TodayReply public API version 1 (https://todayreply.pl/openapi.json). Responses may carry other fields
// that can change without notice, so the simplified output keeps only these.
export const SUMMARY_FIELDS = [
	'id',
	'kind',
	'subject',
	'customer',
	'status',
	'priority',
	'unread',
	'tags',
	'assignee_id',
	'topic',
	'needs_human',
	'last_message_at',
	'channel_name',
	'channel_type',
	'snippet',
	'last_dir',
	'last_at',
] as const;

export const THREAD_FIELDS = [
	'id',
	'channel_id',
	'kind',
	'subject',
	'customer',
	'order_ref',
	'status',
	'priority',
	'tags',
	'assignee_id',
	'topic',
	'needs_human',
	'created_at',
	'last_message_at',
	'orders',
] as const;

export const ORDER_FIELDS = [
	'source',
	'id',
	'number',
	'status',
	'total',
	'delivery',
	'items',
	'packages',
] as const;

export const PARCEL_FIELDS = ['courier', 'number', 'status', 'url'] as const;

export const CHANNEL_FIELDS = ['id', 'type', 'name'] as const;

export const MESSAGE_FIELDS = [
	'id',
	'direction',
	'author',
	'body',
	'created_at',
	'user_name',
] as const;

function pick(source: unknown, fields: readonly string[]): IDataObject {
	const value = source !== null && typeof source === 'object' ? (source as IDataObject) : {};
	const result: IDataObject = {};
	for (const field of fields) {
		if (field in value) result[field] = value[field];
	}
	return result;
}

function list(source: unknown): unknown[] {
	return Array.isArray(source) ? source : [];
}

export function simplifyOrder(order: unknown): IDataObject {
	const result = pick(order, ORDER_FIELDS);
	if (Array.isArray(result.packages)) {
		result.packages = result.packages.map((parcel) => pick(parcel, PARCEL_FIELDS));
	}
	return result;
}

/** GET /api/threads/{id}: {thread, channel, messages} with the documented fields only. */
export function simplifyDetail(detail: IDataObject): IDataObject {
	const thread = pick(detail.thread, THREAD_FIELDS);
	if (Array.isArray(thread.orders)) thread.orders = thread.orders.map(simplifyOrder);
	return {
		thread,
		channel: pick(detail.channel, CHANNEL_FIELDS),
		messages: list(detail.messages).map((message) => pick(message, MESSAGE_FIELDS)),
	};
}

/** GET /api/threads, after the threads were split into items: one conversation per item. */
export async function simplifyConversations(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	if (!this.getNodeParameter('simplify', true)) return items;
	return items.map((item) => ({ ...item, json: pick(item.json, SUMMARY_FIELDS) }));
}

export async function simplifyConversation(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	if (!this.getNodeParameter('simplify', true)) return items;
	return items.map((item) => ({ ...item, json: simplifyDetail(item.json) }));
}
