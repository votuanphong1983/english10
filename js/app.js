// Mèo Bơ dạy Anh 10 - web tĩnh, không backend, tiến độ lưu trong localStorage của máy đang dùng.
import { timeline } from "./timeline.js";
import { fullSentence } from "./text.js";
import * as longPlayer from "./player.js";
import * as vocab from "./vocab.js";
import * as exam from "./exam.js";

const app = document.getElementById("app");
// Mở trong tờ nổi "Xem bài giảng liên quan": ẩn thanh điều hướng, chuyển trang không đẻ thêm lịch sử (để nút Back đóng được tờ).
if (new URLSearchParams(location.search).has("embed")) {
  document.body.classList.add("embed");
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (a) { e.preventDefault(); location.replace(a.getAttribute("href")); }
  });
}
const KEY = "english10.v1";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// **đậm** -> tô vàng, {tiếng Anh} -> chữ tiếng Anh (giọng đọc en-US trong tools/build_audio.py)
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<mark>$1</mark>").replace(/\{(.+?)\}/g, '<span class="e" lang="en">$1</span>');
const plain = (s) => s.replace(/\*\*|[{}]/g, "");
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

// ---------- tiến độ ----------
let store = { q: {}, lessons: {}, best: {} };
try { store = { ...store, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* dữ liệu hỏng thì bắt đầu lại */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* chế độ ẩn danh */ } };

// ---------- dữ liệu ----------
const cache = new Map();
async function load(path) {
  if (!cache.has(path)) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    cache.set(path, await res.json());
  }
  return cache.get(path);
}
const getIndex = () => load("data/index.json");
const getQuiz = async (id) => {
  const data = await load(`data/quiz/${id}.json`);
  return data.questions.map((q, i) => ({ ...q, id: `${id}:${i}:${q.q}`, topic: id, topicTitle: data.title }));
};
const allQuestions = async () => (await Promise.all((await getIndex()).quizzes.map((t) => getQuiz(t.id)))).flat();

// ---------- âm thanh: ưu tiên file mp3 đã đọc sẵn, không có thì dùng giọng của trình duyệt ----------
let voices = {};
const voicesReady = fetch("audio/manifest.json").then((r) => (r.ok ? r.json() : {})).then((m) => { voices = { ...m, ...voices }; }).catch(() => {})
  .then(() => fetch("audio/vocab/manifest.json")).then((r) => (r.ok ? r.json() : {})).then((m) => { for (const [t, f] of Object.entries(m)) voices[t] = `vocab/${f}`; }).catch(() => {});
const player = new Audio();
let activeBtn = null;
const stopSound = () => { player.pause(); window.speechSynthesis?.cancel(); activeBtn?.classList.remove("on"); activeBtn = null; };
player.addEventListener("ended", stopSound);
function speak(text, lang, btn) {
  stopSound();
  longPlayer.pause();
  activeBtn = btn; btn.classList.add("on");
  const fallback = () => {
    if (!window.speechSynthesis) return stopSound();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang; u.rate = 0.9; u.onend = stopSound;
    speechSynthesis.speak(u);
  };
  const file = voices[text];
  if (!file) return fallback();
  player.src = `audio/${file}`;
  player.play().catch(fallback);
}
const sayBtn = (text, lang = "en-US") => `<button class="say" data-say="${esc(text)}" data-lang="${lang}" aria-label="Nghe">🔊</button>`;
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-say]");
  if (b) speak(b.dataset.say, b.dataset.lang, b);
});

