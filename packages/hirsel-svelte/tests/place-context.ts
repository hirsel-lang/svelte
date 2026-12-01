import { placeContext } from '../src/context.js';
import type { offlineClient } from './fake-client.js';

type Client = ReturnType<typeof offlineClient>;
export const [usePlace, providePlace] = placeContext<Client, Client>('test');
