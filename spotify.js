const authKey = "album-finder.auth";
const pendingKey = "album-finder.login";
const redirectUri = () => location.origin + location.pathname;

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function connect(clientId) {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(48)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(24)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const redirect = redirectUri();
  sessionStorage.setItem(pendingKey, JSON.stringify({ clientId, verifier, state, redirect }));
  const params = new URLSearchParams({
    client_id: clientId, response_type: "code", redirect_uri: redirect, state,
    code_challenge_method: "S256", code_challenge: base64url(new Uint8Array(digest))
  });
  location.assign("https://accounts.spotify.com/authorize?" + params);
}

async function requestToken(clientId, fields, oldRefresh = null) {
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST", body: new URLSearchParams({ client_id: clientId, ...fields })
  });
  if (!response.ok) {
    if (response.status === 400 || response.status === 401) disconnect();
    throw new Error("Spotify oturumu açılamadı. Bağlantını kontrol edip tekrar dene.");
  }
  const data = await response.json();
  const session = { clientId, access: data.access_token, refresh: data.refresh_token || oldRefresh,
    expires: Date.now() + data.expires_in * 1000 };
  sessionStorage.setItem(authKey, JSON.stringify(session));
  return session;
}

export async function finishLogin() {
  const params = new URLSearchParams(location.search);
  if (!params.has("code") && !params.has("error")) return;
  const pending = JSON.parse(sessionStorage.getItem(pendingKey));
  sessionStorage.removeItem(pendingKey);
  history.replaceState(null, "", location.pathname);
  if (!pending || params.get("state") !== pending.state) throw new Error("Giriş doğrulanamadı. Yeniden bağlan.");
  if (params.has("error")) throw new Error("Spotify bağlantısı tamamlanmadı.");
  await requestToken(pending.clientId, { grant_type: "authorization_code", code: params.get("code"),
    redirect_uri: pending.redirect, code_verifier: pending.verifier });
}

export function disconnect() {
  sessionStorage.removeItem(authKey);
  sessionStorage.removeItem(pendingKey);
}

export const connected = () => Boolean(sessionStorage.getItem(authKey));

async function api(path, params = {}) {
  let session = JSON.parse(sessionStorage.getItem(authKey));
  if (!session) throw new Error("Bu işlem için Spotify’a bağlan.");
  const refresh = () => requestToken(session.clientId, { grant_type: "refresh_token",
    refresh_token: session.refresh }, session.refresh);
  if (Date.now() + 30000 >= session.expires) session = await refresh();
  const get = () => fetch("https://api.spotify.com/v1/" + path + "?" + new URLSearchParams(params),
    { headers: { Authorization: "Bearer " + session.access } });
  let response = await get();
  if (response.status === 401) {
    session = await refresh();
    response = await get();
  }
  if (response.status === 403) throw new Error("Bu hesabın uygulamaya erişimini Spotify Developer Dashboard üzerinden kontrol et.");
  if (response.status === 429) throw new Error("Spotify sınırına ulaşıldı. Biraz sonra tekrar dene.");
  if (!response.ok) throw new Error("Spotify isteği tamamlanamadı. Tekrar dene.");
  return response.json();
}

export async function searchAlbums(query, offset = 0) {
  const { albums } = await api("search", { q: query, type: "album", limit: "10", offset: String(offset) });
  return { items: albums.items.filter(Boolean), more: Boolean(albums.next) };
}

export const getAlbum = id => api("albums/" + encodeURIComponent(id));
