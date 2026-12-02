#!/usr/bin/env python3
"""Seed Directus: fix schema, create fields, add data, set permissions."""
import requests
import json
import sys

BASE = "http://localhost:8056"

def main():
    # Login
    r = requests.post(f"{BASE}/auth/login", json={"email": "admin@directus-main.dev", "password": "admin1234"})
    if r.status_code != 200:
        print("Login failed:", r.text)
        sys.exit(1)
    token = r.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    # Get role id from /users/me
    me = requests.get(f"{BASE}/users/me", headers=headers).json()["data"]
    role_id = me["role"]
    print(f"Role ID: {role_id}")

    # Step 1: Add fields to demo_items
    print("\n=== demo_items ===")
    for field in [
        {"field": "id", "type": "string"},
        {"field": "title", "type": "string"},
        {"field": "status", "type": "string"},
    ]:
        r = requests.post(f"{BASE}/fields/demo_items", json=field, headers=headers)
        status = "OK" if r.status_code == 200 else f"FAIL {r.status_code}"
        print(f"  POST /fields/demo_items {json.dumps(field)}: {status}")

    # Step 2: Add fields to demo_pages
    print("\n=== demo_pages ===")
    for field in [
        {"field": "id", "type": "string"},
        {"field": "title", "type": "string"},
        {"field": "content", "type": "text"},
        {"field": "status", "type": "string"},
    ]:
        r = requests.post(f"{BASE}/fields/demo_pages", json=field, headers=headers)
        status = "OK" if r.status_code == 200 else f"FAIL {r.status_code}"
        print(f"  POST /fields/demo_pages {json.dumps(field)}: {status}")

    # Step 3: Grant CRUD permissions for admin role
    print("\n=== Permissions ===")
    for coll in ["demo_items", "demo_pages"]:
        for action in ["read", "create", "update", "delete"]:
            r = requests.post(f"{BASE}/permissions", json={
                "collection": coll,
                "role": role_id,
                "action": action,
                "permissions": {}
            }, headers=headers)
            status = "OK" if r.status_code == 200 else f"FAIL {r.status_code}"
            print(f"  {coll} {action}: {status}")

    # Step 4: Insert sample data
    print("\n=== Sample Data ===")
    items_demo_items = [
        {"id": "1", "title": "First Item", "status": "active"},
        {"id": "2", "title": "Second Item", "status": "inactive"},
        {"id": "3", "title": "Third Item", "status": "active"},
    ]
    items_demo_pages = [
        {"id": "1", "title": "Home Page", "content": "<p>Welcome!</p>", "status": "published"},
        {"id": "2", "title": "About Page", "content": "<p>About us...</p>", "status": "published"},
    ]
    for coll, data in [("demo_items", items_demo_items), ("demo_pages", items_demo_pages)]:
        for item in data:
            r = requests.post(f"{BASE}/items/{coll}", json=item, headers=headers)
            print(f"  POST /items/{coll}: {r.status_code} - {item['title']}")

    # Step 5: Verify
    print("\n=== Verification ===")
    for coll in ["demo_items", "demo_pages"]:
        r = requests.get(f"{BASE}/items/{coll}", headers=headers)
        count = len(r.json().get("data", []))
        print(f"  GET /items/{coll}: {r.status_code}, count={count}")

    # Also check schema is now populated
    r = requests.get(f"{BASE}/collections/demo_items", headers=headers)
    s = r.json()["data"]["schema"]
    print(f"  demo_items schema: {'OK' if s else 'NULL'}")

    r = requests.get(f"{BASE}/collections/demo_pages", headers=headers)
    s = r.json()["data"]["schema"]
    print(f"  demo_pages schema: {'OK' if s else 'NULL'}")

if __name__ == "__main__":
    main()
