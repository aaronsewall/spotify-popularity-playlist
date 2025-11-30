import { Auth } from './auth.js';
import { SpotifyClient } from './spotify.js';
import { deduplicateAndSort } from './logic.js';
import { getPublicIndex, registerPlaylist, findPlaylistsByArtist, getUserPlaylists, deletePlaylist } from './db.js';

const auth = new Auth();
const spotify = new SpotifyClient(auth);

const app = document.getElementById('app');

// State
let indexPage = 0;
let indexLimit = 10;
let indexQuery = '';

let minePage = 0;
let mineLimit = 10;
let mineQuery = '';

let currentUser = null;
let searchDebounceTimer = null;

async function render() {
    // Handle OAuth Callback
    if (window.location.search.includes('code=')) {
        const success = await auth.handleCallback();
        if (success) {
            window.location.href = window.location.pathname; // Clear query params
            return;
        }
    }

    // Base Layout
    if (!auth.isAuthenticated()) {
        app.innerHTML = `
            <div class="text-center py-5">
                <h1>Create Your Own Popularity Playlists</h1>
                <p class="lead">Log in with Spotify to generate playlists.</p>
                <button id="login-btn" class="btn btn-primary btn-lg">Log in with Spotify</button>
                <div class="mt-5 text-start" id="public-index-container"></div>
            </div>
        `;
        document.getElementById('login-btn').addEventListener('click', () => auth.login());
        await renderIndex();
        return;
    }

    // Logged In View
    currentUser = await spotify.getCurrentUser();
    
    // Fetch stats for profile card
    let myTotal = 0;
    let publicTotal = 0;
    try {
        const [myRes, pubRes] = await Promise.all([
            getUserPlaylists(currentUser.id, 0, 1), // limit 1 just to get count
            getPublicIndex(0, 1)
        ]);
        myTotal = myRes.count || 0;
        publicTotal = pubRes.count || 0;
    } catch (e) {
        console.error("Error fetching stats", e);
    }

    app.innerHTML = `
        <div class="row">
            <!-- User Profile / Stats Card - Mobile Order 1 -->
            <div class="col-12 col-md-5 mb-4 order-1">
                <div class="card">
                    <div class="card-header d-flex justify-content-between align-items-center">
                        <span>Logged in as <strong>${currentUser.display_name}</strong></span>
                        <button id="logout-btn" class="btn btn-sm btn-outline-danger">Log out</button>
                    </div>
                    <div class="card-body">
                        <div class="row text-center">
                            <div class="col">
                                <h4 class="mb-0">${myTotal}</h4>
                                <small class="text-muted">My Playlists</small>
                            </div>
                            <div class="col border-start border-secondary">
                                <h4 class="mb-0">${publicTotal}</h4>
                                <small class="text-muted">Community Total</small>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Generate Playlist Card - Mobile Order 2 -->
            <div class="col-12 col-md-7 mb-4 order-2">
                <div class="card">
                    <div class="card-body">
                        <h5 class="card-title">Generate Playlist</h5>
                        <div class="input-group mb-3">
                            <input type="text" id="artist-input" class="form-control" placeholder="Enter Artist Name (e.g. The Beatles)">
                            <button class="btn btn-primary" id="search-btn">Search</button>
                        </div>
                        <div id="search-results" class="list-group mb-3"></div>
                        <div id="status-area"></div>
                    </div>
                </div>
            </div>

            <!-- My Playlists Card - Mobile Order 3 -->
            <div class="col-12 col-md-5 mb-4 order-3">
                <div id="my-playlists-container"></div>
            </div>

            <!-- Public Index Card - Mobile Order 4 -->
            <div class="col-12 col-md-7 mb-4 order-4">
                <div id="public-index-container"></div>
            </div>
        </div>
    `;

    document.getElementById('logout-btn').addEventListener('click', () => auth.logout());
    document.getElementById('search-btn').addEventListener('click', handleSearch);
    document.getElementById('artist-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearch();
    });
    
    // Initial Renders
    await Promise.all([
        renderIndex(),
        renderMyPlaylists()
    ]);
}

