<script setup lang="ts">
import { useAuth, useRouter, login, type LoginCredentials } from '@directus/composables';
import LoginForm from '../components/LoginForm.vue';
import { hydrate } from '../hydrate.js';

defineProps<{
	logoutReason?: string | null;
}>();

const { setSession } = useAuth();
const { push } = useRouter();

async function handleLogin(credentials: LoginCredentials) {
	const session = await login(credentials);
	setSession(session.accessToken, session.expiresAt);
	await hydrate();
	await push('/');
}

function goToRegister() {
	push('/register');
}
</script>

<template>
	<div class="auth">
		<div class="auth__logo" aria-hidden="true">◆</div>
		<h1 class="auth__title">Sign in</h1>
		<LoginForm :on-submit="handleLogin" />
		<p class="auth__link" @click="goToRegister">No account? Create one</p>
	</div>
</template>

<style scoped>
.auth {
	display: grid;
	justify-items: center;
	gap: 0.5rem;
	min-block-size: 100%;
	padding: 2rem;
	text-align: center;
}

.auth__logo {
	display: grid;
	place-items: center;
	inline-size: 3rem;
	block-size: 3rem;
	border-radius: 0.75rem;
	background: var(--accent);
	color: #fff;
	font-size: 1.5rem;
	margin-block-end: 0.5rem;
}

.auth__title {
	margin: 0;
	font-size: 1.5rem;
	font-weight: 600;
}

.auth__link {
	margin-block-start: 0.5rem;
	font-size: 0.875rem;
	color: var(--ink-soft);
	cursor: pointer;
}

.auth__link:hover {
	color: var(--accent);
	text-decoration: underline;
}
</style>
