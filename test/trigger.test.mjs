// TodayReply Trigger against a delivery signed the way the TodayReply backend signs it (fixtures/delivery.json, which
// backend/tests/test_n8n_package.py checks against the backend's signer). Run with `npm test` after `npm install`.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { TodayReplyTrigger } = require('../dist/nodes/TodayReplyTrigger/TodayReplyTrigger.node.js');
const { NodeOperationError } = require('n8n-workflow');
const fixture = JSON.parse(
	readFileSync(new URL('./fixtures/delivery.json', import.meta.url), 'utf8'),
);

const trigger = new TodayReplyTrigger();

function sign(body, timestamp, secret = fixture.secret) {
	const v1 = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
	return `t=${timestamp},v1=${v1}`;
}

/** The parts of IWebhookFunctions the trigger uses, recording what it answers and logs. */
function delivery({
	body = fixture.body,
	rawBody = Buffer.from(body, 'utf8'),
	signature = fixture.signature,
	secret = fixture.secret,
	events = ['message.received'],
} = {}) {
	const answer = { status: undefined, text: undefined, ended: false };
	const warnings = [];
	const response = {
		status(code) {
			answer.status = code;
			return response;
		},
		send(text) {
			answer.text = text;
			return response;
		},
		end() {
			answer.ended = true;
			return response;
		},
	};
	const context = {
		getRequestObject: () => ({ rawBody, readRawBody: async () => {} }),
		getHeaderData: () =>
			signature === null
				? { 'content-type': 'application/json' }
				: { 'content-type': 'application/json', 'x-helpdesk-signature': signature },
		getBodyData: () => JSON.parse(body),
		getCredentials: async (name) => {
			assert.equal(name, 'todayReplyApi');
			return { apiKey: 'hd_example', webhookSecret: secret, baseUrl: 'https://todayreply.pl' };
		},
		getNodeParameter: (name, fallback) => (name === 'events' ? events : fallback),
		getResponseObject: () => response,
		getNode: () => ({ name: 'TodayReply Trigger' }),
		logger: { warn: (message) => warnings.push(message), info() {}, debug() {}, error() {} },
		helpers: {
			returnJsonArray: (data) => (Array.isArray(data) ? data : [data]).map((json) => ({ json })),
		},
	};
	return { run: () => trigger.webhook.call(context), answer, warnings };
}

function at(t, seconds) {
	t.mock.method(Date, 'now', () => seconds * 1000);
}

function assertRejected(result, answer) {
	assert.deepEqual(result, { noWebhookResponse: true });
	assert.equal(answer.status, 401);
	assert.equal(answer.text, 'Unauthorized');
}

test('starts the workflow with a delivery signed like the backend signs it', async (t) => {
	at(t, fixture.timestamp);
	const { run, answer, warnings } = delivery();
	const result = await run();
	assert.deepEqual(result.workflowData, [[{ json: fixture.samples['message.received'] }]]);
	assert.equal(answer.status, undefined, 'n8n answers 200 itself');
	assert.deepEqual(warnings, []);
});

test('rejects a body changed after signing, even by one letter', async (t) => {
	at(t, fixture.timestamp);
	const changed = fixture.body.replace('paczkę', 'paczki');
	assert.notEqual(changed, fixture.body);
	const { run, answer, warnings } = delivery({ body: changed });
	assertRejected(await run(), answer);
	assert.match(warnings[0], /does not match the webhook secret/);
});

test('rejects a delivery signed with another secret', async (t) => {
	at(t, fixture.timestamp);
	const { run, answer } = delivery({ secret: 'another-secret' });
	assertRejected(await run(), answer);
});

test('accepts up to 5 minutes between the signature and this clock, either way, and no more', async (t) => {
	for (const [offset, accepted] of [
		[300, true],
		[-300, true],
		[301, false],
		[-301, false],
		[86400, false],
	]) {
		t.mock.restoreAll();
		at(t, fixture.timestamp + offset);
		const { run, answer, warnings } = delivery();
		const result = await run();
		if (accepted) {
			assert.ok(result.workflowData, `offset ${offset} s`);
		} else {
			assertRejected(result, answer);
			assert.match(warnings[0], /5 minutes/, `offset ${offset} s`);
		}
	}
});

