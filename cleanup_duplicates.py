import os
import requests
from collections import defaultdict

# Configuration (Matches migrate_playlists.py)
SUPABASE_URL = os.environ.get("SUPABASE_URL", "http://127.0.0.1:54321")
# Service Role Key (from migrate_playlists.py)
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

def cleanup():
    print("Fetching all playlists from DB...")
    
    url = f"{SUPABASE_URL}/rest/v1/playlists?select=*"
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json"
    }
    
    response = requests.get(url, headers=headers)
    if response.status_code != 200:
        print(f"Error fetching data: {response.text}")
        return

    playlists = response.json()
    print(f"Total playlists: {len(playlists)}")

    # Group by Owner + Artist
    grouped = defaultdict(list)
    for p in playlists:
        key = (p['owner_id'], p['artist_name'])
        grouped[key].append(p)

    deleted_count = 0

    for (owner, artist), items in grouped.items():
        if len(items) > 1:
            # Sort by created_at descending (Newest first)
            # Handle potential None created_at by treating as old
            items.sort(key=lambda x: x.get('created_at') or '', reverse=True)
            
            keep = items[0]
            remove = items[1:]
            
            print(f"\nDuplicate found for '{artist}' (Owner: {owner})")
            print(f"  Keeping: {keep['id']} (Created: {keep.get('created_at')})")
            
            for r in remove:
                print(f"  Removing: {r['id']} (Created: {r.get('created_at')})")
                
                del_url = f"{SUPABASE_URL}/rest/v1/playlists?id=eq.{r['id']}"
                del_res = requests.delete(del_url, headers=headers)
                
                if del_res.status_code == 204:
                    deleted_count += 1
                else:
                    print(f"    ❌ Failed to delete: {del_res.text}")

    print(f"\nCleanup complete. Removed {deleted_count} duplicate entries.")

if __name__ == "__main__":
    if not SUPABASE_KEY:
        print("Error: SUPABASE_SERVICE_ROLE_KEY environment variable not set.")
        exit(1)
    cleanup()