// ---------- câu hỏi (dùng chung cho bài giảng và trắc nghiệm) ----------
function questionView(q, onAnswer) {
  const el = document.createElement("div");
  const opts = shuffle(q.o.map((text, i) => ({ text, ok: i === 0 })));
  el.innerHTML = `<div class="q-text">${rich(q.q)}</div>` +
    opts.map((o, i) => `<button class="opt" data-i="${i}">${esc(o.text)}</button>`).join("") +
    `<div class="after" aria-live="polite"></div>`;
  const buttons = [...el.querySelectorAll(".opt")];
  buttons.forEach((btn, i) => btn.addEventListener("click", () => {
    const ok = opts[i].ok;
    buttons.forEach((b, j) => { b.disabled = true; if (opts[j].ok) b.classList.add("right"); });
    if (!ok) btn.classList.add("wrong");
    const praise = ["Chuẩn không cần chỉnh! 🎉", "Đỉnh quá! 😻", "Bơ phục sát đất! 🙌", "Đúng rồi, quá mượt! ✨"];
    const oops = ["Ối, trượt vỏ chuối! 🍌", "Gần đúng… nhưng chưa 😹", "Bẫy đấy, Bơ cũng từng dính! 🪤", "Không sao, sai là để nhớ! 💪"];
    const full = fullSentence(q);
    el.querySelector(".after").innerHTML =
      `<div class="why"><b class="head">${shuffle(ok ? praise : oops)[0]}</b>${rich(q.why)}` +
      (full ? `<div class="full">${sayBtn(full)}<span class="en">${esc(full)}</span></div>` : "") + `</div>`;
    onAnswer?.(ok);
  }));
  return el;
}

function record(q, ok) {
  const r = store.q[q.id] || { n: 0 };
  store.q[q.id] = { n: r.n + 1, ok };
  save();
}

// ---------- các màn hình ----------
const tile = (href, ico, title, sub, color, end = "") =>
  `<a class="tile" href="${href}" style="--c:${color}"><span class="ico">${ico}</span><span><b>${esc(title)}</b><span class="sub">${esc(sub)}</span></span><span class="end">${end}</span></a>`;
const lessonTile = (l) => tile(`#/lesson/${l.id}`, l.emoji, l.title, l.sub, l.color, store.lessons[l.id] ? "✅" : "");

async function home() {
  const idx = await getIndex();
  const qs = await allQuestions();
  const done = qs.filter((q) => store.q[q.id]?.ok).length;
  const wrong = qs.filter((q) => store.q[q.id] && !store.q[q.id].ok).length;
  const next = idx.lessons.find((l) => !store.lessons[l.id]) || idx.lessons[0];
  app.innerHTML =
    `<div class="card hero"><img src="img/hero.jpg" alt="Mèo Bơ và cỗ máy thời gian" width="800" height="600">` +
    `<h1>${rich(idx.home.title)}</h1><p>${rich(idx.home.intro)}</p>` +
    `<a class="btn exam-cta" href="#/exam">🏁 Ôn thi Học kỳ 1 · Học kỳ 2</a>` +
    `<a class="btn green" href="#/units">📚 Học theo Unit (1-10)</a>` +
    `<a class="btn" href="#/lesson/${next.id}">🚀 Học bài: ${esc(next.title)}</a>` +
    `<a class="btn alt" href="#/quiz/mix">🎲 Làm thử 10 câu trộn</a></div>` +
    `<div class="card"><h2>Sổ chiến tích 🏆</h2><p>Trả lời đúng <b>${done}/${qs.length}</b> câu</p><div class="bar"><i style="width:${(100 * done) / qs.length}%"></i></div>` +
    (wrong ? `<a class="btn green" href="#/quiz/wrong">🔁 Phục thù ${wrong} câu sai</a>` : `<p class="sub">Chưa có câu sai nào đang chờ phục thù.</p>`) + `</div>`;
}

async function lessons() {
  const idx = await getIndex();
  app.innerHTML = `<h1>📖 Bài giảng</h1><p class="sub">Đi theo thứ tự từ trên xuống là dễ nhất.</p>` +
    idx.groups.map((g) => `<h2 class="group">${esc(g.title)}</h2>` + idx.lessons.filter((l) => (l.group || "") === g.id).map(lessonTile).join("")).join("");
}