// --- Shared Renderer ---
function renderPlaylistList({ containerId, title, playlists, total, page, limit, query, onPageChange, onLimitChange, onSearch, isMyList }) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const hasPrev = page > 0;
    const hasNext = (page + 1) * limit < total;

    // Unique IDs for controls based on containerId
    const limitId = `${containerId}-limit`;
    const searchId = `${containerId}-search`;
    const searchBtnId = `${containerId}-search-btn`;
    const prevId = `${containerId}-prev`;
    const nextId = `${containerId}-next`;

    container.innerHTML = `
        <div class="card mb-4">
            <div class="card-header">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <span class="fw-bold">${title}</span>
                    <select class="form-select form-select-sm" style="width:auto;" id="${limitId}">
                        <option value="10" ${limit == 10 ? 'selected' : ''}>10</option>
                        <option value="25" ${limit == 25 ? 'selected' : ''}>25</option>
                        <option value="50" ${limit == 50 ? 'selected' : ''}>50</option>
                    </select>
                </div>
                <div class="input-group input-group-sm">
                    <input type="text" class="form-control" placeholder="Search playlists..." value="${query}" id="${searchId}">
                    ${query ? `<button class="btn btn-outline-secondary" onclick="window.clearListSearch('${containerId}')">Clear</button>` : ''}
                </div>
            </div>
            <ul class="list-group list-group-flush">
                ${playlists.length ? playlists.map(p => {
                    const date = new Date(p.created_at).toLocaleDateString();
                    const btnClass = `status-btn-${p.id}`;
                    
                    // Buttons
                    const buttons = [];
                    buttons.push(`<a href="${p.url}" target="_blank" class="btn btn-sm btn-success py-0" style="font-size: 0.75rem; min-width: 70px;"><i class="bi bi-spotify"></i> Open</a>`);
                    buttons.push(`<button class="btn btn-sm btn-outline-secondary py-0 ${btnClass}" onclick="window.checkPlaylistStatus('${p.id}')" style="font-size: 0.75rem;"><i class="bi bi-activity"></i> Check</button>`);
                    
                    if (auth.isAuthenticated()) {
                        buttons.push(`<button class="btn btn-sm btn-outline-primary py-0" style="font-size: 0.75rem;" onclick="window.triggerUpdate('${p.artist_name}', '${p.id}', '${p.owner_id}')">Update</button>`);
                    }

                    const ownerDisplay = isMyList ? currentUser.display_name : p.owner_id;

                    return `
                    <li class="list-group-item d-flex justify-content-between align-items-center">
                        <div style="overflow: hidden; padding-right: 10px;">
                            <div class="fw-bold text-truncate">${p.artist_name}</div>
                            <div class="small text-muted text-truncate">
                                ${date} • ${ownerDisplay}
                            </div>
                        </div>
                        <div class="d-flex flex-column gap-1 align-items-end" style="min-width: 80px;">
                            ${buttons.join('')}
                        </div>
                    </li>
                `}).join('') : '<li class="list-group-item text-muted text-center py-3">No playlists found.</li>'}
            </ul>
            <div class="card-footer d-flex justify-content-between align-items-center">
                <button class="btn btn-sm btn-outline-primary" ${!hasPrev ? 'disabled' : ''} id="${prevId}">Prev</button>
                <span class="small text-muted">Page ${page + 1}</span>
                <button class="btn btn-sm btn-outline-primary" ${!hasNext ? 'disabled' : ''} id="${nextId}">Next</button>
            </div>
        </div>
    `;

    // Event Binding
    document.getElementById(limitId).addEventListener('change', (e) => onLimitChange(parseInt(e.target.value)));
    document.getElementById(prevId).addEventListener('click', () => onPageChange(page - 1));
    document.getElementById(nextId).addEventListener('click', () => onPageChange(page + 1));
    
    const searchInput = document.getElementById(searchId);
    searchInput.addEventListener('input', (e) => {
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
            onSearch(e.target.value);
        }, 300);
    });
    
    if (document.activeElement && document.activeElement.id === searchId) {
        searchInput.focus();
        const val = searchInput.value; 
        searchInput.value = ''; 
        searchInput.value = val; 
    } else if (query && document.activeElement.tagName !== 'INPUT') {
         setTimeout(() => {
             const el = document.getElementById(searchId);
             if (el) {
                 el.focus();
                 el.setSelectionRange(el.value.length, el.value.length);
             }
         }, 0);
    }
}

