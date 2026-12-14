// API Configuration - reads backend port from app.json
(function() {
  // Load API configuration from app.json synchronously
  try {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', './config/app.json', false); // synchronous
    xhr.send();
    if (xhr.status === 200) {
      const config = JSON.parse(xhr.responseText);
      console.log('Loaded config:', config);
      if (config.ports && config.ports.backend) {
        window.API_BASE_URL = `http://localhost:${config.ports.backend}`;
        console.log('Set API_BASE_URL to:', window.API_BASE_URL);
      } else {
        throw new Error('Backend port not found in configuration');
      }
    } else {
      throw new Error(`Failed to load config: HTTP ${xhr.status}`);
    }
  } catch (error) {
    console.error('CRITICAL: Cannot load app.json configuration:', error);
    // Redirect to error page instead of using defaults
    window.location.href = `./config-error.html?error=${encodeURIComponent(error.message)}`;
    return;
  }
})();

// Every request to the backend gets the two headers the server checks:
//   Authorization: Bearer <sessionId>  when logged in (session-protected routes)
//   X-CSRF-Token: <token>              on POST/PUT/PATCH/DELETE (CSRF check)
// Done once here, for every fetch() on every page, instead of in each call. A request refused
// because its CSRF token is unknown or expired (for example after a server restart) gets a fresh
// token and is retried once.
(function() {
  if (!window.API_BASE_URL || window.__aipsFetchWrapped) return;
  window.__aipsFetchWrapped = true;

  const API = window.API_BASE_URL;
  const nativeFetch = window.fetch.bind(window);
  const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  const TOKEN_LIFETIME_MS = 55 * 60 * 1000; // server tokens last 60 minutes

  let csrfToken = null;
  let csrfTokenAt = 0;
  let csrfPending = null;

  async function getCsrfToken(forceNew) {
    if (!forceNew && csrfToken && Date.now() - csrfTokenAt < TOKEN_LIFETIME_MS) return csrfToken;
    if (!csrfPending) {
      csrfPending = (async () => {
        const response = await nativeFetch(`${API}/api/csrf-token`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Could not get a CSRF token (HTTP ${response.status})`);
        const data = await response.json();
        csrfToken = data.csrfToken;
        csrfTokenAt = Date.now();
        return csrfToken;
      })().finally(() => { csrfPending = null; });
    }
    return csrfPending;
  }

  function urlOf(input) {
    if (typeof input === 'string') return input;
    if (input instanceof URL) return input.href;
    return null; // Request objects are passed through unchanged
  }

  async function send(input, init, forceNewToken) {
    const headers = new Headers(init.headers || {});
    const sessionId = localStorage.getItem('sessionId');
    if (sessionId && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${sessionId}`);
    const method = String(init.method || 'GET').toUpperCase();
    if (STATE_CHANGING.has(method)) headers.set('X-CSRF-Token', await getCsrfToken(forceNewToken));
    return nativeFetch(input, { ...init, headers });
  }

  window.fetch = async function(input, init = {}) {
    const url = urlOf(input);
    if (!url || !url.startsWith(API + '/api/') || url.startsWith(API + '/api/csrf-token')) {
      return nativeFetch(input, init);
    }
    const response = await send(input, init, false);
    const method = String(init.method || 'GET').toUpperCase();
    if (response.status === 403 && STATE_CHANGING.has(method) && !(init.body instanceof ReadableStream)) {
      const body = await response.clone().json().catch(() => null);
      if (body && typeof body.error === 'string' && body.error.startsWith('CSRF token')) {
        return send(input, init, true);
      }
    }
    return response;
  };
})();
