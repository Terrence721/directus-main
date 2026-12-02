#!/usr/bin/env python3
import requests
import os
import sys

BASE_URL = "http://localhost:8056"

def main():
    email = os.environ.get("DX_EMAIL", "admin@directus-main.dev")
    password = os.environ.get("DX_PASSWORD", "admin1234")

    resp = requests.post(f"{BASE_URL}/auth/login", json={"email": email, "password": password})
    if resp.status_code != 200:
        print(f"Login failed: {resp.status_code}", resp.text)
        sys.exit(1)

    token = resp.json()["data"]["access_token"]
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}

    # Get current user role
    me_resp = requests.get(f"{BASE_URL}/users/me", headers=headers)
    if me_resp.status_code != 200:
        print("Failed to get /users/me", me_resp.text)
        sys.exit(1)

    role_id = me_resp.json()["data"]["role"]
    print(f"Logged in as {email}, role ID: {role_id}")

    # Create collections
    for coll_name, fields, items in [
        ("demo_items", [{"field": "id", "type": "string"}, {"field": "title", "type": "string"}, {"field": "status", "type": "string"}], [{"id": "1", "title": "Item 1", "status": "active"}, {"id": "2", "title": "Item 2", "status": "draft"}]),
        ("demo_pages", [{"field": "id", "type": "string"}, {"field": "title", "type": "string"}, {"field": "content", "type": "text"}, {"field": "status", "type": "string"}], [{"id": "1", "title": "Page 1", "content": "Hello", "status": "published"}])
    ]:
        print(f"\nProcessing {coll_name}...")
        # Create collection
        c_resp = requests.post(f"{BASE_URL}/collections", json={"collection": coll_name, "fields": fields}, headers=headers)
        print(f"  Create collection: {c_resp.status_code}")

        # Grant permissions
        for action in ["read", "create", "update", "delete"]:
            p_resp = requests.post(f"{BASE_URL}/permissions", json={"collection": coll_name, "role": role_id, "action": action, "permissions": {}}, headers=headers)
            print(f"  Grant {action}: {p_resp.status_code}")

        # Add items
        for item in items:
            i_resp = requests.post(f"{BASE_URL}/items/{coll_name}", json=item, headers=headers)
            print(f"  Add item {item['id']}: {i_resp.status_code} - {i_resp.text if i_resp.status_code != 200 else 'OK'}")

if __name__ == "__main__":
    main()