const WHO = { bo: ["🐱", "Mèo Bơ"], ti: ["👦", "Tí"], na: ["👧", "Na"], me: ["👩", "Mẹ"] };
const BLOCKS = {
  story: (b) => `<h2>${esc(b.title || "Chuyện là thế này…")}</h2>` + b.lines.map(([who, text]) =>
    `<div class="chat"><span class="face">${WHO[who][0]}</span><div class="bubble ${who}"><b class="name">${WHO[who][1]}</b>${rich(text)}</div>${sayBtn(plain(text), "vi-VN")}</div>`).join(""),
  text: (b) => `<h2>${esc(b.title)}</h2>` + b.body.map((p) => `<p>${rich(p)}</p>`).join(""),
  map: (b) => `<h2>${esc(b.title || "Tiếng Việt ↔ tiếng Anh")}</h2>` + b.rows.map(([vi, en, note]) =>
    `<div class="maprow"><span class="from">${esc(vi)}</span><span>➜</span><b>${rich(en)}</b>${note ? `<span class="note">${rich(note)}</span>` : ""}</div>`).join(""),
  timeline: (b) => `<h2>${esc(b.title || "Nhìn trên dòng thời gian")}</h2><div class="tl">${timeline(b.kind)}<div class="cap">${rich(b.caption)}</div></div>`,
  formula: (b) => `<h2>${esc(b.title || "Công thức xếp hình 🧩")}</h2>` + b.rows.map((r) =>
    `<div class="formula"><div class="lbl">${esc(r.label)}</div><div class="chips">` +
    r.parts.map(([text, kind]) => `<span class="chip ${kind}">${esc(text)}</span>`).join(`<span class="plus">${r.sep || "+"}</span>`) +
    `</div><div class="ex">${rich(r.ex)}</div></div>`).join("") + (b.note ? `<p class="sub">${rich(b.note)}</p>` : ""),
  examples: (b) => `<h2>${esc(b.title || "Ví dụ đời thật")}</h2>` + b.items.map(([en, vi]) =>
    `<div class="row">${sayBtn(plain(en))}<div class="txt"><div class="en">${rich(en)}</div><div class="vi">${esc(vi)}</div></div></div>`).join(""),
  mistakes: (b) => `<h2>${esc(b.title || "Bẫy hay dính 🪤")}</h2>` + b.items.map(([bad, good, why]) =>
    `<div class="row"><div class="txt"><div>❌ <span class="bad">${esc(bad)}</span></div><div>✅ <span class="good">${esc(good)}</span></div><div class="vi">${rich(why)}</div></div></div>`).join(""),
  tip: (b) => `<h2>${esc(b.title || "Mẹo của Bơ 💡")}</h2>` + b.body.map((p) => `<p>${rich(p)}</p>`).join(""),
  summary: (b) => `<h2>📸 Chụp màn hình này là đủ ôn</h2><ul>` + b.lines.map((l) => `<li>${rich(l)}</li>`).join("") + `</ul>`,
};

