-- Policy: Allow anonymous users to update playlists
-- This is required for the upsert logic to work on existing rows.
CREATE POLICY "Allow anon update access"
ON public.playlists FOR UPDATE
TO anon
USING (true)
WITH CHECK (true);