test('rejects a missing or malformed signature header', async (t) => {
	at(t, fixture.timestamp);
	const v1 = fixture.signature.split('v1=')[1];
	for (const signature of [
		null,
		'',
		`v1=${v1}`,
		`t=${fixture.timestamp}`,
		`t=abc,v1=${v1}`,
		`t=${fixture.timestamp}000,v1=${v1}`,
		`sha256=${v1}`,
		`t=${fixture.timestamp},v1=${v1.toUpperCase()}`,
		`t=${fixture.timestamp},v1=${v1.slice(0, -2)}`,
	]) {
		const { run, answer } = delivery({ signature });
		assertRejected(await run(), answer);
	}
});

test('accepts the delivery when one of several v1 signatures matches', async (t) => {
	at(t, fixture.timestamp);
	const [timestamp, good] = fixture.signature.split(',');
	const { run } = delivery({ signature: `${timestamp},v1=${'0'.repeat(64)},${good}` });
	assert.ok((await run()).workflowData);
});

test('answers a signed ping and events it does not listen to without starting the workflow', async (t) => {
	at(t, fixture.timestamp);
	const ping = JSON.stringify(fixture.samples.ping);
	const sent = JSON.stringify(fixture.samples['message.sent']);
	for (const [body, events] of [
		[ping, ['message.received', 'message.sent', 'thread.closed']],
		[sent, ['message.received']],
	]) {
		const { run, answer } = delivery({ body, signature: sign(body, fixture.timestamp), events });
		assert.deepEqual(await run(), {}, 'n8n then answers 200 {"message":"Webhook call received"}');
		assert.equal(answer.status, undefined);
	}
	const { run } = delivery({
		body: sent,
		signature: sign(sent, fixture.timestamp),
		events: ['message.sent'],
	});
	assert.deepEqual((await run()).workflowData, [[{ json: fixture.samples['message.sent'] }]]);
});

test('rejects every delivery while the credential has no webhook secret', async (t) => {
	at(t, fixture.timestamp);
	for (const secret of ['', '   ', null]) {
		const { run, answer, warnings } = delivery({ secret });
		assertRejected(await run(), answer);
		assert.match(warnings[0], /no webhook secret/);
	}
});

test('activation needs a webhook secret, and nothing is registered or deleted in TodayReply', async () => {
	const hook = (secret) => ({
		getCredentials: async () => ({ apiKey: 'hd_example', webhookSecret: secret }),
		getNode: () => ({ name: 'TodayReply Trigger', type: 'n8n-nodes-todayreply.todayReplyTrigger' }),
	});
	const methods = trigger.webhookMethods.default;
	await assert.rejects(methods.checkExists.call(hook('')), NodeOperationError);
	await assert.rejects(methods.checkExists.call(hook('hd_abcdefghijklmnopqrstuvwxyz')), /API key/);
	assert.equal(await methods.checkExists.call(hook(fixture.secret)), true);
	assert.equal(await methods.create.call(hook(fixture.secret)), true);
	assert.equal(await methods.delete.call(hook(fixture.secret)), true);
});

test('the node listens to exactly the events the backend sends', () => {
	const { description } = trigger;
	const events = description.properties.find((p) => p.name === 'events');
	assert.equal(events.displayName, 'Trigger On');
	assert.deepEqual(events.options.map((o) => o.value).sort(), [...fixture.events].sort());
	assert.deepEqual(description.webhooks, [
		{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' },
	]);
	assert.deepEqual(description.inputs, []);
	assert.deepEqual(description.credentials, [{ name: 'todayReplyApi', required: true }]);
	assert.notEqual(description.usableAsTool, true, 'a trigger is never an AI tool');
});