async function lesson(id) {
  const idx = await getIndex();
  const meta = idx.lessons.find((l) => l.id === id);
  if (!meta) return lessons();
  const data = await load(`data/lessons/${id}.json`);
  const audioInfo = await load(`audio/bai/${id}.json`).catch(() => null); // chưa sinh file thì bài vẫn đọc bình thường
  const cards = {};
  app.innerHTML = `<h1>${meta.emoji} ${esc(meta.title)}</h1><p class="sub">${esc(meta.sub)}</p>` +
    (data.image ? `<img class="cover" src="img/${data.image}" alt="" width="800" height="600">` : "") +
    (audioInfo ? `<a class="btn ghost dl" href="audio/bai/${id}.mp3" download="Meo Bo - ${esc(meta.title)}.mp3">⬇️ Tải về nghe offline (${(audioInfo.bytes / 1048576).toFixed(1).replace(".", ",")} MB · ${Math.round(audioInfo.duration / 60)} phút)</a>` : "");
  for (const [n, b] of data.blocks.entries()) {
    const card = document.createElement("section");
    card.className = `card ${b.type}`;
    if (b.type === "quiz") {
      card.innerHTML = `<h2>Thử tài liền tay ✋</h2>`;
      b.questions.forEach((q) => card.appendChild(questionView(q)));
    } else card.innerHTML = BLOCKS[b.type](b);
    app.appendChild(card);
    cards[n] = card;
  }
  const i = idx.lessons.indexOf(meta);
  const next = idx.lessons[i + 1];
  const end = document.createElement("div");
  end.innerHTML =
    (meta.quiz ? `<a class="btn" data-done href="#/quiz/${meta.quiz}">🎯 Hiểu rồi, chiến trắc nghiệm!</a>` : "") +
    (next ? `<a class="btn alt" data-done href="#/lesson/${next.id}">➡️ Bài tiếp: ${esc(next.title)}</a>` : "");
  end.querySelectorAll("[data-done]").forEach((a) => a.addEventListener("click", () => { store.lessons[id] = true; save(); }));
  app.appendChild(end);
  // route() đã đổi sang trang khác trong lúc chờ tải thì không gắn thanh phát nữa
  if (audioInfo && location.hash === `#/lesson/${id}` && audioInfo.blocks.every((b) => cards[b.i])) {
    longPlayer.mount({
      id, title: meta.title, image: data.image ? `img/${data.image}` : "img/hero.jpg", info: audioInfo, cards,
      end: [meta.quiz && { href: `#/quiz/${meta.quiz}`, label: "🎯 Làm trắc nghiệm" }, next && { href: `#/lesson/${next.id}`, label: `➡️ Bài tiếp: ${esc(next.title)}` }].filter(Boolean),
      onPlay: stopSound,
      onEnd: () => { store.lessons[id] = true; save(); },
    });
  }
}

async function quizMenu() {
  const idx = await getIndex();
  const all = await allQuestions();
  const wrong = all.filter((q) => store.q[q.id] && !store.q[q.id].ok).length;
  app.innerHTML = `<h1>🎯 Trắc nghiệm</h1><p class="sub">Mỗi lượt 10 câu. Sai thì Bơ giải thích liền.</p>` +
    tile("#/quiz/mix", "🎲", "Trộn tất cả", "Đố em phân biệt được thì nào!", "var(--purple)") +
    (wrong ? tile("#/quiz/wrong", "🔁", "Làm lại câu sai", `Còn ${wrong} câu đang chờ`, "var(--red)") : "") +
    idx.quizzes.map((t) => {
      const qs = all.filter((q) => q.topic === t.id);
      const ok = qs.filter((q) => store.q[q.id]?.ok).length;
      return tile(`#/quiz/${t.id}`, t.emoji, t.title, t.sub, t.color, `${ok}/${qs.length}`);
    }).join("") +
    `<button class="btn ghost" id="reset">🗑️ Xoá tiến độ trên máy này</button>`;
  app.querySelector("#reset").addEventListener("click", () => {
    if (!confirm("Xoá hết tiến độ đã lưu trên máy này?")) return;
    store = { q: {}, lessons: {}, best: {} }; save(); longPlayer.clearPositions(); route();
  });
}

// Ưu tiên câu chưa làm, rồi câu đang sai, cuối cùng mới tới câu đã đúng.
const rank = (q) => (!store.q[q.id] ? 0 : store.q[q.id].ok ? 2 : 1);
const pick = (qs, n) => shuffle(qs).sort((a, b) => rank(a) - rank(b)).slice(0, n);

