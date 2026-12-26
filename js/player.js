// Thanh "Nghe cả bài": một mp3 cho cả bài giảng + file thời điểm để tô sáng khối đang đọc.
const KEY = "english10.audio";
let mem = { pos: {}, rate: 1 };
try { mem = { ...mem, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* bỏ qua dữ liệu hỏng */ }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* chế độ ẩn danh */ } };

const RATES = [1, 1.25, 0.8];
const audio = new Audio();
audio.preload = "none";
let cur = null; // bài đang mở: { id, info, cards, bar, ... }
let touched = 0; // lúc người dùng tự cuộn lần cuối -> tạm không cuộn hộ
for (const ev of ["touchmove", "wheel"]) addEventListener(ev, () => { touched = Date.now(); }, { passive: true });

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const now = () => (cur.pending ?? audio.currentTime);
const blockAt = (t) => cur.info.blocks.reduce((k, b, i) => (t >= b.start - 0.05 ? i : k), 0);

function seek(t) {
  t = Math.max(0, Math.min(cur.info.duration - 0.2, t));
  // chưa tải gì thì nhớ lại, nhảy tới khi có metadata
  if (audio.readyState === 0) cur.pending = t;
  else audio.currentTime = t;
  cur.bar.querySelector(".p-end").hidden = true;
  paint(true);
}

function play() {
  if (!cur) return;
  cur.onPlay();
  audio.playbackRate = audio.defaultPlaybackRate = mem.rate;
  if (audio.readyState === 0) audio.load();
  audio.play().catch(() => paint());
  session();
}
const toggle = () => (audio.paused ? play() : audio.pause());
export const pause = () => audio.pause();

function paint(follow) {
  if (!cur) return;
  const t = now(), playing = !audio.paused, i = blockAt(t);
  const { bar, info } = cur;
  bar.querySelector(".p-play").textContent = playing ? "⏸ Tạm dừng" : audio.ended ? "🔁 Nghe lại" : t > 1 ? "▶ Nghe tiếp" : "▶ Nghe cả bài";
  bar.querySelector(".p-time").textContent = `${clock(t)} / ${clock(info.duration)}`;
  bar.querySelector(".p-now").textContent = t > 0 || playing ? `🎧 Đang đọc: ${info.blocks[i].label}` : "🎧 Nghe cả bài, chạm vào khối để nhảy tới";
  if (!cur.dragging) bar.querySelector(".p-range").value = t;
  if (!(t > 0 || playing)) return;
  const card = cur.cards[info.blocks[i].i];
  const changed = !card.classList.contains("reading");
  if (changed) {
    Object.values(cur.cards).forEach((c) => c.classList.remove("reading"));
    card.classList.add("reading");
  }
  if ((follow || (changed && playing)) && document.visibilityState === "visible" && (follow || Date.now() - touched > 4000))
    card.scrollIntoView({ behavior: "smooth", block: "start" });
}

function session() {
  if (!("mediaSession" in navigator) || !cur) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: cur.title, artist: "Mèo Bơ dạy Anh 10", album: "Bài giảng",
    artwork: cur.image ? [{ src: new URL(cur.image, location.href).href, sizes: "800x600", type: "image/jpeg" }] : [],
  });
  const set = (name, fn) => { try { navigator.mediaSession.setActionHandler(name, fn); } catch { /* máy không hỗ trợ nút này */ } };
  set("play", play);
  set("pause", pause);
  set("seekbackward", (d) => seek(now() - (d.seekOffset || 10)));
  set("seekforward", (d) => seek(now() + (d.seekOffset || 10)));
  set("seekto", (d) => seek(d.seekTime));
}
function position() {
  if (!cur || !audio.duration) return;
  try { navigator.mediaSession?.setPositionState({ duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: audio.playbackRate }); } catch { /* không sao */ }
}
function remember() {
  if (!cur || cur.pending != null || !audio.readyState) return;
  const t = audio.currentTime;
  if (t > 3 && t < cur.info.duration - 3) mem.pos[cur.id] = Math.round(t); else delete mem.pos[cur.id];
  persist();
}

