import {
	NodeConnectionTypes,
	NodeOperationError,
	type ICredentialDataDecryptedObject,
	type IHookFunctions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';

import { SIGNATURE_HEADER, signatureProblem } from './signature';

function webhookSecret(credentials: ICredentialDataDecryptedObject): string {
	return typeof credentials.webhookSecret === 'string' ? credentials.webhookSecret.trim() : '';
}

/**
 * Starts a workflow from TodayReply's outgoing webhooks: POST {event, created_at, data}, signed with the webhook's
 * secret (see signature.ts). TodayReply has no API to register webhooks with an API key, so an admin adds this
 * node's Production URL in the panel and pastes the secret into the credential. Payload shapes come from the
 * TodayReply backend, not from calls to the live service.
 */
export class TodayReplyTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'TodayReply Trigger',
		name: 'todayReplyTrigger',
		icon: {
			light: 'file:../../icons/todayreply.svg',
			dark: 'file:../../icons/todayreply.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description:
			'Starts the workflow when TodayReply sends a signed webhook: a new customer message, a reply or a closed conversation',
		defaults: {
			name: 'TodayReply Trigger',
		},
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'todayReplyApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'In TodayReply open Ustawienia → Integracje → Webhooki, add the Production URL of this node with the same events and paste the secret shown there into the Webhook Secret field of the credential. Then publish the workflow.',
				name: 'setupNotice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Trigger On',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['message.received'],
				options: [
					{
						name: 'Conversation Closed',
						value: 'thread.closed',
						description: 'Closed by a person, a rule, the API or the marketplace',
					},
					{
						name: 'Message Received',
						value: 'message.received',
						description: 'A customer wrote. Automated e-mails and blocked senders do not count.',
					},
					{
						name: 'Reply Sent',
						value: 'message.sent',
						description:
							'TodayReply sent a reply: a person, the AI, an autoreply or the API. Replies written outside TodayReply do not count.',
					},
				],
			},
		],
	};

	// TodayReply cannot register webhooks for n8n (an admin adds the URL in the panel), so n8n is told the webhook
	// exists and never tries to create or delete one. Activating without the secret fails here, not with 401s later.
	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const secret = webhookSecret(await this.getCredentials('todayReplyApi'));
				if (!secret) {
					throw new NodeOperationError(
						this.getNode(),
						'The TodayReply credential has no webhook secret',
						{
							description:
								'Add the webhook in TodayReply (Ustawienia → Integracje → Webhooki) and paste the secret it shows into the Webhook Secret field of the credential.',
						},
					);
				}
				if (secret.startsWith('hd_')) {
					throw new NodeOperationError(
						this.getNode(),
						'The Webhook Secret field holds an API key',
						{
							description:
								'API keys start with hd_ and go into the API Key field. The webhook secret is shown when you add the webhook in Ustawienia → Integracje → Webhooki.',
						},
					);
				}
				return true;
			},
			async create(this: IHookFunctions): Promise<boolean> {
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const req = this.getRequestObject();
		if (!req.rawBody) await req.readRawBody();
		const secret = webhookSecret(await this.getCredentials('todayReplyApi'));
		const header = this.getHeaderData()[SIGNATURE_HEADER];
		const problem = secret
			? signatureProblem(
					typeof header === 'string' ? header : undefined,
					req.rawBody,
					secret,
					Date.now() / 1000,
				)
			: 'the credential has no webhook secret';
		if (problem) {
			this.logger.warn(
				`TodayReply Trigger "${this.getNode().name}" rejected a delivery: ${problem}`,
			);
			this.getResponseObject().status(401).send('Unauthorized').end();
			return { noWebhookResponse: true };
		}

		const body = this.getBodyData();
		const events = this.getNodeParameter('events', []) as string[];
		if (typeof body.event !== 'string' || !events.includes(body.event)) {
			// "Wyślij test" in the panel sends {"event": "ping"}; it and events this node does not listen to get the
			// default 200 answer without starting the workflow.
			return {};
		}
		return { workflowData: [this.helpers.returnJsonArray(body)] };
	}
}
