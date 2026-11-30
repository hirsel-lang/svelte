// The signed-in operator's Board, shared with every component under the workspace.
import { createContext } from 'svelte';
import type { Board } from './board.svelte.js';

export const [useBoard, provideBoard] = createContext<Board>();
