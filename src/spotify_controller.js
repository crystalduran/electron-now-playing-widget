const { ipcRenderer } = require('electron');

const POLL_MS = 5000;
const PLAY_ICON = 'assets/play-svgrepo-com.svg';
const PAUSE_ICON = 'assets/pause-svgrepo-com.svg';

let accessToken = localStorage.getItem('spotify_access_token');
let tokenExpiration = Number(localStorage.getItem('spotify_token_expiration'));
let refreshToken = localStorage.getItem('spotify_refresh_token');
let isPlaying = false;

// last known position, so the progress bar can move between polls
let progressMs = 0;
let durationMs = 1;
let progressStamp = Date.now();

function saveTokens(tokens) {
    accessToken = tokens.access_token;
    // refresh a minute early so a request never goes out with a dying token
    tokenExpiration = Date.now() + (tokens.expires_in - 60) * 1000;
    localStorage.setItem('spotify_access_token', accessToken);
    localStorage.setItem('spotify_token_expiration', tokenExpiration);
    if (tokens.refresh_token) {
        refreshToken = tokens.refresh_token;
        localStorage.setItem('spotify_refresh_token', refreshToken);
    }
}

function clearTokens() {
    accessToken = null;
    refreshToken = null;
    localStorage.removeItem('spotify_access_token');
    localStorage.removeItem('spotify_token_expiration');
    localStorage.removeItem('spotify_refresh_token');
}

async function refreshAccessToken() {
    if (!refreshToken) return false;
    try {
        saveTokens(await ipcRenderer.invoke('spotify-refresh', refreshToken));
        return true;
    } catch (error) {
        console.warn('Could not refresh the Spotify session:', error);
        return false;
    }
}

async function login() {
    const button = document.getElementById('login-button');
    button.disabled = true;
    button.textContent = 'Waiting for Spotify...';
    try {
        saveTokens(await ipcRenderer.invoke('spotify-login'));
        startPlayer();
    } catch (error) {
        console.error('Spotify login failed:', error);
    } finally {
        button.disabled = false;
        button.textContent = 'Connect with Spotify';
    }
}

function showLogin() {
    document.getElementById('login-section').style.display = 'block';
    document.getElementById('player-section').style.display = 'none';
}

function showPlayer() {
    document.getElementById('login-section').style.display = 'none';
    document.getElementById('player-section').style.display = 'block';
}

// every call to the Web API goes through here: it refreshes the token when
// it expires and sends the user back to the login button when that fails
async function spotifyFetch(path, options = {}) {
    if (!accessToken || Date.now() >= tokenExpiration) {
        if (!(await refreshAccessToken())) {
            signOut();
            return null;
        }
    }
    const request = () => fetch(`https://api.spotify.com/v1/me/player${path}`, {
        ...options,
        headers: { Authorization: `Bearer ${accessToken}` }
    });
    let response = await request();
    if (response.status === 401 && await refreshAccessToken()) {
        response = await request();
    }
    if (response.status === 401) {
        signOut();
        return null;
    }
    return response;
}

function signOut() {
    console.warn('Spotify session expired. Please log in again.');
    clearInterval(pollingInterval);
    clearInterval(progressInterval);
    clearTokens();
    showLogin();
}

let pollingInterval;
let progressInterval;

function startPlayer() {
    showPlayer();
    fetchPlayerStatus();
}

function fetchPlayerStatus() {
    clearInterval(pollingInterval);
    clearInterval(progressInterval);
    updatePlayerStatus();
    pollingInterval = setInterval(updatePlayerStatus, POLL_MS);
    progressInterval = setInterval(renderProgress, 1000);
}

async function updatePlayerStatus() {
    try {
        const response = await spotifyFetch('');
        // 204 means nothing is playing on any device: there is no JSON to read
        if (!response || response.status === 204 || !response.ok) return;

        const data = await response.json();
        if (!data || !data.item) return;

        // actualizar el estado de isPlaying basado en la respuesta
        isPlaying = data.is_playing;

        // actualizar UI con los detalles de la canción actual
        updateTrackInfo('track-name', data.item.name);
        document.getElementById('artist-name').textContent = data.item.artists.map(artist => artist.name).join(', ');
        const albumArt = document.getElementById('album-art');
        const artUrl = data.item.album.images[0]?.url;
        // only touch the image when the song changes, so the colors are not recomputed every poll
        if (artUrl && albumArt.src !== artUrl) albumArt.src = artUrl;

        progressMs = data.progress_ms || 0;
        durationMs = data.item.duration_ms || 1;
        progressStamp = Date.now();
        renderProgress();

        document.getElementById('play-button-image').src = isPlaying ? PAUSE_ICON : PLAY_ICON;
    } catch (error) {
        console.error('Error fetching player status:', error);
    }
}

// moves the bar every second between polls instead of jumping every 5 seconds
function renderProgress() {
    const elapsed = isPlaying ? Date.now() - progressStamp : 0;
    const progress = Math.min(100, ((progressMs + elapsed) / durationMs) * 100);
    const progressBar = document.getElementById('progress');
    if (progressBar) {
        progressBar.style.width = `${progress}%`;
    }
}

function updateTrackInfo(elementId, text, maxLength = 17) {
    const element = document.getElementById(elementId);
    element.innerHTML = "";

    let span = document.createElement("span");
    span.textContent = text;

    if (text.length > maxLength) {
        element.appendChild(span);
    } else {
        element.textContent = text;
    }
}

async function togglePlay() {
    const endpoint = isPlaying ? 'pause' : 'play';
    const response = await spotifyFetch(`/${endpoint}`, { method: 'PUT' });

    if (response && response.ok) {
        // toggle el estado de isPlaying
        isPlaying = !isPlaying;
        progressMs += isPlaying ? 0 : Date.now() - progressStamp;
        progressStamp = Date.now();
        document.getElementById('play-button-image').src = isPlaying ? PAUSE_ICON : PLAY_ICON;
    } else if (response) {
        console.error('Error toggling play:', response.status);
    }
}

async function skip(direction) {
    const response = await spotifyFetch(`/${direction}`, { method: 'POST' });
    // show the new song right away instead of waiting for the next poll
    if (response && response.ok) setTimeout(updatePlayerStatus, 400);
}

const next = () => skip('next');
const previous = () => skip('previous');

document.getElementById('login-button').addEventListener('click', login);
document.getElementById('play-button').addEventListener('click', togglePlay);
document.getElementById('previous-button').addEventListener('click', previous);
document.getElementById('next-button').addEventListener('click', next);


document.getElementById('close-btn').addEventListener('click', () => {
  ipcRenderer.send('close-app'); // envía el evento al proceso principal
});

// keep the session between launches: go straight to the player when there is one
if (accessToken || refreshToken) {
    startPlayer();
}
