import { createHmac, timingSafeEqual } from 'crypto';

/** The header TodayReply signs every webhook delivery with (lower case, as n8n hands headers over). */
export const SIGNATURE_HEADER = 'x-helpdesk-signature';

/** How far the signed time may be from this server's clock, either way: older deliveries count as replays. */
export const TOLERANCE_SECONDS = 300;

/**
 * Checks `X-Helpdesk-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`, keyed with the webhook's
 * secret, the way the TodayReply backend writes it (backend/app/webhooks.py). Returns null for a valid delivery and
 * otherwise why it was rejected, for the log only: the sender just gets 401.
 */
export function signatureProblem(
	header: string | undefined,
	rawBody: Buffer | string | undefined,
	secret: string,
	nowSeconds: number,
): string | null {
	if (!header) return 'no X-Helpdesk-Signature header';
	if (rawBody === undefined) return 'no request body';
	let timestamp = '';
	const signatures: string[] = [];
	for (const part of header.split(',')) {
		const separator = part.indexOf('=');
		if (separator < 0) continue;
		const key = part.slice(0, separator).trim();
		const value = part.slice(separator + 1).trim();
		if (key === 't') timestamp = value;
		if (key === 'v1') signatures.push(value);
	}
	if (!/^[0-9]{1,12}$/.test(timestamp) || !signatures.length) {
		return 'malformed X-Helpdesk-Signature header';
	}
	if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_SECONDS) {
		return 'signed more than 5 minutes away from this server time';
	}
	const expected = Buffer.from(
		createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex'),
	);
	const matches = signatures.some((signature) => {
		const given = Buffer.from(signature);
		return given.length === expected.length && timingSafeEqual(given, expected);
	});
	return matches ? null : 'signature does not match the webhook secret';
}