// --- Index Logic ---
async function renderIndex() {
    let playlists = [];
    let total = 0;

    if (indexQuery) {
        // Search Public
        const res = await findPlaylistsByArtist(indexQuery, indexPage, indexLimit);
        playlists = res.data;
        total = res.count;
    } else {
        // Browse Public
        const res = await getPublicIndex(indexPage, indexLimit);
        playlists = res.data;
        total = res.count;
    }

    // Client-side dedup only if BROWSING
    if (!indexQuery) {
        const seenArtists = new Set();
        const unique = [];
        for (const p of playlists) {
            if (!seenArtists.has(p.artist_name)) {
                seenArtists.add(p.artist_name);
                unique.push(p);
            }
        }
        playlists = unique;
    }

    renderPlaylistList({
        containerId: 'public-index-container',
        title: 'Public Index',
        playlists,
        total,
        page: indexPage,
        limit: indexLimit,
        query: indexQuery,
        isMyList: false,
        onPageChange: (p) => { indexPage = p; renderIndex(); },
        onLimitChange: (l) => { indexLimit = l; indexPage = 0; renderIndex(); },
        onSearch: (q) => { indexQuery = q; indexPage = 0; renderIndex(); }
    });
}

// --- My Playlists Logic ---
async function renderMyPlaylists() {
    if (!currentUser) return;

    const { data, count } = await getUserPlaylists(currentUser.id, minePage, mineLimit, mineQuery);

    renderPlaylistList({
        containerId: 'my-playlists-container',
        title: 'My Playlists',
        playlists: data || [],
        total: count || 0,
        page: minePage,
        limit: mineLimit,
        query: mineQuery,
        isMyList: true,
        onPageChange: (p) => { minePage = p; renderMyPlaylists(); },
        onLimitChange: (l) => { mineLimit = l; minePage = 0; renderMyPlaylists(); },
        onSearch: (q) => { mineQuery = q; minePage = 0; renderMyPlaylists(); }
    });
}

// --- Global Helpers ---
window.clearListSearch = (containerId) => {
    if (containerId === 'public-index-container') {
        indexQuery = '';
        indexPage = 0;
        renderIndex();
    } else {
        mineQuery = '';
        minePage = 0;
        renderMyPlaylists();
    }
};

window.triggerUpdate = async (artistName, playlistId, ownerId) => {
    const status = document.getElementById('status-area');
    status.innerHTML = `<div class="alert alert-info"><div class="spinner-border spinner-border-sm me-2"></div> Fetching playlist details...</div>`;
    
    // Populate input for visibility
    const input = document.getElementById('artist-input');
    if (input) {
        input.value = artistName;
        input.scrollIntoView({ behavior: 'smooth' });
    }

    try {
        // 1. Get Playlist details to find the Artist ID
        // We could use the 'tracks' href from the DB object if we had it, but fetching the playlist is safest.
        const playlist = await spotify._fetch(`/playlists/${playlistId}`);
        
        if (!playlist || !playlist.tracks || !playlist.tracks.items || playlist.tracks.items.length === 0) {
            throw new Error("Playlist is empty or not found. Cannot determine artist.");
        }

        // 2. Extract Artist from the first track
        // Note: A 'Popularity Playlist' might have multiple artists if it's a collab, 
        // but usually it's dominated by the target artist.
        // We check the first track's artists.
        const firstTrack = playlist.tracks.items[0].track;
        if (!firstTrack) throw new Error("Track data missing.");

        // We look for an artist that matches the 'artistName' we have stored to be safe,
        // OR just take the primary artist.
        // Let's find the artist in the track that matches our target name loosely, or default to first.
        const artist = firstTrack.artists.find(a => a.name.toLowerCase() === artistName.toLowerCase()) || firstTrack.artists[0];

        if (!artist) throw new Error("Artist details not found in playlist.");

        status.innerHTML = `<div class="alert alert-info">Identified <strong>${artist.name}</strong>. Generating update...</div>`;
        
        // 3. Trigger Generation
        // We pass the artist object. generatePlaylist needs { id, name }.
        await generatePlaylist(artist);

    } catch (e) {
        console.error(e);
        status.innerHTML = `<div class="alert alert-warning">Could not auto-detect artist from playlist (${e.message}). Falling back to search.</div>`;
        // Fallback to search
        await handleSearch(); 
    }
};

