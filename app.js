import { connect, connected, disconnect, finishLogin, getAlbum, searchAlbums } from "./spotify.js";

const featured = [
  ["Currents", "Tame Impala", "2015", "79dL7FLiJFOO0EoehUHQBv", "9/9b/Tame_Impala_-_Currents.png"],
  ["Discovery", "Daft Punk", "2001", "2noRn2Aes5aoNVsU6iWThc", "b/b7/DaftPunkDiscovery.jpg"],
  ["Rumours", "Fleetwood Mac", "1977", "1bt6q2SruMsBtcerNVtpZB", "f/fb/FMacRumours.PNG"],
  ["OK Computer", "Radiohead", "1997", "6dVIqQ8qmQ5GBnJ9shOYGE", "b/ba/Radioheadokcomputer.png"]
].map(([name, artist, year, id, file]) => ({
  name, artist, year, id, cover: "https://upload.wikimedia.org/wikipedia/en/" + file
}));

const el = id => document.getElementById(id);
const normalize = value => value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i");
let revision = 0;
let lastQuery = "";

function render(albums) {
  el("albums").replaceChildren(...albums.map(album => {
    const link = document.createElement("a");
    link.className = "album";
    link.href = "https://open.spotify.com/album/" + encodeURIComponent(album.id);
    link.target = "_blank";
    link.rel = "noopener";
    link.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      showDetail(album);
    };
    link.setAttribute("aria-label", album.name + ", " + album.artist + " — Spotify’da aç");
    const art = document.createElement("div");
    art.className = "art";
    const fallback = document.createElement("b");
    fallback.textContent = album.name[0];
    fallback.setAttribute("aria-hidden", "true");
    art.append(fallback);
    if (album.cover) {
      const image = new Image();
      image.alt = "";
      image.onerror = () => image.remove();
      image.src = album.cover;
      art.append(image);
    }
    const title = document.createElement("strong");
    title.textContent = album.name;
    const details = document.createElement("small");
    details.textContent = [album.artist, album.year].filter(Boolean).join(" · ");
    link.append(art, title, details);
    return link;
  }));
}

const clock = ms => Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");

async function showDetail(album) {
  const box = el("info");
  const title = document.createElement("h2");
  title.textContent = album.name;
  const sub = document.createElement("p");
  sub.textContent = [album.artist, album.year].filter(Boolean).join(" · ");
  const open = document.createElement("a");
  open.href = "https://open.spotify.com/album/" + encodeURIComponent(album.id);
  open.target = "_blank";
  open.rel = "noopener";
  open.textContent = "Spotify’da aç ↗";
  const note = document.createElement("p");
  const cover = new Image();
  cover.alt = "";
  cover.className = "cover";
  cover.onerror = () => cover.remove();
  if (album.cover) cover.src = album.cover;
  box.replaceChildren(cover, title, sub, note, open);
  el("detail").showModal();
  if (!connected()) { note.textContent = "Parça listesini görmek için Spotify’a bağlan."; return; }
  note.textContent = "Yükleniyor…";
  try {
    const data = await getAlbum(album.id);
    if (!el("detail").open || title.textContent !== album.name) return;
    const list = document.createElement("ol");
    list.append(...data.tracks.items.map(t => {
      const item = document.createElement("li");
      item.textContent = t.name + " — " + clock(t.duration_ms);
      return item;
    }));
    note.replaceWith(list);
  } catch (error) {
    note.textContent = error.message;
  }
}

function updateAccount() {
  el("account").textContent = connected() ? "Bağlantıyı kes" : "Spotify’a bağlan";
  el("query").placeholder = connected() ? "Spotify’da albüm veya sanatçı ara…" : "Seçkide albüm veya sanatçı ara…";
}

function showFeatured() {
  revision++;
  el("query").value = "";
  el("heading").textContent = "Keşfedilecek albümler";
  el("source").textContent = "EDİTÖR SEÇKİSİ";
  el("reset").hidden = true;
  el("more").hidden = true;
  el("status").textContent = "";
  render(featured);
}

let results = [];

