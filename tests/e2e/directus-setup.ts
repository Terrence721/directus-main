// Same indirection playwright.config.ts uses: the e2e workspace has no @types/node,
// so reach the runtime env through globalThis instead of an untyped `process` global.
const env =
	(globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

const BASE = env.DX_API_BASE_URL ?? 'http://localhost:8056';

// docker-compose.yml ADMIN_EMAIL/ADMIN_PASSWORD — a fresh Directus seeds this admin at first run.
const ADMIN_EMAIL = 'admin@directus-main.dev';
const ADMIN_PASSWORD = 'admin1234';

// The demo/simulated backend's credentials. Seeding this user into a real Directus keeps every
// suite green on both backends (the ui-tests login with demo@ out of the box).
const DEMO_EMAIL = 'demo@directus-main.dev';
const DEMO_PASSWORD = 'demo1234';

interface RoleRecord {
	id: string;
	admin_access?: boolean;
	app_access?: boolean;
}

interface PermissionRecord {
	collection?: string;
	action?: string;
	[key: string]: unknown;
}

interface PolicyRecord {
	id: string;
	admin_access?: boolean;
	app_access?: boolean;
	permissions?: PermissionRecord[];
}

async function adminToken(): Promise<string | null> {
	try {
		const res = await fetch(`${BASE}/auth/login`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
		});
		if (!res.ok) return null;
		const body = (await res.json()) as { data?: { access_token?: string } };
		return body.data?.access_token ?? null;
	} catch {
		// Backend unreachable — nothing to provision.
		return null;
	}
}

/**
 * One-time, idempotent provisioning of the Directus backend so the E2E suite can exercise the
 * full auth + registration surface on both supported backends:
 *
 *  - settings: public_registration on, email verification off (test instances have no mailer)
 *  - the public policy holds a create permission on directus_users (volumes created before
 *    public registration was enabled never had it seeded)
 *  - the demo user (demo@directus-main.dev) exists, so the ui-tests' demo logins work here too
 *
 * Against the demo Express API (DX_API_BASE_URL=http://localhost:8055) there is no admin user,
 * so adminToken() returns null and this is a no-op — that backend supports registration out
 * of the box.
 */
export default async function globalSetup(): Promise<void> {
	const token = await adminToken();
	if (!token) {
		console.log(`[e2e setup] no admin backend at ${BASE} (demo mode?) — skipping Directus provisioning`);
		return;
	}
	const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

	// 1. Enable public registration and skip the confirmation email step.
	//    Directus system settings take fields at the root of the body (no `data` wrapper).
	const settings = await fetch(`${BASE}/settings`, {
		method: 'PATCH',
		headers: auth,
		body: JSON.stringify({ public_registration: true, public_registration_verify_email: false }),
	});
	if (!settings.ok) throw new Error(`[e2e setup] failed to enable public registration: ${settings.status}`);

	// 2. Ensure the public role exists (volumes may have lost it), so new users have a role.
	const rolesRes = await fetch(`${BASE}/roles`, { headers: auth });
	if (!rolesRes.ok) throw new Error(`[e2e setup] failed to list roles: ${rolesRes.status}`);
	const roles = ((await rolesRes.json()) as { data: RoleRecord[] }).data;
	let publicRole = roles.find((r) => !r.admin_access && !r.app_access);
	if (!publicRole) {
		const created = await fetch(`${BASE}/roles`, {
			method: 'POST',
			headers: auth,
			body: JSON.stringify({ name: 'public', admin_access: false, app_access: false }),
		});
		if (!created.ok) throw new Error(`[e2e setup] failed to create public role: ${created.status}`);
		const after = ((await (await fetch(`${BASE}/roles`, { headers: auth })).json()) as { data: RoleRecord[] }).data;
		publicRole = after.find((r) => !r.admin_access && !r.app_access);
		if (!publicRole) throw new Error('[e2e setup] public role still missing after create');
	}

	// 3. Ensure the public policy can create users (public registration's actual gate).
	//    This v11 build stores permissions inline on the policy as a nested one-to-many, so the
	//    grant is a PATCH on /policies/:id with an array of permission records.
	const policiesRes = await fetch(`${BASE}/policies`, { headers: auth });
	if (!policiesRes.ok) throw new Error(`[e2e setup] failed to list policies: ${policiesRes.status}`);
	const policies = ((await policiesRes.json()) as { data: PolicyRecord[] }).data;
	const publicPolicy = policies.find((p) => !p.admin_access && !p.app_access);
	if (!publicPolicy) throw new Error('[e2e setup] public policy not found');

	const existing = publicPolicy.permissions ?? [];
	const hasCreate = existing.some((p) => p.collection === 'directus_users' && p.action === 'create');
	if (!hasCreate) {
		const grant = await fetch(`${BASE}/policies/${publicPolicy.id}`, {
			method: 'PATCH',
			headers: auth,
			body: JSON.stringify({
				permissions: [
					...existing,
					{
						collection: 'directus_users',
						action: 'create',
						fields: ['*'],
						policy: publicPolicy.id,
						role: null,
						system: false,
					},
				],
			}),
		});
		if (!grant.ok) throw new Error(`[e2e setup] failed to grant public registration permission: ${grant.status}`);
	}

	// 4. Ensure the demo user exists so the ui-tests' demo logins work against real Directus.
	const userRes = await fetch(`${BASE}/users`, {
		method: 'POST',
		headers: auth,
		body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD, role: publicRole.id }),
	});
	if (userRes.ok) {
		console.log(`[e2e setup] seeded ${DEMO_EMAIL}`);
	} else {
		const body = (await userRes.json().catch(() => ({}))) as { errors?: Array<{ extensions?: { code?: string } }> };
		// 400 RECORD_NOT_UNIQUE means a user with this email already exists — fine.
		if (body.errors?.[0]?.extensions?.code !== 'RECORD_NOT_UNIQUE') {
			throw new Error(`[e2e setup] failed to seed ${DEMO_EMAIL}: ${userRes.status}`);
		}
	}

	console.log(`[e2e setup] Directus at ${BASE} provisioned for the E2E suite`);
}