window.checkPlaylistStatus = async (playlistId) => {
    // Find ALL buttons for this playlist ID (in both Public and Mine lists)
    const buttons = document.querySelectorAll(`.status-btn-${playlistId}`);
    
    buttons.forEach(btn => {
        btn.innerHTML = '<div class="spinner-border spinner-border-sm"></div>';
        btn.disabled = true;
    });

    try {
        await spotify._fetch(`/playlists/${playlistId}`);
        
        buttons.forEach(btn => {
            btn.className = 'btn btn-sm btn-success py-0'; // Remove outline, make solid green
            btn.innerHTML = '<i class="bi bi-check-lg"></i> Online';
            btn.style.fontSize = '0.75rem';
            btn.title = "Playlist is active on Spotify";
        });
    } catch (e) {
        const is404 = e.message.includes("404") || e.message.includes("Not Found");
        
        buttons.forEach(btn => {
            if (is404) {
                btn.className = 'btn btn-sm btn-danger py-0';
                btn.innerHTML = '<i class="bi bi-trash"></i> Deleted';
                btn.title = "Playlist missing on Spotify. Click to remove.";
                btn.style.fontSize = '0.75rem';
                btn.disabled = false;
                btn.onclick = async () => {
                    if (confirm("Remove this deleted playlist from the database?")) {
                        await deletePlaylist(playlistId);
                        await renderMyPlaylists();
                        await renderIndex();
                    }
                };
            } else {
                btn.className = 'btn btn-sm btn-warning py-0';
                btn.innerHTML = 'Error';
                btn.disabled = false;
                alert("Error checking status: " + e.message);
            }
        });
    }
};

async function handleSearch() {
    const query = document.getElementById('artist-input').value;
    if (!query) return;
    
    // Optional: Auto-filter public index
    indexQuery = query;
    indexPage = 0;
    renderIndex();

    const resultsContainer = document.getElementById('search-results');
    resultsContainer.innerHTML = '<div class="text-center p-3"><div class="spinner-border text-success" role="status"></div></div>';

    try {
        const artists = await spotify.searchArtist(query);
        resultsContainer.innerHTML = '';
        
        if (artists.length === 0) {
            resultsContainer.innerHTML = '<div class="p-3">No artists found.</div>';
            return;
        }

        const genHeader = document.createElement('h6');
        genHeader.className = 'text-muted border-bottom pb-2 mt-2';
        genHeader.innerText = 'Generate New Playlist';
        resultsContainer.appendChild(genHeader);

        const artistList = document.createElement('div');
        artistList.className = 'list-group';

        artists.forEach(artist => {
            const item = document.createElement('button');
            item.className = 'list-group-item list-group-item-action d-flex align-items-center';
            const followers = artist.followers.total.toLocaleString();
            item.innerHTML = `
                ${artist.images[2] ? `<img src="${artist.images[2].url}" width="50" height="50" class="rounded me-3">` : '<div style="width:50px;height:50px;" class="bg-secondary rounded me-3 d-flex align-items-center justify-content-center"><i class="bi bi-music-note-beamed"></i></div>'}
                <div class="flex-grow-1">
                    <div class="d-flex justify-content-between align-items-center">
                        <span class="fw-bold">${artist.name}</span>
                        <span class="badge bg-dark border border-secondary" title="Popularity Score">Pop: ${artist.popularity}%</span>
                    </div>
                    <div class="small text-muted">
                        ${followers} followers
                    </div>
                </div>
            `;
            item.onclick = () => generatePlaylist(artist);
            artistList.appendChild(item);
        });
        resultsContainer.appendChild(artistList);

    } catch (e) {
        resultsContainer.innerHTML = `<div class="text-danger p-3">Error: ${e.message}</div>`;
    }
}

