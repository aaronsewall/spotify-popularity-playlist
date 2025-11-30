import os
import requests
import spotipy
from spotipy.oauth2 import SpotifyOAuth

# Configuration (Update these for Production)
SUPABASE_URL = os.environ.get("SUPABASE_URL", "http://127.0.0.1:54321")
# Uses the SERVICE_ROLE_KEY (Secret) to bypass RLS for migration
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

# Spotify Setup (Uses same env vars as the main CLI tool)
# export SPOTIPY_CLIENT_ID='...'
# export SPOTIPY_CLIENT_SECRET='...'
# export SPOTIPY_REDIRECT_URI='...'
scope = "playlist-read-private playlist-read-collaborative"
sp = spotipy.Spotify(auth_manager=SpotifyOAuth(scope=scope))

def migrate():
    print("Fetching user playlists...")
    results = sp.current_user_playlists(limit=50)
    playlists = results['items']
    
    while results['next']:
        results = sp.next(results)
        playlists.extend(results['items'])

    print(f"Found {len(playlists)} total playlists.")
    
    migrated_count = 0
    
    for pl in playlists:
        name = pl['name']
        # Check for naming convention
        if name.endswith(" by Popularity"):
            artist_name = name.replace(" by Popularity", "")
            print(f"Found match: {name} (Artist: {artist_name})")
            
            # Fetch a track to get the 'added_at' timestamp as a proxy for creation/update time
            # Since the tool generates the whole playlist at once, any track's added_at is a good timestamp.
            created_at = None
            try:
                tracks = sp.playlist_items(pl['id'], limit=1, fields='items(added_at)')
                items = tracks.get('items', [])
                if items and items[0].get('added_at'):
                    created_at = items[0]['added_at']
            except Exception as e:
                print(f"⚠️ Could not fetch timestamp for {name}: {e}")

            payload = {
                "id": pl['id'],
                "artist_name": artist_name,
                "owner_id": pl['owner']['id'],
                "url": pl['external_urls']['spotify'],
                "snapshot_id": pl['snapshot_id'],
                "description": pl['description'] or "",
                # Use the fetched timestamp if available, otherwise DB defaults to now()
            }
            if created_at:
                payload["created_at"] = created_at
            
            # Upsert to Supabase via REST API
            url = f"{SUPABASE_URL}/rest/v1/playlists"
            headers = {
                "apikey": SUPABASE_KEY,
                "Authorization": f"Bearer {SUPABASE_KEY}",
                "Content-Type": "application/json",
                "Prefer": "resolution=merge-duplicates" # Upsert behavior
            }
            
            try:
                response = requests.post(url, json=payload, headers=headers)
                if response.status_code in [200, 201, 204]:
                    print(f"✅ Migrated {name}")
                    migrated_count += 1
                else:
                    print(f"❌ Failed to migrate {name}: {response.text}")
            except Exception as e:
                print(f"❌ Error connecting to Supabase: {e}")

    print(f"\nMigration complete. {migrated_count} playlists synced to database.")

if __name__ == "__main__":
    # Ensure environment variables are set
    if not os.environ.get("SPOTIPY_CLIENT_ID"):
        print("Error: SPOTIPY_CLIENT_ID environment variable not set.")
        print("Please export your Spotify credentials as you would for the main CLI tool.")
        exit(1)
    
    if not SUPABASE_KEY:
        print("Error: SUPABASE_SERVICE_ROLE_KEY environment variable not set.")
        exit(1)
        
    migrate()