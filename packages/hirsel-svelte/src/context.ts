import { getContext, setContext } from 'svelte';
import type { ClientLike, Place } from './place.svelte.js';

/**
 * A context of its own for one kind of Place: `const [usePlace, providePlace] = placeContext<Client, Api>('desk')`.
 * Each call makes a new key, so two providers on one page, each with its own Place, never read
 * each other's, and a component reads the nearest provider of its own key. `name` is for errors.
 */
export function placeContext<C extends ClientLike, Api>(
	name: string
): [get: () => Place<C, Api>, set: (place: Place<C, Api>) => Place<C, Api>] {
	const key = Symbol(name);
	return [
		() => {
			const place = getContext<Place<C, Api> | undefined>(key);
			if (!place) throw new Error(`no Place "${name}" is provided above this component`);
			return place;
		},
		(place) => setContext(key, place)
	];
}
