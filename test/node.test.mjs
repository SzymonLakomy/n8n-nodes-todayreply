// TodayReply node and credential: requests and fields checked against TodayReply's public API contract. Inside the
// TodayReply repository the contract is frontend/lib/openapi.json; a copy of the package elsewhere skips those checks.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { TodayReply } = require('../dist/nodes/TodayReply/TodayReply.node.js');
const { TodayReplyApi } = require('../dist/credentials/TodayReplyApi.credentials.js');
const simplify = require('../dist/nodes/TodayReply/shared/simplify.js');
const {
	searchConversations,
	apiBaseUrl,
} = require('../dist/nodes/TodayReply/shared/listSearch.js');

const contractFile = new URL('../../../frontend/lib/openapi.json', import.meta.url);
const contract = existsSync(contractFile) ? JSON.parse(readFileSync(contractFile, 'utf8')) : null;
const inRepo = { skip: contract ? false : 'not inside the TodayReply repository' };

const node = new TodayReply();
const properties = node.description.properties;
const filters = properties.find((p) => p.name === 'filters');
const sort = properties.find((p) => p.name === 'sort');

/** Evaluates the JavaScript inside an n8n "={{ ... }}" expression with the given variables. */
function expression(text, variables) {
	const body = text.replace(/^=\{\{([\s\S]*)\}\}$/, '$1');
	assert.notEqual(body, text, `${text} is an expression`);
	return new Function(...Object.keys(variables), `return (${body});`)(...Object.values(variables));
}

/** Query value a Get Many filter sends for the given parameter value. */
function query(option, value) {
	const send = option.routing.send;
	return { [send.property]: send.value ? expression(send.value, { $value: value }) : value };
}

test('Get Many sends only the query parameters and values of the public contract', inRepo, () => {
	const documented = contract.paths['/api/threads'].get.parameters;
	const byName = Object.fromEntries(documented.map((p) => [p.name, p.schema]));
	const sent = [...filters.options.map((o) => o.routing.send.property), sort.routing.send.property];
	assert.deepEqual(sent.sort(), Object.keys(byName).sort());
	for (const option of [...filters.options, sort]) {
		const schema = byName[option.routing.send.property];
		const values = {
			options: option.options?.map((o) => o.value),
			boolean: [true],
			number: [7],
			string: ['paczka'],
		}[option.type];
		for (const value of values) {
			const [[name, wire]] = Object.entries(query(option, value));
			if (wire === '') continue; // an empty value is "no filter" in the API (sort: the newest first)
			if (schema.enum) assert.ok(schema.enum.includes(wire), `${name}=${wire} is documented`);
			else assert.equal(typeof wire, schema.type === 'integer' ? 'number' : schema.type, name);
		}
	}
	assert.deepEqual(query(sort, 'newest'), { sort: '' });
	assert.deepEqual(
		query(
			filters.options.find((o) => o.name === 'unassigned'),
			false,
		),
		{ assignee: '' },
	);
	assert.deepEqual(
		query(
			filters.options.find((o) => o.name === 'needsHuman'),
			true,
		),
		{ needs_human: '1' },
	);
});

test('Channel ID added from Add Filter and left at its default filters nothing', () => {
	// channel_id=0 would match no channel and return an empty list without an error. An empty value is "no filter":
	// backend/tests/test_n8n_package.py pins that the API reads it this way.
	const channel = filters.options.find((o) => o.name === 'channelId');
	assert.deepEqual(query(channel, channel.default), { channel_id: '' });
	assert.deepEqual(query(channel, 7), { channel_id: 7 });
});

test('Simplify keeps exactly the fields the contract keeps stable', inRepo, () => {
	const schemas = contract.components.schemas;
	for (const [fields, schema] of [
		[simplify.SUMMARY_FIELDS, 'ThreadSummary'],
		[simplify.THREAD_FIELDS, 'Thread'],
		[simplify.ORDER_FIELDS, 'Order'],
		[simplify.PARCEL_FIELDS, 'Parcel'],
		[simplify.CHANNEL_FIELDS, 'Channel'],
		[simplify.MESSAGE_FIELDS, 'Message'],
	]) {
		assert.deepEqual([...fields].sort(), [...schemas[schema].required].sort(), schema);
	}
	const get = node.description.properties.find((p) => p.name === 'operation').options;
	assert.match(get.find((o) => o.value === 'get').description, /marks it as read/i);
	assert.match(contract.paths['/api/threads/{thread_id}'].get.description, /przeczytaną/);
});