let saved = 0;
audio.addEventListener("loadedmetadata", () => {
  if (cur?.pending != null) { audio.currentTime = cur.pending; cur.pending = null; }
  position();
});
audio.addEventListener("timeupdate", () => { paint(); if (Date.now() - saved > 3000) { saved = Date.now(); remember(); } });
audio.addEventListener("play", () => { if (cur) { cur.bar.querySelector(".p-end").hidden = true; touched = 0; paint(true); } });
audio.addEventListener("pause", () => { remember(); paint(); });
audio.addEventListener("seeked", () => { position(); paint(); });
audio.addEventListener("ratechange", position);
audio.addEventListener("ended", () => {
  if (!cur) return;
  delete mem.pos[cur.id]; persist();
  cur.bar.querySelector(".p-end").hidden = false;
  cur.onEnd();
});
document.addEventListener("visibilitychange", () => (document.visibilityState === "visible" ? paint(true) : remember()));
addEventListener("pagehide", remember);

export function unmount() {
  if (!cur) return;
  remember();
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  cur.bar.remove();
  cur = null;
  document.body.classList.remove("has-player");
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
}

export function clearPositions() { mem.pos = {}; persist(); }

// cards: { chỉ số khối trong bài -> phần tử }, end: [{ href, label }] gợi ý khi nghe xong
export function mount({ id, title, image, info, cards, end, onPlay, onEnd }) {
  unmount();
  const bar = document.createElement("div");
  bar.className = "player";
  bar.innerHTML =
    `<div class="p-end" hidden><b>Nghe xong rồi, giỏi quá! 🎉</b>${end.map((e) => `<a href="${e.href}">${e.label}</a>`).join("")}</div>` +
    `<div class="p-info"><span class="p-now"></span><span class="p-time"></span></div>` +
    `<input class="p-range" type="range" min="0" max="${info.duration}" step="1" value="0" aria-label="Vị trí trong bài">` +
    `<div class="p-btns"><button class="p-back" aria-label="Lùi 10 giây">⏪ 10</button><button class="p-play"></button>` +
    `<button class="p-fwd" aria-label="Tới 10 giây">10 ⏩</button><button class="p-rate" aria-label="Tốc độ đọc">${mem.rate}×</button></div>`;
  document.body.appendChild(bar);
  document.body.classList.add("has-player");
  cur = { id, title, image, info, cards, bar, onPlay, onEnd, pending: null };
  audio.src = `audio/bai/${id}.mp3?v=${info.hash}-${info.bytes}`;
  const at = mem.pos[id] || 0;
  if (at) cur.pending = at;

  bar.querySelector(".p-play").addEventListener("click", toggle);
  bar.querySelector(".p-back").addEventListener("click", () => seek(now() - 10));
  bar.querySelector(".p-fwd").addEventListener("click", () => seek(now() + 10));
  bar.querySelector(".p-rate").addEventListener("click", (e) => {
    mem.rate = RATES[(RATES.indexOf(mem.rate) + 1) % RATES.length]; persist();
    audio.playbackRate = audio.defaultPlaybackRate = mem.rate;
    e.target.textContent = `${mem.rate}×`;
  });
  const range = bar.querySelector(".p-range");
  range.addEventListener("input", () => { cur.dragging = true; bar.querySelector(".p-time").textContent = `${clock(+range.value)} / ${clock(info.duration)}`; });
  range.addEventListener("change", () => { cur.dragging = false; seek(+range.value); });
  info.blocks.forEach((b) => {
    const card = cards[b.i];
    card.classList.add("seekable");
    card.addEventListener("click", (e) => {
      if (e.target.closest("button,a,input")) return;
      seek(b.start); play();
    });
  });
  paint();
}
