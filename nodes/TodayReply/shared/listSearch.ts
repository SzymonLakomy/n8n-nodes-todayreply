import type { IDataObject, ILoadOptionsFunctions, INodeListSearchResult } from 'n8n-workflow';

export const DEFAULT_BASE_URL = 'https://todayreply.pl';

/** The credential's Base URL without a trailing slash, so paths like /api/threads join cleanly. */
export function apiBaseUrl(value: unknown): string {
	const url = typeof value === 'string' && value.trim() ? value.trim() : DEFAULT_BASE_URL;
	return url.replace(/\/+$/, '');
}

function text(value: unknown): string {
	return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

/** "#123 jan_kowalski: Where is my parcel?" for the conversation picker. */
export function conversationLabel(thread: IDataObject): string {
	const who = text(thread.customer) || 'Unknown customer';
	const what = text(thread.subject) || text(thread.snippet);
	const label = `#${String(thread.id)} ${who}${what ? `: ${what}` : ''}`;
	return label.length > 100 ? `${label.slice(0, 99)}…` : label;
}

/**
 * "From list" of the Conversation picker: the newest conversations of the shop, or those matching what the user types
 * (the API's search filter). The list endpoint does not mark anything as read.
 */
export async function searchConversations(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const credentials = await this.getCredentials('todayReplyApi');
	const baseUrl = apiBaseUrl(credentials.baseUrl);
	const qs: IDataObject = {};
	const search = (filter ?? '').trim().slice(0, 200);
	if (search) qs.search = search;
	const response = (await this.helpers.httpRequestWithAuthentication.call(this, 'todayReplyApi', {
		method: 'GET',
		url: `${baseUrl}/api/threads`,
		qs,
		json: true,
	})) as IDataObject;
	const threads = Array.isArray(response?.threads) ? (response.threads as IDataObject[]) : [];
	return {
		results: threads.map((thread) => ({
			name: conversationLabel(thread),
			value: String(thread.id),
			url: `${baseUrl}/inbox/${String(thread.id)}`,
		})),
	};
}