function filters() {
  let from = +el("from").value || 0, to = +el("to").value || 0;
  if (from && to && from > to) [from, to] = [to, from];
  return { scope: el("scope").value, from, to, sort: el("sort").value };
}

function sortAlbums(albums) {
  const { sort } = filters();
  const year = a => +a.year || 0;
  const by = { new: (a, b) => year(b) - year(a), old: (a, b) => year(a) - year(b),
    name: (a, b) => a.name.localeCompare(b.name, "tr") }[sort];
  return by ? [...albums].sort(by) : albums;
}
const toAlbum = a => ({ id: a.id, name: a.name, artist: a.artists.map(artist => artist.name).join(", "),
  year: a.release_date?.slice(0, 4), cover: a.images?.[0]?.url });

async function search(more = false) {
  const query = more ? lastQuery : el("query").value.trim();
  if (!query) return showFeatured();
  const current = more ? revision : ++revision;
  const online = connected();
  lastQuery = query;
  el("more").hidden = true;
  if (!more) {
    results = [];
    el("heading").textContent = "“" + query + "” için sonuçlar";
    el("source").textContent = online ? "SPOTIFY KATALOĞU" : "EDİTÖR SEÇKİSİ";
    el("reset").hidden = false;
    render([]);
  }
  el("status").textContent = "Aranıyor…";
  try {
    let hasMore = false;
    const f = filters();
    if (online) {
      const text = query.replaceAll('"', "");
      const years = f.from || f.to ? " year:" + (f.from || 1900) + "-" + (f.to || new Date().getFullYear()) : "";
      const page = await searchAlbums((f.scope ? f.scope + ':"' + text + '"' : text) + years, results.length);
      if (revision !== current) return;
      results = results.concat(page.items.map(toAlbum));
      hasMore = page.more && page.items.length > 0;
    } else {
      const haystack = a => normalize(f.scope === "artist" ? a.artist : f.scope === "album" ? a.name : a.name + " " + a.artist);
      results = featured.filter(a => haystack(a).includes(normalize(query)) &&
        (!f.from || +a.year >= f.from) && (!f.to || +a.year <= f.to));
    }
    render(sortAlbums(results));
    el("more").hidden = !hasMore;
    el("status").textContent = results.length ? results.length + " albüm gösteriliyor." :
      online ? "Albüm bulunamadı. Başka bir sanatçı veya albüm adı dene." :
      "Seçkide eşleşme yok. Tüm katalogda aramak için Spotify’a bağlan.";
  } catch (error) {
    if (revision === current) {
      el("status").textContent = error.message;
      el("more").hidden = !more || !results.length; // retry stays possible after a failed page
    }
  } finally {
    updateAccount();
  }
}

el("search").onsubmit = event => { event.preventDefault(); search(); };
el("more").onclick = () => search(true);
el("filters").onchange = event => {
  if (event.target.id === "sort") return results.length && render(sortAlbums(results));
  if (el("query").value.trim()) search();
};
el("filters").onsubmit = event => event.preventDefault();
el("reset").onclick = () => { el("filters").reset(); showFeatured(); el("query").focus(); };
el("query").oninput = () => { if (!el("query").value) showFeatured(); };
el("account").onclick = () => {
  if (connected()) {
    disconnect();
    updateAccount();
    showFeatured();
    return;
  }
  el("redirect").textContent = location.origin + location.pathname;
  el("setup").showModal();
  el("client").focus();
};
el("login").onsubmit = async event => {
  event.preventDefault();
  sessionStorage.setItem("album-finder.query", el("query").value.trim());
  try {
    await connect(el("client").value.trim());
  } catch {
    el("setup").close();
    el("status").textContent = "Bağlantı başlatılamadı. Uygulamayı HTTPS veya 127.0.0.1 üzerinden aç.";
  }
};

showFeatured();
try {
  await finishLogin();
  const previous = sessionStorage.getItem("album-finder.query");
  if (previous && connected()) {
    el("query").value = previous;
    await search();
  }
} catch (error) {
  el("status").textContent = error.message;
} finally {
  sessionStorage.removeItem("album-finder.query");
  updateAccount();
}

