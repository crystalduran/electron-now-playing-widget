// Spotify login with Authorization Code + PKCE.
//
// Spotify turned off the Implicit Grant flow (response_type=token) on
// 27 November 2025 and no longer accepts custom-scheme redirect URIs, so the
// widget now does what native apps are meant to do (RFC 8252): open the
// browser, catch the redirect on a loopback address (127.0.0.1), and swap the
// code for tokens with a PKCE verifier. No client secret is needed.
const http = require('http');
const crypto = require('crypto');

const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const SCOPES = ['user-read-playback-state', 'user-modify-playback-state'];
const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;

const base64url = (buffer) => buffer.toString('base64')
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function createPkcePair() {
  const verifier = base64url(crypto.randomBytes(64));
  const challenge = base64url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

function redirectUri(port) {
  return `http://127.0.0.1:${port}/callback`;
}

async function requestToken(body, tokenUrl = TOKEN_URL) {
  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `Token request failed (${response.status})`);
  }
  return data;
}

const page = (message) => `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Now Playing</title></head>` +
  `<body style="font-family: sans-serif; text-align: center; padding-top: 80px;"><h2>${message}</h2></body></html>`;

// Opens the Spotify consent page and resolves with
// { access_token, refresh_token, expires_in } once the user comes back.
function login({ clientId, port, openExternal, tokenUrl = TOKEN_URL, authorizeUrl = AUTHORIZE_URL }) {
  if (!clientId) {
    return Promise.reject(new Error('CLIENT_ID is missing. Add it to the .env file.'));
  }
  const { verifier, challenge } = createPkcePair();
  const state = base64url(crypto.randomBytes(16));
  const redirect = redirectUri(port);

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error, tokens) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      server.close();
      error ? reject(error) : resolve(tokens);
    };

    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, redirect);
      if (url.pathname !== '/callback') {
        res.writeHead(404).end();
        return;
      }
      const error = url.searchParams.get('error');
      const code = url.searchParams.get('code');
      if (error || !code || url.searchParams.get('state') !== state) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(page('Login cancelled. You can close this tab.'));
        finish(new Error(error || 'Invalid login response (state mismatch).'));
        return;
      }
      try {
        const tokens = await requestToken({
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirect,
          client_id: clientId,
          code_verifier: verifier
        }, tokenUrl);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(page('Connected to Spotify. You can close this tab and go back to the widget.'));
        finish(null, tokens);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(page('Could not finish the login. Check the widget and try again.'));
        finish(err);
      }
    });

    const timer = setTimeout(() => finish(new Error('Login timed out.')), LOGIN_TIMEOUT_MS);
    server.on('error', (err) => finish(err));
    server.listen(port, '127.0.0.1', () => {
      const params = new URLSearchParams({
        client_id: clientId,
        response_type: 'code',
        redirect_uri: redirect,
        scope: SCOPES.join(' '),
        state,
        code_challenge_method: 'S256',
        code_challenge: challenge
      });
      openExternal(`${authorizeUrl}?${params}`);
    });
  });
}

// Swaps a refresh token for a new access token. Spotify may also send a new
// refresh token; when it does not, the old one stays valid.
async function refresh({ clientId, refreshToken, tokenUrl = TOKEN_URL }) {
  const tokens = await requestToken({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId
  }, tokenUrl);
  if (!tokens.refresh_token) tokens.refresh_token = refreshToken;
  return tokens;
}

module.exports = { login, refresh, createPkcePair, redirectUri };
