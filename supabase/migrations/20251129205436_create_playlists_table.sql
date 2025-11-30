-- This is an empty migration.

CREATE TABLE public.playlists (
    id text NOT NULL,
    artist_name text NULL,
    owner_id text NULL,
    url text NULL,
    snapshot_id text NULL,
    created_at timestamptz NULL DEFAULT now(),
    description text NULL,
    CONSTRAINT playlists_pkey PRIMARY KEY (id)
);

-- Set up Row Level Security (RLS)
ALTER TABLE public.playlists ENABLE ROW LEVEL SECURITY;

-- Policy: Allow anonymous users to read all playlists
CREATE POLICY "Allow anon read access"
ON public.playlists FOR SELECT
TO anon
USING (true);

-- Policy: Allow anonymous users to insert new playlists
CREATE POLICY "Allow anon insert access"
ON public.playlists FOR INSERT
TO anon
WITH CHECK (true);
