export const CONFIG = {
    // Spotify App Client ID
    // 1. Go to Spotify Developer Dashboard -> Create App.
    // 2. Add your production Redirect URI (e.g., https://<username>.github.io/spotify-popularity-playlist/web/index.html)
    // 3. Copy Client ID here.
    spotifyClientId: 'YOUR_PROD_SPOTIFY_CLIENT_ID',
    
    // Redirect URI
    // MUST match exactly what you added in Spotify Dashboard.
    spotifyRedirectUri: 'https://<username>.github.io/spotify-popularity-playlist/web/index.html', 

    // Supabase Config
    // 1. Create a new Supabase project.
    // 2. Go to Project Settings -> API.
    // 3. Copy URL and Anon Key here.
    supabaseUrl: 'YOUR_PROD_SUPABASE_URL', 
    supabaseKey: 'YOUR_PROD_SUPABASE_ANON_KEY' 
};
