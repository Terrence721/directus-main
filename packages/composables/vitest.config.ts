import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [vue()],
	// Pin the runtime API base URL so the suite stays hermetic: a developer's local .env
	// (VITE_API_BASE_URL pointing at a real backend) must never make these tests hit a
	// live server. Mirrors app/vite.config.ts, which exposes the var to the app at build time.
	define: {
		'import.meta.env.VITE_API_BASE_URL': JSON.stringify(''),
	},
	test: {
		environment: 'happy-dom',
		include: ['**/src/**/*.test.ts'],
		setupFiles: [],
		coverage: {
			provider: 'v8',
			include: ['**/src/**/*.ts'],
			exclude: ['**/src/**/*.test.ts'],
		},
	},
});
