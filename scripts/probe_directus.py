"""Diagnostic probes for the local Directus instance (default: http://localhost:8056).

Logs in, inspects roles / policies / permissions, and reports which write
operations the current admin can perform. Useful for diagnosing the
"You don't have permission" gaps that appear when the bootstrapped
Administrator role is not a full superuser.

Usage:
    set DX_EMAIL=...
    set DX_PASSWORD=...
    set DX_BASE=http://localhost:8056   (optional, defaults to :8056)
    python scripts/probe_directus.py

Credentials are read from the environment — never hardcode them here.
Requires `requests` (see .env / your own env).
"""

import json
import os
import sys

import requests

ROLE_ID = os.environ.get("DX_ROLE_ID", "785a1b74-a3d2-470b-8bd6-ef036a7aaf62")
POLICY_ID = os.environ.get("DX_POLICY_ID", "6141e075-4a1e-4a9c-9247-44532d784075")


def main():
    email = os.environ.get("DX_EMAIL")
    password = os.environ.get("DX_PASSWORD")
    base = os.environ.get("DX_BASE", "http://localhost:8056")

    if not email or not password:
        print("Error: DX_EMAIL and DX_PASSWORD environment variables are required.")
        sys.exit(1)

    resp = requests.post(
        f"{base}/auth/login",
        json={"email": email, "password": password},
        headers={"Content-Type": "application/json"},
        timeout=8,
    )
    if resp.status_code != 200:
        print(f"Login failed: {resp.status_code} {resp.text}")
        return

    token = resp.json()["data"]["access_token"]
    h = {"Authorization": f"Bearer {token}"}
    print(f"Logged in as {email}; token {token[:20]}...\n")

    def show(label, r):
        ok = r.status_code == 200
        try:
            body = r.json()
        except Exception:
            body = {"raw": r.text}
        print(f"[{r.status_code}] {label}")
        print("   ", json.dumps(body)[:400])

    # 1. What does the role look like?
    show("GET role", requests.get(f"{base}/roles/{ROLE_ID}", headers=h, timeout=8))

    # 2. Can we read the policy's permissions?
    show("GET policy", requests.get(f"{base}/policies/{POLICY_ID}", headers=h, timeout=8))

    # 3. Can we list permissions?
    show(
        "GET /permissions",
        requests.get(f"{base}/permissions", headers=h, params={"fields": "id,policy,collection,action"}, timeout=8),
    )

    # 4. Try to grant the admin policy read on a user collection.
    show(
        "POST /permissions (read demo_items)",
        requests.post(
            f"{base}/permissions",
            headers=h,
            json={"policy": POLICY_ID, "collection": "demo_items", "action": "read"},
            timeout=8,
        ),
    )

    # 5. Can we mark the role as admin?
    show("PATCH role admin=true", requests.patch(f"{base}/roles/{ROLE_ID}", headers=h, json={"admin": True}, timeout=8))

    # 6. After that, can we create a user collection?
    show(
        "POST /collections demo_items",
        requests.post(
            f"{base}/collections",
            headers=h,
            json={
                "collection": "demo_items",
                "label": "Demo Items",
                "fields": [
                    {"name": "id", "type": "string"},
                    {"name": "title", "type": "string"},
                    {"name": "status", "type": "string"},
                ],
            },
            timeout=8,
        ),
    )

    print("\nIf the last two are 403, grant the Administrator role a superuser (admin) "
          "policy in the Directus admin UI, or add explicit collection permissions.")


if __name__ == "__main__":
    main()
