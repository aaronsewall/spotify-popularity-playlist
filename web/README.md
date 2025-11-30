# Spotify Popularity Playlist Web UI

This is a client-side web application that generates popularity-sorted playlists for Spotify artists.

## Setup

1.  **Spotify App:**
    *   Go to [Spotify Developer Dashboard](https://developer.spotify.com/dashboard/).
    *   Create an App.
    *   Add `https://<your-username>.github.io/spotify-popularity-playlist/web/index.html` (for GitHub Pages deployment) and `http://127.0.0.1:8000/web/index.html` (for local development) to the **Redirect URIs**.
    *   Copy the **Client ID**.

2.  **Supabase (Optional - for Public Index):**
    *   Create a free project at [Supabase](https://supabase.com).
    *   Create a table named `playlists` with columns:
        *   `id` (text, Primary Key)
        *   `artist_name` (text)
        *   `owner_id` (text)
        *   `url` (text)
        *   `snapshot_id` (text)
        *   `created_at` (timestamptz)
        *   `description` (text)
    *   Enable Row Level Security (RLS).
    *   Add Policy: "Enable read access for all users" (SELECT, Target role: anon).
    *   Add Policy: "Enable insert access for all users" (INSERT, Target role: anon).
    *   Copy the **Project URL** and **Anon / Public Key**.

3.  **Configuration:**
    *   Open `web/js/config.js`.
    *   Replace the placeholders with your keys.

## Deploy to GitHub Pages

1.  Commit your changes (including `web/js/config.js`).
2.  Go to your GitHub Repository -> Settings -> Pages.
3.  Source: `Deploy from a branch`.
4.  Branch: `main` (or master), folder: `/` (root).
5.  **Note:** Since the web files are in `web/`, you might need to access it via `.../spotify-popularity-playlist/web/index.html` OR move the contents of `web/` to `docs/` and configure GitHub Pages to serve from `docs/`.

## Running Locally

You need a simple HTTP server because ES Modules require CORS/MIME types handling.

```bash
python3 -m http.server 8000 --directory web
```

Then open `http://127.0.0.1:8000/index.html`.
