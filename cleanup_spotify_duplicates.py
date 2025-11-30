import os
import argparse
import requests
import spotipy
from spotipy.oauth2 import SpotifyOAuth
from collections import defaultdict

# Configuration (Matches other scripts)
SUPABASE_URL = os.environ.get("SUPABASE_URL", "http://127.0.0.1:54321")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

# Spotify Scope
SCOPE = "playlist-read-private playlist-modify-public playlist-modify-private"

def get_db_playlists():
    """Fetches all playlists from Supabase to know which IDs are 'official'."""
    url = f"{SUPABASE_URL}/rest/v1/playlists?select=id,artist_name,created_at"
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json"
    }
    response = requests.get(url, headers=headers)
    if response.status_code != 200:
        print(f"Error fetching DB: {response.text}")
        return {}
    
    # We want to keep the NEWEST one for each artist in our 'official' list
    # The cleanup_duplicates.py script logic is replicated here implicitly
    # by selecting the best candidate if duplicates exist in DB too.
    
    data = response.json()
    
    # Group by artist to find best ID per artist
    grouped = defaultdict(list)
    for p in data:
        grouped[p['artist_name']].append(p)
        
    official_ids = set()
    
    for artist, items in grouped.items():
        # Sort by created_at descending
        items.sort(key=lambda x: x.get('created_at') or '', reverse=True)
        official_ids.add(items[0]['id']) # Keep newest
        
    return official_ids

def cleanup_spotify(force=False):
    sp = spotipy.Spotify(auth_manager=SpotifyOAuth(scope=SCOPE))
    user_id = sp.me()['id']
    
    print("1. Fetching 'Official' IDs from Database...")
    official_ids = get_db_playlists()
    print(f"   Found {len(official_ids)} official playlists in DB.")

    print("\n2. Fetching your Spotify playlists...")
    results = sp.current_user_playlists(limit=50)
    spotify_playlists = results['items']
    while results['next']:
        results = sp.next(results)
        spotify_playlists.extend(results['items'])
    
    print(f"   Found {len(spotify_playlists)} total playlists on Spotify.")

    to_delete = []

    for pl in spotify_playlists:
        # Only touch playlists created by this app
        if pl['name'].endswith(" by Popularity") and pl['owner']['id'] == user_id:
            
            # Logic:
            # If it is in our 'official_ids' set, KEEP IT.
            # If it is NOT in 'official_ids', DELETE IT (it's a stale duplicate).
            
            if pl['id'] not in official_ids:
                to_delete.append(pl)

    print(f"\n3. Analysis complete.")
    print(f"   Found {len(to_delete)} stale/duplicate playlists to remove.")
    
    if len(to_delete) == 0:
        print("   Nothing to clean up!")
        return

    print("\n   Playlists to be deleted:")
    for pl in to_delete[:10]:
        print(f"    - {pl['name']} (ID: {pl['id']})")
    if len(to_delete) > 10:
        print(f"    ... and {len(to_delete) - 10} more.")

    if not force:
        confirm = input("\n   ⚠️  Type 'yes' to permanently delete these playlists from Spotify: ")
        if confirm.lower() != 'yes':
            print("   Aborted.")
            return

    print("\n4. Deleting...")
    success_count = 0
    for pl in to_delete:
        try:
            sp.current_user_unfollow_playlist(pl['id'])
            print(f"   Deleted: {pl['name']}")
            success_count += 1
        except Exception as e:
            print(f"   ❌ Failed to delete {pl['name']}: {e}")

    print(f"\nDone. Removed {success_count} playlists.")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Cleanup duplicate Spotify playlists.")
    parser.add_argument("--force", action="store_true", help="Skip confirmation prompt")
    args = parser.parse_args()
    
    if not os.environ.get("SPOTIPY_CLIENT_ID"):
        print("Error: Spotify env vars missing.")
        exit(1)
    
    if not SUPABASE_KEY:
        print("Error: SUPABASE_SERVICE_ROLE_KEY environment variable not set.")
        exit(1)

    cleanup_spotify(force=args.force)