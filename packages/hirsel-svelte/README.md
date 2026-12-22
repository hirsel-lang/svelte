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
import { Client } from '$lib/client/live.js';
import { BrowserStorage } from '$lib/client/durable-browser.js';
import { bind, identity, kind, stub, want } from '$lib/sdk/entries.js';
import { signals } from '$lib/client/signals.js';

const place = await openPlace({
  open: (hooks) =>
    Client.open({ ...hooks, wants: want, kinds: kind, stubs: stub, identity,
      storage: new BrowserStorage(hooks.database), credential: async () => token }),
  bind,
  signals: (client, api) => signals(client, { previews })
});

place.status;  // 'Connecting' | 'Ready' | 'Backoff' | … | 'Closed', reactive
place.api;     // the generated, bound API: call, subscribeDecoded, room, …
await place.close();
```

`openPlace` connects to `/hirsel` on the page's own origin (`ws:` from `http:`, `wss:` from
`https:`); pass `url` to point elsewhere. It resolves once the client's local state is loaded
(`whenOpen()`): the stored queue, images and stream records. It never waits for the network, so an
offline page renders its restored images and takes transact calls, which are stored and sent once
the Place answers. It rejects with the client's `ClientError` if storage cannot be loaded.

`hooks.database` names one storage database per Place URL, so two Places on one page never share
a queue or an image.

### Two Places on one page: `placeContext`

```ts
// desk.ts
export const [getDesk, setDesk] = placeContext<Client, Api>('desk');
```

Each `placeContext(name)` call makes its own context key, so a desk provider and a notes provider
on one page never shadow each other. `getDesk()` throws when no desk Place is provided above.

## Live queries: `live`

```ts
const board = live(place, () => place.api.subscribeDecoded.modules.incidents.entries.board(undefined));

const rows = $derived(readyOr(board.read((s) => s.rows('incidents')), []));
```

Every `live` tracks its subscription through the Place's `signals` view, so registered previews
show in it from the calling tick. `board.current` is the open subscription; `board.read(view)`
returns the SDK's `Access` (`Pending`, `Ready` or `Ended`); `board.ended` says why the Place ended
it. A restored image reads as `Ready` with `current()` false until the Place repairs it.

## Previews

Register one synchronous preview per transact entry, keyed by its stub path, in the `signals` view
you hand `openPlace`:

```ts
const previews = {
  'incidents/triage': (args, projection, live) => {
    const board = live(api.subscribeDecoded.modules.incidents.entries.board(undefined));
    const entry = projection.get(board, 'incidents', args.id);
    if (entry) projection.put(board, 'incidents', args.id, { ...entry, status: args.status });
  }
};
```

The SDK projects every unsettled intent of a registered entry, including one restored after a
reload, and reconciles to the Place's rows when its Fate arrives. A refusal drops the preview with
no adapter code. There is no projection per call.

## Calls: `action`

```ts
const triage = action(place.api.call.modules.incidents.entries.triage);

const result = await triage.run({ id, status });
if (result.ok) result.value;             // the entry's Ok type
else if (result.refusal) result.refusal; // the entry's typed Error, e.g. Invalid(Field, text)
else if (result.unknown) result.unknown; // 'InDoubt' | 'LocallyUnknown': it may or may not have applied
else result.failure;                     // no result: refused session, fault, or abandoned

triage.busy;  // reactive in-flight flag
triage.last;  // the last settled result
```

`settle(outcome)` flattens an `Outcome<Result<T, E>>` the same way when you call the SDK directly.

## Outbox: `outbox`

```ts
const box = outbox(place);

box.pending;            // unsettled intents in submission order, each with its phase
box.failed;             // retained failures with their outcome, until acknowledged
box.unknown;            // retained LocallyUnknown intents: they may or may not have applied
await box.acknowledge(intent);   // deletes a retained intent from storage
```

Each intent carries `intent` (its id), `queue`, `order`, and `entry` and `args` as the generated
bindings decode them.

## Event feeds: `eventFeed`

```ts
const feed = eventFeed(place, () => place.api.subscribeDecoded.modules.activity.entries.stream({ tag: 'All' }), 60);

feed.entries; // newest first: { kind: 'event', key, version, order, payload } | { kind: 'gap', key, after }
```

Hirsel event feeds deliver live and never replay. After a reconnect, or when a reader returns to a
feed that had closed, the feed inserts one gap entry, so the list never claims to be complete when
it is not. `keep` bounds the list.

## Presence: `presence`

```ts
const room = presence(place, (handlers) => place.api.room.modules.desk.entries.presence(undefined, handlers));

room.set({ name, viewing: id });   // remembered and re-announced if the room reopens
room.peers;                        // ReadonlyMap<seat, { caller, state }>, reactive
room.self;                         // this tab's seat
room.send(message, to);
```

## Compute machines: `machine`

A Wasm32 compute artifact that names a state type (`compute_state` in `hirsel.hdata`) opens
**machines**: one instance holding one state between calls. `hirsel sdk ts . --target
wasm32-unknown-unknown --output src/lib/compute` generates the typed binding.

```ts
import { load } from '$lib/compute/index.js';
const compute = await load(await fetch(computeUrl));         // compile once

const limits = { bytes: 1n << 20n, steps: 1_000_000n };
const doc = machine(() => compute.open.modules.notes.entries.open(lines, limits));
const win = $derived(doc.view((m) => m.view.modules.notes.entries.window(from, 20n, limits)));
doc.step((m) => m.step.modules.notes.entries.apply({ tag: 'Remove', value: 3n }, limits));   // every view re-reads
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
