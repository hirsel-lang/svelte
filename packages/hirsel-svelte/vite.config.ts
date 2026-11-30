import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

// Tests load Svelte's client runtime (a DOM environment), where effects run.
export default defineConfig({
	plugins: [svelte()],
	resolve: { conditions: ['browser'] },
	test: { include: ['tests/**/*.test.ts'], environment: 'happy-dom' }
});
