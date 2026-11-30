import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// `hirsel dev` serves the Place; `vite dev` proxies its socket and status so the app
// talks to the real Place from the dev server's origin.
const place = process.env.HIRSEL_PLACE ?? 'http://127.0.0.1:7900';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			// A single-page app: the Place serves `index.html` for every route it does not
			// recognise as a file, so deep links such as /incidents/7 reload into the app.
			adapter: adapter({ pages: 'build', assets: 'build', fallback: 'index.html', strict: true })
		})
	],
	server: {
		proxy: {
			'/hirsel': { target: place, ws: true, changeOrigin: false }
		}
	}
});
