# @hirsel/svelte

Svelte 5 runes for [Hirsel](https://hirsel.ai) Places. It wraps the TypeScript client that
`hirsel sdk ts` generates for your Place and turns its connection, subscriptions, calls, event
feeds and rooms into reactive state, and does the same for the stateful compute machines that
`hirsel sdk ts --target wasm32-unknown-unknown` generates. Each subscription opens when something
reads it and closes when nothing does.

- Built on `createSubscriber` and `$state.raw`. Rows stay the SDK's frozen values, so `bigint`
  keys, `ReadonlyMap` and `Uint8Array` pass through untouched.
- Typed end to end from your generated SDK: no codegen of its own, no casts in app code.
- No runtime dependencies. `svelte` (5.29 or newer) is the only peer.

```sh
npm install @hirsel/svelte
hirsel sdk ts . --output src/lib/sdk     # in your Hirsel package
```

## Connect

```ts
import { openPlace } from '@hirsel/svelte';
import { Client } from '$lib/sdk/client.js';
import { bind, identity, kind, want } from '$lib/sdk/entries.js';
import { Frame } from '$lib/sdk/frame.js';
import { MemoryStorage } from '$lib/sdk/memory.js';

const place = await openPlace({
  open: (hooks) =>
    Client.open({ ...hooks, frame: Frame, wants: want, kinds: kind, identity,
      storage: new MemoryStorage(), credential: async () => token }),
  bind
});

place.status;  // 'Connecting' | 'Ready' | 'Backoff' | … | 'Closed', reactive
place.api;     // the generated, bound API: call, subscribeDecoded, room, …
await place.close();
```

`openPlace` connects to `/hirsel` on the page's own origin (`ws:` from `http:`, `wss:` from
`https:`); pass `url` to point elsewhere. It resolves once the session is **Ready**, because the
generated client refuses calls before then. If the Place refuses the session (for example, an
expired token), it rejects with the client's `ClientError`.

## Live queries: `live`

```ts
const board = live((changed, ended) =>
  place.api.subscribeDecoded.incidents.board(undefined, () => changed(), ended));

const rows = $derived(readyOr(board.read((s) => s.rows('incidents')), []));
```

`board.current` is the open subscription; `board.read(view)` returns the SDK's `Access`
(`Pending`, `Ready` or `Ended`); `board.ended` says why the Place ended it. Use `board.handle`
outside reactive code, for example to stage an optimistic draft.

## Calls and optimistic updates: `action`

```ts
const triage = action(place.api.call.incidents.triage);

const result = await triage.run({ ids: [id], change }, {
  optimistic: (draft) => {
    const sub = board.handle;
    const entry = sub && draft.get(sub, 'incidents', id);
    if (entry?.value.tag === 'Some') {
      draft.put(sub, 'incidents', id, { ...entry, value: { tag: 'Some', value: { ...entry.value.value, status } } });
    }
  }
});
if (result.ok) result.value;           // the entry's Ok type
else if (result.refusal) result.refusal; // the entry's typed Error, e.g. Invalid(Field, text)
else result.failure;                     // no result: refused session, fault, or unknown fate

triage.busy;  // reactive in-flight flag
triage.last;  // the last settled result
```

The SDK applies an optimistic recipe to every open subscription at once, then reconciles to the
Place's rows when the outcome arrives. A refusal rolls the preview back with no adapter code.
`settle(outcome)` flattens an `Outcome<Result<T, E>>` the same way when you call the SDK
directly.

## Event feeds: `eventFeed`

```ts
const feed = eventFeed((handlers) =>
  place.api.subscribeDecoded.activity.stream({ tag: 'All' }, handlers), 60);

feed.entries; // newest first: { kind: 'event', key, version, order, payload } | { kind: 'gap', key, after }
```

Hirsel event feeds deliver live and never replay. After a reconnect the feed inserts one gap
entry, so the list never claims to be complete when it is not. `keep` bounds the list.

## Presence: `presence`

```ts
const room = presence((handlers) => place.api.room.desk.presence(undefined, handlers));

room.set({ name, viewing: id });   // remembered and re-announced if the room reopens
room.peers;                        // ReadonlyMap<seat, { caller, state }>, reactive
room.self;                         // this tab's seat
room.send(message, to);
```

## Compute machines: `machine`

A Wasm32 compute artifact that names a state type (`compute_state` in `hirsel.hcfg`) opens
**machines**: one instance holding one state between calls. `hirsel sdk ts . --target
wasm32-unknown-unknown --output src/lib/compute` generates the typed binding.

```ts
import { load } from '$lib/compute/index.js';
const compute = await load(await fetch(computeUrl));         // compile once

const limits = { bytes: 1n << 20n, steps: 1_000_000n };
const doc = machine(() => compute.open.notes.open(lines, limits));
const win = $derived(doc.view((m) => m.view.notes.window(from, 20n, limits)));
doc.step((m) => m.step.notes.apply({ tag: 'Remove', value: 3n }, limits));   // every view re-reads
```

The machine opens when an effect or template first reads it and closes (`machine.close()`) 80 ms
after the last reader goes away (`machine(open, { graceMs })`). A reader that comes back inside
that window keeps the same state. Its state changes only through `doc.step(m => …)`, which bumps a
`$state.raw` version when the step returns, whatever the outcome; on a machine that is not open
it throws.

`doc.current` says where it stands: `Closed` (nothing reads it), `Open` (with `machine`),
`Unopened` (the open made no machine: `failure` is its `Failed`, `Refused` or `Stopped` outcome,
or the open's own `{tag: 'Error'}` value) or `Retired` (a step failed, or a run stop or engine
fault ended a call). `doc.view(read)` is `undefined` unless the machine is `Open`, so a retired
machine never shows a stale view. Hosting a machine in a worker is the app's choice and needs
nothing here.

## Cleanup

Every rune opens its subscription or room the first time an effect or template reads it, and
closes it when the last reader is destroyed. Close the `Place` itself when the user signs out.
For a complete app, see [SignalDesk](https://github.com/hirsel-lang/svelte/tree/main/example).

## License

MIT
