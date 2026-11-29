<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useAuthStore } from '@directus/stores';
import { useRouter, initSessionSync } from '@directus/composables';
import { hydrate, projectName, useHydrationState } from './hydrate.js';

const auth = useAuthStore();
const { push } = useRouter();
const { hydrating, hydrationError } = useHydrationState();

const open = ref(false);
const darkMode = ref(false);

initSessionSync();

onMounted(() => {
	const stored = localStorage.getItem('darkMode');
	if (stored !== null) {
		darkMode.value = stored === 'true';
	} else {
		darkMode.value = window.matchMedia('(prefers-color-scheme: dark)').matches;
	}
	updateTheme();
});

onMounted(async () => {
	await hydrate();
});

function updateTheme() {
	document.documentElement.setAttribute('data-theme', darkMode.value ? 'dark' : 'light');
	localStorage.setItem('darkMode', String(darkMode.value));
}

function toggleDarkMode() {
	darkMode.value = !darkMode.value;
	updateTheme();
}

async function handleLogout() {
	auth.clearSession();
	await push('/login');
}
</script>

<template>
	<div class="layout" :class="{ 'layout--open': open }">
		<!-- Sidebar -->
		<aside class="sidebar">
			<div class="sidebar__brand">
				<span class="sidebar__logo" aria-hidden="true">◆</span>
				<span class="sidebar__wordmark">{{ projectName || 'Directus' }}</span>
			</div>
			<nav class="sidebar__nav">
				<div class="sidebar__section">Content</div>
				<button class="nav-btn" @click="push('/items')"><span class="nav-btn__icon">▤</span> Items</button>
				<button class="nav-btn" @click="push('/files')"><span class="nav-btn__icon">▣</span> Files</button>
				<button class="nav-btn" @click="push('/search')"><span class="nav-btn__icon">⌕</span> Search</button>

				<div class="sidebar__section">Manage</div>
				<button class="nav-btn" @click="push('/users')"><span class="nav-btn__icon">👤</span> Users</button>
				<button class="nav-btn" @click="push('/activity')"><span class="nav-btn__icon">🔔</span> Activity</button>
				<button class="nav-btn" @click="push('/settings')"><span class="nav-btn__icon">⚙</span> Settings</button>

				<div class="sidebar__section">General</div>
				<button class="nav-btn" @click="push('/')"><span class="nav-btn__icon">⌂</span> Home</button>
			</nav>
			<div class="sidebar__footer">
				<button class="logout-btn" @click="handleLogout">Log out</button>
			</div>
		</aside>

		<!-- Main area -->
		<div class="shell">
			<header class="header">
				<button class="hamburger" aria-label="Toggle navigation" @click="open = !open">☰</button>
				<div class="header__spacer"></div>
				<button class="theme-toggle" :aria-pressed="darkMode" @click="toggleDarkMode">
					<span class="theme-toggle__icon">{{ darkMode ? '☀️' : '🌙' }}</span>
					<span class="theme-toggle__label">{{ darkMode ? 'Light' : 'Dark' }}</span>
				</button>
			</header>
			<main class="main">
				<p v-if="hydrating" class="hydration-loading">Loading…</p>
				<p v-else-if="hydrationError" class="hydration-error">Something went wrong.</p>
				<RouterView v-else />
			</main>
		</div>
	</div>
</template>

<style scoped>
.layout {
	display: flex;
	min-block-size: 100vh;
	position: relative;
}

.sidebar {
	inline-size: 240px;
	flex-shrink: 0;
	background: var(--sidebar);
	color: #c7cad4;
	display: flex;
	flex-direction: column;
	position: fixed;
	inset-block: 0;
	inset-inline-start: 0;
	z-index: 100;
	transition: transform 0.2s ease;
}

.sidebar__brand {
	display: flex;
	align-items: center;
	gap: 0.625rem;
	padding: 1rem 1.125rem;
	font-weight: 600;
	font-size: 1rem;
	color: #fff;
	border-block-end: 1px solid rgb(255 255 255 / 8%);
	letter-spacing: 0.01em;
}

.sidebar__logo {
	display: grid;
	place-items: center;
	inline-size: 1.75rem;
	block-size: 1.75rem;
	border-radius: 0.5rem;
	background: var(--accent);
	color: #fff;
	font-size: 0.9375rem;
}

.sidebar__nav {
	flex: 1;
	padding: 0.5rem 0.5rem;
	display: flex;
	flex-direction: column;
	gap: 2px;
	overflow-y: auto;
}

.sidebar__section {
	padding: 0.75rem 0.625rem 0.25rem;
	font-size: 0.6875rem;
	font-weight: 700;
	text-transform: uppercase;
	letter-spacing: 0.08em;
	color: rgb(255 255 255 / 38%);
}

.nav-btn {
	display: flex;
	align-items: center;
	gap: 0.625rem;
	padding: 0.5rem 0.625rem;
	background: none;
	border: none;
	color: inherit;
	font: inherit;
	font-size: 0.875rem;
	cursor: pointer;
	text-align: start;
	border-radius: 0.375rem;
	transition: background 0.15s;
}

.nav-btn:hover {
	background: rgb(255 255 255 / 8%);
	color: #fff;
}

.nav-btn__icon {
	inline-size: 1.125rem;
	text-align: center;
	font-size: 1rem;
	opacity: 0.85;
}

.sidebar__footer {
	padding: 0.875rem;
	border-block-start: 1px solid rgb(255 255 255 / 8%);
}

.logout-btn {
	inline-size: 100%;
	padding: 0.5rem;
	background: transparent;
	border: 1px solid rgb(255 255 255 / 20%);
	color: inherit;
	font: inherit;
	font-size: 0.8125rem;
	border-radius: 0.375rem;
	cursor: pointer;
	transition: background 0.15s;
}

.logout-btn:hover {
	background: rgb(255 255 255 / 8%);
}

.shell {
	flex: 1;
	display: flex;
	flex-direction: column;
	margin-inline-start: 240px;
	inline-size: calc(100% - 240px);
}

.header {
	display: flex;
	align-items: center;
	padding: 0.5rem 1.25rem;
	background: var(--paper);
	border-block-end: 1px solid var(--rule);
	gap: 1rem;
	position: sticky;
	inset-block-start: 0;
	z-index: 50;
}

.hamburger {
	display: none;
	background: none;
	border: none;
	font-size: 1.25rem;
	cursor: pointer;
	color: var(--ink);
	padding: 0.25rem;
}

.header__spacer {
	flex: 1;
}

.theme-toggle {
	display: inline-flex;
	align-items: center;
	gap: 0.375rem;
	padding: 0.375rem 0.625rem;
	background: var(--paper-2);
	border: 1px solid var(--rule);
	color: var(--ink);
	font: inherit;
	font-size: 0.8125rem;
	border-radius: 999px;
	cursor: pointer;
	transition: background 0.15s;
}

.theme-toggle:hover {
	background: var(--accent-soft);
}

.theme-toggle__icon {
	font-size: 0.875rem;
}

.hydration-loading,
.hydration-error {
	margin: 2rem 0;
	font-size: 0.875rem;
	color: var(--ink-soft);
}

.hydration-error {
	color: #b3261e;
}

.main {
	flex: 1;
	padding: 1.5rem;
	overflow-y: auto;
	background: var(--paper);
}

@media (width <= 768px) {
	.sidebar {
		transform: translateX(-100%);
	}

	.layout--open .sidebar {
		transform: translateX(0);
	}

	.shell {
		margin-inline-start: 0;
		inline-size: 100%;
	}

	.hamburger {
		display: block;
	}
}
</style>
