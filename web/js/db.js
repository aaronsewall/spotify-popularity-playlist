import { CONFIG } from './config.js';

let supabase = null;

// Check if keys are configured (not empty and not the placeholder)
const isConfigured = CONFIG.supabaseUrl && 
                    CONFIG.supabaseUrl !== 'YOUR_SUPABASE_URL_HERE' && 
                    CONFIG.supabaseKey && 
                    CONFIG.supabaseKey !== 'YOUR_SUPABASE_ANON_KEY_HERE';

if (window.supabase && isConfigured) {
    supabase = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);
} else {
    console.log("⚠️ Supabase not configured. Using LocalStorage (Mock Mode) for playlist index.");
}

// --- Local Storage Helpers (Mock Implementation) ---
const LOCAL_KEY = 'spotify_pop_playlists_local_db';

function getLocalDB() {
    try {
        return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    } catch {
        return [];
    }
}

function saveLocalDB(data) {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(data));
}
// ----------------------------------------------------

export async function getPublicIndex(page = 0, limit = 10) {
    const from = page * limit;
    const to = from + limit - 1;

    // 1. Real DB
    if (supabase) {
        const { data, count, error } = await supabase
            .from('playlists')
            .select('*', { count: 'exact' })
            .order('created_at', { ascending: false })
            .range(from, to);
        
        if (error) {
            console.error('Supabase error:', error);
            return { data: [], count: 0 };
        }
        return { data, count };
    }

    // 2. Local Mock
    const allData = getLocalDB().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return {
        data: allData.slice(from, from + limit),
        count: allData.length
    };
}

export async function getUserPlaylists(userId, page = 0, limit = 10, searchQuery = '') {
    const from = page * limit;
    const to = from + limit - 1;

    if (supabase) {
        let query = supabase
            .from('playlists')
            .select('*', { count: 'exact' })
            .eq('owner_id', userId);
            
        if (searchQuery) {
            query = query.ilike('artist_name', `%${searchQuery}%`);
        }
        
        const { data, count, error } = await query
            .order('created_at', { ascending: false })
            .range(from, to);
        
        if (error) {
            console.error('Supabase error:', error);
            return { data: [], count: 0 };
        }
        return { data, count };
    }
    
    // Local Mock
    let allData = getLocalDB().filter(p => p.owner_id === userId);
    if (searchQuery) {
        const q = searchQuery.toLowerCase();
        allData = allData.filter(p => p.artist_name.toLowerCase().includes(q));
    }
    allData.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    
    return {
        data: allData.slice(from, from + limit),
        count: allData.length
    };
}

export async function deletePlaylist(id) {
    if (supabase) {
        const { error } = await supabase
            .from('playlists')
            .delete()
            .eq('id', id);
        if (error) console.error('Supabase delete error:', error);
        return;
    }
    
    // Local Mock
    const data = getLocalDB().filter(p => p.id !== id);
    saveLocalDB(data);
}

export async function findPlaylistsByArtist(artistName, page = 0, limit = 10) {
    // 1. Real DB
    const from = page * limit;
    const to = from + limit - 1;

    if (supabase) {
        const { data, count, error } = await supabase
            .from('playlists')
            .select('*', { count: 'exact' })
            .ilike('artist_name', `%${artistName}%`)
            .order('created_at', { ascending: false })
            .range(from, to);

        if (error) {
            console.error('Supabase search error:', error);
            return { data: [], count: 0 };
        }
        return { data, count };
    }

    // 2. Local Mock
    const data = getLocalDB();
    const query = artistName.toLowerCase();
    const filtered = data
        .filter(p => p.artist_name.toLowerCase().includes(query))
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        
    return {
        data: filtered.slice(from, from + limit),
        count: filtered.length
    };
}

export async function registerPlaylist(playlist, artistName, ownerId) {
    const payload = {
        id: playlist.id,
        artist_name: artistName,
        owner_id: ownerId,
        url: playlist.external_urls.spotify,
        snapshot_id: playlist.snapshot_id,
        created_at: new Date().toISOString(),
        description: playlist.description
    };

    // 1. Real DB
    if (supabase) {
        const { error } = await supabase
            .from('playlists')
            .upsert(payload, { onConflict: 'id' });

        if (error) console.error('Supabase error:', error);
        return;
    }

    // 2. Local Mock
    const data = getLocalDB();
    const existingIndex = data.findIndex(p => p.id === playlist.id);
    
    if (existingIndex >= 0) {
        data[existingIndex] = payload; // Update
    } else {
        data.push(payload); // Insert
    }
    
    saveLocalDB(data);
    console.log("Saved playlist to LocalStorage:", payload);
}

