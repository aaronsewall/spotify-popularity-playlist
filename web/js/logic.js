// Basic fuzzy deduplication logic
// We can't easily import python's rapidfuzz, so we use a simplified JS approach
// We will use 'fuzzysort' if available globally, or a simple Levenshtein fallback

export function deduplicateAndSort(tracks, threshold = 90) {
    // 1. Sort by Popularity DESC
    // 2. Iterate and keep track of "seen" names
    // 3. If a track name is "close enough" to a seen name, skip it (since we already have the more popular version)
    
    // Sort first
    const sorted = [...tracks].sort((a, b) => b.popularity - a.popularity);
    
    const accepted = [];
    const seenNames = []; // We store the names to compare against

    for (const track of sorted) {
        // Normalize name: remove text in parens like (Remastered), (Live), etc for better matching
        // But wait, "Live" might be a different track we WANT? 
        // The python script used fuzz.token_set_ratio with 99 threshold.
        // That is VERY strict. It basically handles "The" vs "The " or minor typos.
        
        // Let's try a simple exact match on normalized string first.
        const name = track.name.toLowerCase().trim();
        
        // Check against seen names
        let isDuplicate = false;
        
        // Optimization: Exact match check
        if (seenNames.includes(name)) {
            isDuplicate = true;
        } else {
            // Fuzzy check
            // If we have many tracks, this O(N^2) check is slow. 
            // Python script does: process.extract(query=item["name"], choices=dupe_album_id_names_dict, scorer=scorer)
            // We can implement a basic token set ratio here if needed, or just rely on exact match for now to keep it fast in JS
            // The user said "newest version... trumps oldest" - actually "newest version of a playlist".
            // The python script deduplicates ALbums, not Tracks?
            // Wait. Read python code again.
            
            // Python:
            // artist_tracks_by_popularity = deduplicate_by_name_and_add_popularity(sorted_tracks, ...)
            // It dedups TRACKS.
            // It uses `fuzz.token_sort_ratio` with threshold 99.
            
            // Token Sort Ratio: "sorts the words in the strings and then calculates the fuzz.ratio"
            // e.g. "sandy beach" == "beach sandy"
            
            // We can emulate this:
            const tokenSort = (s) => s.toLowerCase().replace(/[^\w\s]/g, '').split(/\s+/).sort().join(' ');
            const normalized = tokenSort(track.name);
            
            // Check if we have seen this "token sorted" name
            if (seenNames.some(seen => tokenSort(seen) === normalized)) {
                isDuplicate = true;
            }
        }

        if (!isDuplicate) {
            accepted.push(track);
            seenNames.push(track.name);
        }
    }
    
    return accepted;
}
