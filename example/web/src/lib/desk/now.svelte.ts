// A wall clock that ticks while something on screen shows a relative time.
import { createSubscriber } from 'svelte/reactivity';

class Now {
	#subscribe = createSubscriber((update) => {
		const timer = setInterval(update, 15_000);
		return () => clearInterval(timer);
	});

	get current(): number {
		this.#subscribe();
		return Date.now();
	}
}

export const now = new Now();
