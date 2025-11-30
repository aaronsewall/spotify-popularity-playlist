import { CONFIG } from './config.js';

const SCOPES = 'playlist-modify-public user-read-private';

function generateRandomString(length) {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < length; i++) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
}

async function generateCodeChallenge(codeVerifier) {
    const encoder = new TextEncoder();
    const data = encoder.encode(codeVerifier);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    return btoa(String.fromCharCode(...new Uint8Array(digest)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

export class Auth {
    constructor() {
        this.accessToken = localStorage.getItem('spotify_access_token');
        this.expiry = localStorage.getItem('spotify_token_expiry');
    }

    isAuthenticated() {
        if (!this.accessToken || !this.expiry) return false;
        return new Date().getTime() < parseInt(this.expiry);
    }

    async login() {
        const codeVerifier = generateRandomString(128);
        const codeChallenge = await generateCodeChallenge(codeVerifier);
        const state = generateRandomString(16);

        localStorage.setItem('spotify_code_verifier', codeVerifier);
        localStorage.setItem('spotify_auth_state', state);

        const args = new URLSearchParams({
            response_type: 'code',
            client_id: CONFIG.spotifyClientId,
            scope: SCOPES,
            redirect_uri: CONFIG.spotifyRedirectUri,
            state: state,
            code_challenge_method: 'S256',
            code_challenge: codeChallenge
        });

        window.location.href = 'https://accounts.spotify.com/authorize?' + args;
    }

    async handleCallback() {
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        const state = urlParams.get('state');
        const error = urlParams.get('error');

        if (error) {
            console.error('Auth error:', error);
            return false;
        }

        if (!code) return false;

        // Verify state
        const storedState = localStorage.getItem('spotify_auth_state');
        if (state === null || state !== storedState) {
            console.error('State mismatch');
            return false;
        }

        const codeVerifier = localStorage.getItem('spotify_code_verifier');

        const body = new URLSearchParams({
            grant_type: 'authorization_code',
            code: code,
            redirect_uri: CONFIG.spotifyRedirectUri,
            client_id: CONFIG.spotifyClientId,
            code_verifier: codeVerifier
        });

        try {
            const response = await fetch('https://accounts.spotify.com/api/token', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: body
            });

            if (!response.ok) throw new Error('Token fetch failed');

            const data = await response.json();
            
            this.accessToken = data.access_token;
            const expiresIn = data.expires_in;
            this.expiry = new Date().getTime() + (expiresIn * 1000);

            localStorage.setItem('spotify_access_token', this.accessToken);
            localStorage.setItem('spotify_token_expiry', this.expiry);
            
            // Clean up URL
            window.history.replaceState({}, document.title, CONFIG.spotifyRedirectUri);
            
            return true;
        } catch (e) {
            console.error(e);
            return false;
        }
    }
    
    logout() {
        localStorage.removeItem('spotify_access_token');
        localStorage.removeItem('spotify_token_expiry');
        localStorage.removeItem('spotify_code_verifier');
        localStorage.removeItem('spotify_auth_state');
        window.location.reload();
    }
    
    getHeaders() {
        return {
            'Authorization': `Bearer ${this.accessToken}`
        };
    }
}
