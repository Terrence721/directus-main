<script setup lang="ts">
import { useAuth, useRouter, register, type RegisterData } from '@directus/composables';
import RegisterForm from '../components/RegisterForm.vue';
import { hydrate } from '../hydrate.js';

const { setSession } = useAuth();
const { push } = useRouter();

async function handleRegister(data: RegisterData) {
	const { session } = await register(data);
	setSession(session.accessToken, session.expiresAt);
	await hydrate();
	await push('/');
}
</script>

<template>
	<div class="auth">
		<div class="auth__logo" aria-hidden="true">◆</div>
		<RegisterForm :on-submit="handleRegister" />
	</div>
</template>

<style scoped>
.auth {
	display: grid;
	justify-items: center;
	gap: 0.5rem;
	min-block-size: 100%;
	padding: 2rem;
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
</style>
