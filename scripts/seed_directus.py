import requests
import os
import sys

def main():
    email = os.environ.get("DX_EMAIL")
    password = os.environ.get("DX_PASSWORD")
    if not email or not password:
        print("Error: DX_EMAIL and DX_PASSWORD environment variables are required.")
        sys.exit(1)

    # Get admin session
    login_data = {"email": email, "password": password}
    resp = requests.post("http://localhost:8056/auth/login",
                        json=login_data,
                        headers={"Content-Type": "application/json"})
    if resp.status_code != 200:
        print(f"Login failed: {resp.status_code}")
        return

    token = resp.json()["data"]["access_token"]
    print("Got token:", token[:20] + "...")

    # Create demo_items collection
    collections = [
        {
            "collection": "demo_items",
            "label": "Demo Items",
            "fields": [
                {"name": "id", "type": "string"},
                {"name": "title", "type": "string"},
                {"name": "status", "type": "string"}
            ],
            "sampleCount": 0
        },
        {
            "collection": "demo_pages",
            "label": "Pages",
            "fields": [
                {"name": "id", "type": "string"},
                {"name": "title", "type": "string"},
                {"name": "status", "type": "string"},
                {"name": "content", "type": "string"}
            ],
            "sampleCount": 0
        }
    ]

    for coll in collections:
        resp = requests.post(
            "http://localhost:8056/collections",
            json=coll,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        )
        print(f"Creating {coll['collection']}: {resp.status_code}")
        if resp.status_code != 200:
            print("Response:", resp.json())
            break

    # Add sample rows to demo_items
    items_data = [
        {"id": "1", "collection": "demo_items", "title": "First item", "status": "published"},
        {"id": "2", "collection": "demo_items", "title": "Second item", "status": "draft"},
        {"id": "3", "collection": "demo_items", "title": "Third item", "status": "published"}
    ]

    for item in items_data:
        resp = requests.post(
            "http://localhost:8056/items/demo_items",
            json=item,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        )
        print(f"Adding item {item['id']}: {resp.status_code}")
        if resp.status_code != 200:
            print("Error:", resp.json())
            break

    print("Seeding complete!")

if __name__ == "__main__":
    main()