async function quiz(id) {
  const idx = await getIndex();
  let pool, title;
  const mixed = id === "mix" || id === "wrong";
  const unitTest = id.match(/^unit-(\d+)$/);
  if (unitTest) {
    const { test } = await load(`data/skills/${unitTest[1]}.json`);
    const list = test.map((q, i) => ({ ...q, id: `${id}:${i}:${q.q}`, topic: id }));
    return run(id, `Mini-test Unit ${unitTest[1]}`, shuffle(list), false);
  }
  if (id === "mix") { pool = await allQuestions(); title = "Trộn tất cả"; }
  else if (id === "wrong") { pool = (await allQuestions()).filter((q) => store.q[q.id] && !store.q[q.id].ok); title = "Phục thù câu sai"; }
  else {
    const t = idx.quizzes.find((x) => x.id === id);
    if (!t) return quizMenu();
    pool = await getQuiz(id); title = t.title;
  }
  if (!pool.length) {
    app.innerHTML = `<div class="card center"><h1>Sạch bóng câu sai! 🧼</h1><p>Bơ hết việc, đi ngủ đây 😽</p><a class="btn" href="#/quiz">Chọn bộ khác</a></div>`;
    return;
  }
  run(id, title, shuffle(pick(pool, 10)), mixed);
}

function run(id, title, questions, mixed) {
  let i = 0, score = 0;
  const missed = [];
  const show = () => {
    stopSound();
    const q = questions[i];
    app.innerHTML = `<p class="sub">${esc(title)} · Câu ${i + 1}/${questions.length} · ⭐ ${score}</p><div class="bar"><i style="width:${(100 * i) / questions.length}%"></i></div>` +
      (mixed ? `<p class="sub">Chủ đề sẽ hiện sau khi trả lời 🤫</p>` : "");
    const card = document.createElement("div");
    card.className = "card";
    card.appendChild(questionView(q, (ok) => {
      record(q, ok);
      if (ok) score++; else missed.push(q);
      if (mixed) card.querySelector(".why").insertAdjacentHTML("beforeend", `<div class="sub">Chủ đề: ${esc(q.topicTitle)}</div>`);
      const next = document.createElement("button");
      next.className = "btn";
      next.textContent = i + 1 < questions.length ? "Câu tiếp ➡️" : "Xem điểm 🏁";
      next.addEventListener("click", () => { i++; i < questions.length ? show() : result(); });
      card.appendChild(next);
    }));
    app.appendChild(card);
    scrollTo(0, 0);
  };
  const result = () => {
    const pct = score / questions.length;
    // điểm cao nhất chỉ tính lượt làm đủ đề, không tính lượt làm lại câu sai
    if (/^unit-\d+$/.test(id) && title.startsWith("Mini-test")) { store.best[id] = Math.max(store.best[id] || 0, score); save(); }
    const [face, msg] = pct === 1 ? ["🏆", "Full điểm! Bơ xin làm học trò."] : pct >= 0.8 ? ["😻", "Xịn lắm! Còn tí xíu nữa là trùm."]
      : pct >= 0.5 ? ["😼", "Ổn áp! Phục thù mấy câu sai là lên trình."] : ["🙀", "Không sao hết! Đọc lại bài giảng rồi quay lại phục thù."];
    app.innerHTML = `<div class="card center"><div class="score">${face}<br>${score}/${questions.length}</div><p>${msg}</p>` +
      (missed.length ? `<button class="btn green" id="again">🔁 Làm lại ${missed.length} câu vừa sai</button>` : "") +
      (id === "wrong" ? "" : /^unit-/.test(id) ? `<a class="btn" href="#/unit/${id.slice(5)}">📚 Về Unit ${id.slice(5)}</a><button class="btn alt" id="more">🔁 Làm lại cả đề</button>` : `<button class="btn" id="more">🎲 Thêm 10 câu nữa</button>`) +
      `<a class="btn ghost" href="#/quiz">Về danh sách</a></div>`;
    app.querySelector("#again")?.addEventListener("click", () => run(id, "Làm lại câu sai", shuffle(missed), mixed));
    app.querySelector("#more")?.addEventListener("click", () => quiz(id));
    scrollTo(0, 0);
  };
  show();
}

async function units() {
  const data = await load("data/units.json");
  app.innerHTML = `<h1>📚 10 Unit lớp 10</h1><p class="sub">Theo chương trình Tiếng Anh 10 Global Success.</p>` +
    data.units.map((u) => tile(`#/unit/${u.n}`, u.emoji, `Unit ${u.n}: ${u.title}`, u.grammarShort, u.color)).join("");
}