test('Simplify drops fields outside the contract and the raw mode keeps everything', async () => {
	const run = (fn, on, items) => simplify[fn].call({ getNodeParameter: () => on }, items);
	const summary = { id: 1, customer: 'ewa', status: 'open', has_draft: 1, sla_due: 5 };
	assert.deepEqual(await run('simplifyConversations', true, [{ json: summary }]), [
		{ json: { id: 1, customer: 'ewa', status: 'open' } },
	]);
	assert.deepEqual(await run('simplifyConversations', false, [{ json: summary }]), [
		{ json: summary },
	]);

	const detail = {
		thread: {
			id: 1,
			status: 'open',
			meta: { x: 1 },
			orders: [
				{
					source: 'allegro',
					id: 'a',
					number: '7',
					items: ['1 × Kubek'],
					extra: 1,
					packages: [{ number: 'P1', url: 'u', raw: {} }],
				},
			],
		},
		channel: { id: 3, type: 'allegro', name: 'Konto', ai_mode: 'auto' },
		messages: [
			{
				id: 9,
				direction: 'in',
				author: 'customer',
				body: 'Hej',
				created_at: 1,
				user_name: null,
				attachments: [],
			},
		],
		limit: 2000,
	};
	assert.deepEqual(await run('simplifyConversation', true, [{ json: detail }]), [
		{
			json: {
				thread: {
					id: 1,
					status: 'open',
					orders: [
						{
							source: 'allegro',
							id: 'a',
							number: '7',
							items: ['1 × Kubek'],
							packages: [{ number: 'P1', url: 'u' }],
						},
					],
				},
				channel: { id: 3, type: 'allegro', name: 'Konto' },
				messages: [
					{
						id: 9,
						direction: 'in',
						author: 'customer',
						body: 'Hej',
						created_at: 1,
						user_name: null,
					},
				],
			},
		},
	]);
});

test('Get calls the conversation by ID, from a pasted panel link too', () => {
	const conversation = properties.find((p) => p.name === 'conversationId');
	assert.equal(
		expression(conversation.routing.request.url.replace(/^=\/api\/threads\//, '='), {
			$value: 1234,
		}),
		'1234',
	);
	const url = conversation.modes.find((m) => m.name === 'url');
	const pick = (link) => new RegExp(url.extractValue.regex).exec(link)?.[1];
	assert.equal(pick('https://todayreply.pl/inbox/1234'), '1234');
	assert.equal(pick('https://todayreply.pl/#/inbox/55?x=1'), '55');
	assert.equal(pick('https://todayreply.pl/settings'), undefined);
	const id = conversation.modes.find((m) => m.name === 'id');
	assert.ok(new RegExp(id.validation[0].properties.regex).test('1234'));
	assert.ok(!new RegExp(id.validation[0].properties.regex).test('12/../34'));
});

test('the conversation picker lists conversations with links to the panel', async () => {
	const calls = [];
	const context = {
		getCredentials: async () => ({ apiKey: 'hd_example', baseUrl: 'https://todayreply.pl/' }),
		helpers: {
			httpRequestWithAuthentication: {
				call: async (self, credential, options) => {
					calls.push({ credential, options });
					return {
						threads: [
							{ id: 12, customer: 'ewa_k', subject: null, snippet: 'Gdzie   moja\npaczka?' },
							{ id: 13, customer: null, subject: 'x'.repeat(200), snippet: null },
						],
						counts: { open: 2 },
					};
				},
			},
		},
	};
	const result = await searchConversations.call(context, ' paczka ');
	assert.deepEqual(calls, [
		{
			credential: 'todayReplyApi',
			options: {
				method: 'GET',
				url: 'https://todayreply.pl/api/threads',
				qs: { search: 'paczka' },
				json: true,
			},
		},
	]);
	assert.deepEqual(result.results[0], {
		name: '#12 ewa_k: Gdzie moja paczka?',
		value: '12',
		url: 'https://todayreply.pl/inbox/12',
	});
	assert.equal(result.results[1].name.length, 100);
	assert.match(result.results[1].name, /^#13 Unknown customer: x+…$/);
});

test('the credential sends the key as a Bearer token and tests it with a read that returns nothing', () => {
	const credential = new TodayReplyApi();
	assert.equal(credential.name, 'todayReplyApi');
	assert.deepEqual(credential.authenticate.properties.headers, {
		Authorization: '=Bearer {{$credentials.apiKey}}',
	});
	const { request } = credential.test;
	assert.equal(request.url, '/api/threads');
	assert.deepEqual(request.qs, { channel_id: 0 }, 'pinned by backend/tests/test_n8n_package.py');
	for (const [baseUrl, expected] of [
		['https://todayreply.pl', 'https://todayreply.pl'],
		['https://demo.todayreply.pl//', 'https://demo.todayreply.pl'],
		['', 'https://todayreply.pl'],
		[undefined, 'https://todayreply.pl'],
	]) {
		assert.equal(expression(request.baseURL, { $credentials: { baseUrl } }), expected);
		assert.equal(
			expression(node.description.requestDefaults.baseURL, { $credentials: { baseUrl } }),
			expected,
		);
		assert.equal(apiBaseUrl(baseUrl), expected);
	}
	const secrets = credential.properties.filter((p) => p.typeOptions?.password).map((p) => p.name);
	assert.deepEqual(secrets.sort(), ['apiKey', 'webhookSecret']);
});

test('the node only reads: every operation is a GET', () => {
	const operations = properties.find((p) => p.name === 'operation').options;
	assert.deepEqual(operations.map((o) => o.value).sort(), ['get', 'getAll']);
	for (const operation of operations) assert.equal(operation.routing.request.method, 'GET');
});
