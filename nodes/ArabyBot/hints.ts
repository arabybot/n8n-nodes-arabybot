/**
 * What to do next when ArabyBot refuses a request (n8n UX guidelines: every message says what happened, and its
 * description how to solve it). Keyed by the HTTP status, which every ArabyBot API answers the same way.
 */
export function howToSolve(status: number, retryAfter?: unknown): string {
	if (status === 401) {
		return "Check the key in this node's credential: it may be mistyped, revoked, or a key of another ArabyBot API.";
	}
	if (status === 403) {
		return 'This key may not do this. For changes in the store, use a store key with write access; otherwise check that the feature is on in your ArabyBot plan.';
	}
	if (status === 404) {
		return 'Check the number or ID: it must belong to the store or account of this key.';
	}
	if (status === 409) {
		return 'The current state does not allow this. The message above says what to change first.';
	}
	if (status === 429) {
		const wait = Number(retryAfter);
		return Number.isFinite(wait) && wait > 0
			? 'Wait ' + String(Math.ceil(wait)) + ' seconds, then run the node again.'
			: 'Wait a minute, then run the node again.';
	}
	if (status >= 500 || status === 0) {
		return 'ArabyBot could not answer right now. Run the node again in a minute.';
	}
	return 'Check the field named in the message above, then run the node again. Every code is listed at https://arabybot.com/developers?lang=en';
}