async function unit(n) {
  const [data, idx] = [await load("data/units.json"), await getIndex()];
  const u = data.units.find((x) => String(x.n) === n);
  if (!u) return units();
  const extra = u.skills ? await load(`data/skills/${u.n}.json`) : null;
  if (location.hash !== `#/unit/${n}`) return;
  app.innerHTML = vocab.unitPage(u, idx);
  if (extra) skills(u.n, extra);
}

// Các phần của một Unit ngoài từ vựng và ngữ pháp (data/skills/<n>.json).
// Phần nào file chưa có thì không hiện, nên Unit đang soạn dở vẫn mở được.
function skills(n, data) {
  const { pron: p, reading: r, speaking: s, listening: l, writing: w, comm: c, culture: k, review, test } = data;
  const card = (id, html, qs) => {
    const el = document.createElement("section");
    el.className = "card";
    el.id = id;
    el.innerHTML = html;
    app.appendChild(el);
    for (const q of qs || []) {
      const box = document.createElement("div");
      box.className = "readq";
      box.appendChild(questionView(q));
      el.appendChild(box);
    }
    return el;
  };
  const line = (en, vi, who = "") => `<div class="row">${sayBtn(plain(en))}<div class="txt"><div lang="en">${who ? `<b>${esc(who)}:</b> ` : ""}${rich(en)}</div><div class="vi">${esc(vi)}</div></div></div>`;
  const paras = (list) => list.map(([en]) => `<div class="para">${sayBtn(en)}<p lang="en">${esc(en)}</p></div>`).join("") +
    `<details><summary>Xem bản dịch</summary>` + list.map(([, vi]) => `<p class="vi">${esc(vi)}</p>`).join("") + `</details>`;
  const phrases = (list) => `<ul>` + list.map(([en, vi]) => `<li><b lang="en">${esc(en)}</b> ${esc(vi)}</li>`).join("") + `</ul>`;

  // Phát âm đứng trước Ngữ pháp như trong sách
  if (p) {
    const el = card("s-pron", `<h2>🔤 Phát âm: ${esc(p.focus)}</h2>` + p.how.map((x) => `<p>${rich(x)}</p>`).join("") +
      p.groups.map(([label, words]) => `<h3>${esc(label)}</h3>` + words.map(([en, ipa, vi]) =>
        `<div class="row">${sayBtn(en)}<div class="txt"><div class="en" lang="en">${esc(en)} <span class="ipa">${esc(ipa)}</span></div><div class="vi">${esc(vi)}</div></div></div>`).join("")).join("") +
      `<h3>Đọc cả câu</h3>` + p.sentences.map(([en, vi]) => line(en, vi)).join("") + `<h3>Thử tai</h3>`, p.qs);
    app.querySelector("#s-grammar").before(el);
  }
  if (r) card("s-read", `<h2>📖 Bài đọc: ${esc(r.title)}</h2>` + paras(r.paras) + `<h3>Câu hỏi đọc hiểu</h3>`, r.qs);
  if (s) card("s-speak", `<h2>💬 Speaking: ${esc(s.title)}</h2>` + s.lines.map(([who, en, vi]) => line(en, vi, who)).join("") +
    `<h3>Mẫu câu dùng lại</h3>` + phrases(s.phrases));
  if (l) {
    const el = card("s-listen", `<h2>🎧 Listening: ${esc(l.title)}</h2><p class="sub">Nghe 2 lần rồi trả lời. Chưa nghe xong thì đừng mở lời thoại nhé. Bài nghe do Bơ soạn theo chủ đề Unit, không phải băng của sách.</p>` +
      `<audio controls preload="none" src="audio/${l.audio}"></audio>` +
      `<details><summary>Xem lời thoại và bản dịch</summary>` + l.lines.map(([who, en, vi]) => line(en, vi, who)).join("") + `</details><h3>Câu hỏi nghe hiểu</h3>`, l.qs);
    el.querySelector("audio").addEventListener("play", () => { stopSound(); longPlayer.pause(); });
  }
  if (w) card("s-write", `<h2>✍️ Writing</h2><p><b>${esc(w.task)}</b></p>` + w.outline.map(([part, hint, en]) =>
    `<div class="row"><div class="txt"><div class="en">${esc(part)}</div><div class="vi">${esc(hint)}</div><div lang="en">${esc(en)}</div></div></div>`).join("") +
    `<details><summary>Tự viết xong rồi hãy xem bài mẫu</summary><p lang="en" class="model">${esc(w.model)}</p></details>`);
  if (c) card("s-comm", `<h2>🗣️ Giao tiếp: ${esc(c.title)}</h2>` + c.lines.map(([who, en, vi]) => line(en, vi, who)).join("") + `<h3>Câu cần nhớ</h3>` + phrases(c.phrases));
  if (k) card("s-culture", `<h2>🌏 Văn hoá: ${esc(k.title)}</h2>` + paras(k.paras) + `<h3>Hiểu chưa?</h3>`, k.qs);
  if (review) {
    const el = card("s-review", `<h2>🔁 Looking back: ôn cuối Unit</h2>`);
    for (const [title, qs] of review) {
      el.insertAdjacentHTML("beforeend", `<h3>${esc(title)}</h3>`);
      for (const q of qs) { const box = document.createElement("div"); box.className = "readq"; box.appendChild(questionView(q)); el.appendChild(box); }
    }
  }
  if (test) {
    const best = store.best[`unit-${n}`];
    card("s-test", `<h2>🏁 Mini-test ${test.length} câu</h2><p>Làm khi đã học xong cả Unit. Đúng từ 16 câu là nắm Unit rồi.</p>` +
      (best === undefined ? "" : `<p class="sub">Điểm cao nhất của cậu: <b>${best}/${test.length}</b></p>`) +
      `<a class="btn green" href="#/quiz/unit-${n}">🎯 Làm mini-test Unit ${n}</a>`);
  }
  const jump = document.createElement("p");
  jump.className = "jump";
  jump.innerHTML = [["s-vocab", "Từ vựng"], ["s-pron", "Phát âm"], ["s-grammar", "Ngữ pháp"], ["s-read", "Đọc"], ["s-speak", "Nói"], ["s-listen", "Nghe"], ["s-write", "Viết"], ["s-comm", "Giao tiếp"], ["s-culture", "Văn hoá"], ["s-review", "Ôn lại"], ["s-test", "Mini-test"]]
    .filter(([id]) => app.querySelector(`#${id}`)).map(([id, t]) => `<button class="chiplink" data-jump="${id}">${t}</button>`).join("");
  jump.addEventListener("click", (e) => e.target.dataset.jump && document.getElementById(e.target.dataset.jump).scrollIntoView({ behavior: "smooth" }));
  app.querySelector("h1 + .sub").after(jump);
}

// ---------- điều hướng ----------
const ROUTES = { "": home, exam: (a, b, c) => exam.exam(app, a, b, c), cards: (arg) => vocab.cards(app, arg), lessons, lesson, quiz: (id) => (id ? quiz(id) : quizMenu()), units, unit };
async function route() {
  stopSound();
  longPlayer.unmount();
  exam.unmount();
  const [name = "", arg, arg2, arg3] = location.hash.replace(/^#\/?/, "").split("/");
  const tab = { "": "home", lesson: "lessons", unit: "units" }[name] || name;
  document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
  scrollTo(0, 0);
  try {
    await voicesReady;
    await (ROUTES[name] || home)(arg, arg2, arg3);
    await vocab.decorate(name, arg, app);
  } catch (err) {
    console.error(err);
    app.innerHTML = `<div class="card"><h2>Bơ làm đổ sữa rồi 🥛</h2><p>Không tải được nội dung. Kiểm tra mạng rồi tải lại trang nhé.</p></div>`;
  }
}
addEventListener("hashchange", route);
route();
