export class SpotifyClient {
    constructor(auth) {
        this.auth = auth;
        this.baseUrl = 'https://api.spotify.com/v1';
    }

    async _fetch(endpoint, options = {}) {
        if (!this.auth.isAuthenticated()) {
            throw new Error('Not authenticated');
        }
        const res = await fetch(`${this.baseUrl}${endpoint}`, {
            ...options,
            headers: {
                ...options.headers,
                ...this.auth.getHeaders()
            }
        });
        if (!res.ok) {
            if (res.status === 401) {
                this.auth.logout(); // Token expired
            }
            const err = await res.json();
            throw new Error(err.error.message || 'Spotify API Error');
        }
        return res.json();
    }

    async getCurrentUser() {
        return this._fetch('/me');
    }

    async searchArtist(name) {
        const data = await this._fetch(`/search?q=artist:${encodeURIComponent(name)}&type=artist&limit=10`);
        return data.artists.items;
    }

    async getArtistAlbums(artistId) {
        let items = [];
        let url = `/artists/${artistId}/albums?include_groups=album,single&limit=50`;
        
        while (url) {
            // Handle full URL in pagination or relative path
            const endpoint = url.startsWith(this.baseUrl) ? url.replace(this.baseUrl, '') : url;
            const data = await this._fetch(endpoint);
            items = items.concat(data.items);
            url = data.next;
        }
        return items;
    }

    async getAlbums(albumIds) {
        // Chunk into 20s
        const chunks = [];
        for (let i = 0; i < albumIds.length; i += 20) {
            chunks.push(albumIds.slice(i, i + 20));
        }

        let albums = [];
        for (const chunk of chunks) {
            const data = await this._fetch(`/albums?ids=${chunk.join(',')}`);
            albums = albums.concat(data.albums);
        }
        return albums;
    }

    async getTracks(trackIds) {
        // Chunk into 50s
        const chunks = [];
        for (let i = 0; i < trackIds.length; i += 50) {
            chunks.push(trackIds.slice(i, i + 50));
        }

        let tracks = [];
        for (const chunk of chunks) {
            const data = await this._fetch(`/tracks?ids=${chunk.join(',')}`);
            tracks = tracks.concat(data.tracks);
        }
        return tracks;
    }

    async createPlaylist(userId, name, description) {
        return this._fetch(`/users/${userId}/playlists`, {
            method: 'POST',
            body: JSON.stringify({
                name: name,
                description: description,
                public: true
            })
        });
    }

    async replacePlaylistTracks(playlistId, trackUris) {
        // Spotify API allows replacing tracks via PUT (limit 100)
        // If > 100, we must replace first 100 then add the rest.
        
        const chunks = [];
        for (let i = 0; i < trackUris.length; i += 100) {
            chunks.push(trackUris.slice(i, i + 100));
        }

        if (chunks.length === 0) {
             // Clear playlist if no tracks?
             return this._fetch(`/playlists/${playlistId}/tracks`, {
                method: 'PUT',
                body: JSON.stringify({ uris: [] })
            });
        }

        // 1. Replace first 100
        await this._fetch(`/playlists/${playlistId}/tracks`, {
            method: 'PUT',
            body: JSON.stringify({
                uris: chunks[0]
            })
        });

        // 2. Add the rest
        for (let i = 1; i < chunks.length; i++) {
            await this._fetch(`/playlists/${playlistId}/tracks`, {
                method: 'POST',
                body: JSON.stringify({
                    uris: chunks[i]
                })
            });
        }
    }

    async addTracksToPlaylist(playlistId, trackUris) {
        // Chunk into 100s
        const chunks = [];
        for (let i = 0; i < trackUris.length; i += 100) {
            chunks.push(trackUris.slice(i, i + 100));
        }

        for (const chunk of chunks) {
            await this._fetch(`/playlists/${playlistId}/tracks`, {
                method: 'POST',
                body: JSON.stringify({
                    uris: chunk
                })
            });
        }
    }
}
