import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [vue()],
	// Single shared instance of vue/vue-router/pinia, matching the production
	// build (see vite.config.ts). A stray nested node_modules copy of
	// vue-router would otherwise make @directus/composables inject() a router
	// that was never provided, crashing App.vue's setup with
	// "Cannot read properties of undefined (reading 'push')".
	resolve: {
		dedupe: ['vue', 'vue-router', 'pinia'],
	},
	define: {
		// Pin the API base URL to empty so tests stay hermetic. The composables are
		// consumed from their built dist/ which keeps the literal
		// import.meta.env.VITE_API_BASE_URL; a local .env (e.g. the Docker setup's
		// VITE_API_BASE_URL=http://localhost:8056) would otherwise leak in and
		// flip login()/register() into real-network mode, breaking the demo/simulated
		// paths these tests assert on.
		'import.meta.env.VITE_API_BASE_URL': JSON.stringify(''),
	},
	test: {
		environment: 'happy-dom',
		include: ['src/**/*.test.ts'],
		setupFiles: ['./vitest.setup.ts'],
		coverage: {
			provider: 'v8',
			include: ['src/**/*.ts', 'src/**/*.vue'],
			exclude: ['src/**/*.test.ts', 'src/main.ts'],
		},
	},
});