async function generatePlaylist(artist) {
    const status = document.getElementById('status-area');
    const updateStatus = (msg) => status.innerHTML = `<div class="alert alert-info">${msg}</div>`;
    
    try {
        // Check for existing playlist by this artist owned by user.
        // We must use search query to find it if it's not on the first page.
        const result = await getUserPlaylists(currentUser.id, 0, 1, artist.name);
        const myPlaylists = Array.isArray(result) ? result : (result.data || []);
        
        // Precise match check (in case search is fuzzy)
        const oldPlaylist = myPlaylists.find(p => p.artist_name.toLowerCase() === artist.name.toLowerCase()); 

        updateStatus(`Fetching albums for ${artist.name}...`);
        const albums = await spotify.getArtistAlbums(artist.id);
        
        updateStatus(`Fetching tracks for ${albums.length} albums...`);
        const albumIds = albums.map(a => a.id);
        const uniqueAlbumIds = [...new Set(albumIds)];
        const fullAlbums = await spotify.getAlbums(uniqueAlbumIds);
        
        let trackIds = [];
        fullAlbums.forEach(album => {
            album.tracks.items.forEach(track => {
                if (track.artists.some(a => a.id === artist.id)) {
                    trackIds.push(track.id);
                }
            });
        });
        
        const uniqueTrackIds = [...new Set(trackIds)];
        updateStatus(`Fetching popularity for ${uniqueTrackIds.length} tracks...`);
        const fullTracks = await spotify.getTracks(uniqueTrackIds);
        
        updateStatus(`Deduplicating and sorting...`);
        const finalTracks = deduplicateAndSort(fullTracks);
        const finalUris = finalTracks.map(t => t.uri);
        
        const playlistName = `${artist.name} by Popularity`;
        const description = `Top tracks for ${artist.name} sorted by popularity. Generated by Spotify Popularity Playlist App. Logic Hash: ${Date.now()}`; 
        
        let playlistId;
        let playlistUrl;
        
        if (oldPlaylist) {
            updateStatus(`Updating existing playlist...`);
            // Reuse existing playlist ID (Updates in place)
            playlistId = oldPlaylist.id;
            playlistUrl = oldPlaylist.url;
            
            await spotify.replacePlaylistTracks(playlistId, finalUris);
        } else {
            updateStatus(`Creating playlist...`);
            const playlist = await spotify.createPlaylist(currentUser.id, playlistName, description);
            playlistId = playlist.id;
            playlistUrl = playlist.external_urls.spotify;
            
            await spotify.addTracksToPlaylist(playlistId, finalUris);
        }
        
        // Register in Index
        const playlistObj = {
            id: playlistId,
            external_urls: { spotify: playlistUrl },
            snapshot_id: Date.now().toString(),
            description: description
        };
        
        await registerPlaylist(playlistObj, artist.name, currentUser.id);
        
        status.innerHTML = `
            <div class="alert alert-success">
                <strong>Success!</strong> Playlist ${oldPlaylist ? 'updated' : 'created'}: <a href="${playlistUrl}" target="_blank" class="alert-link">${playlistName}</a>
                <br>
                Check your Spotify library.
            </div>
        `;
        
        // Refresh all views
        renderIndex();
        renderMyPlaylists();

    } catch (e) {
        status.innerHTML = `<div class="alert alert-danger">Error: ${e.message}</div>`;
        console.error(e);
    }
}

// Start
render();