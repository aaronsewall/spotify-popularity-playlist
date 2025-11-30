-- 1. Create the Playlists Table
CREATE TABLE IF NOT EXISTS public.playlists (
    id text NOT NULL,
    artist_name text NULL,
    owner_id text NULL,
    url text NULL,
    snapshot_id text NULL,
    created_at timestamptz NULL DEFAULT now(),
    description text NULL,
    CONSTRAINT playlists_pkey PRIMARY KEY (id)
);

-- 2. Enable Row Level Security (RLS)
ALTER TABLE public.playlists ENABLE ROW LEVEL SECURITY;

-- 3. Create Policies
-- Allow anonymous users to READ all playlists (Public Index)
CREATE POLICY "Allow anon read access"
ON public.playlists FOR SELECT
TO anon
USING (true);

-- Allow anonymous users to INSERT new playlists (Generation)
CREATE POLICY "Allow anon insert access"
ON public.playlists FOR INSERT
TO anon
WITH CHECK (true);

-- Allow anonymous users to UPDATE playlists (Re-generation/Updates)
CREATE POLICY "Allow anon update access"
ON public.playlists FOR UPDATE
TO anon
USING (true)
WITH CHECK (true);

-- Allow anonymous users to DELETE playlists (Clean up dead links)
CREATE POLICY "Allow anon delete access"
ON public.playlists FOR DELETE
TO anon
USING (true);
