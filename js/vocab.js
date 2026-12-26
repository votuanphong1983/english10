// Từ vựng 10 Unit: trang Unit, thẻ từ (flashcard, hộp Leitner) và trò chọn nghĩa.
// Tiến độ chỉ nằm trong localStorage của máy đang học. Nút loa dùng chung [data-say] trong app.js.

const KEY = "english10.cards.v1";
const GAP = [0, 0, 1, 3, 7, 14]; // hộp 1..5 -> số ngày tới lần ôn sau
const KNOWN = 3; // từ hộp này trở lên coi là "đã thuộc"

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const bold = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<mark>$1</mark>").replace(/\{(.+?)\}/g, '<span class="e" lang="en">$1</span>');
const plain = (s) => s.replace(/\*\*/g, "");
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const say = (text) => `<button class="say" data-say="${esc(text)}" data-lang="en-US" aria-label="Nghe: ${esc(text)}">🔊</button>`;

// Lớp 11 dùng n = 101..110 để không đụng tiến độ lớp 10 đã lưu.
export const gradeOf = (u) => u.grade || 10;
export const unitName = (u) => `Unit ${u.n % 100}`;

let units;
const getUnits = async () => (units ||= (await (await fetch("data/units.json")).json()).units);
const cardsOf = (list) => list.flatMap((u) => u.words.map(([en, vi, ipa, ex, exVi]) => ({ id: `${u.n}|${en}`, n: u.n, en, vi, ipa, ex, exVi })));

// ---------- tiến độ ----------
let store = { dir: "en", cards: {} };
try { store = { ...store, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* dữ liệu hỏng thì bắt đầu lại */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* chế độ ẩn danh */ } };
const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); };
const state = (c) => store.cards[c.id];
const isDue = (c) => !state(c) || state(c).due <= today();
const known = (list) => list.filter((c) => (state(c)?.b || 0) >= KNOWN).length;
// Chỉ lên hộp khi thẻ tới hạn: ôn đi ôn lại trong cùng một ngày không tính là thuộc thêm.
function grade(c, ok) {
  if (ok && !isDue(c)) return;
  const b = ok ? Math.min((state(c)?.b || 1) + 1, 5) : 1;
  store.cards[c.id] = { b, due: today() + GAP[b] };
  save();
}

const bar = (a, b) => `<div class="bar"><i style="width:${(100 * a) / b}%"></i></div>`;
const tile = (href, ico, title, sub, color, end = "") =>
  `<a class="tile" href="${href}" style="--c:${color}"><span class="ico">${ico}</span><span><b>${esc(title)}</b><span class="sub">${esc(sub)}</span></span><span class="end">${end}</span></a>`;

// ---------- trang Unit ----------
export function unitPage(u, idx) {
  const lessonOf = (id) => idx.lessons.find((l) => l.id === id);
  return `<h1>${u.emoji} ${unitName(u)}: ${esc(u.title)}</h1><p class="sub">Lớp ${gradeOf(u)} · ${esc(u.vi)}</p>` +
    `<a class="btn" href="#/cards/${u.n}">🃏 Lật thẻ ${u.words.length} từ</a>` +
    `<a class="btn alt" href="#/cards/game-${u.n}">🎮 Trò chọn nghĩa</a>` +
    `<div class="card vocab" id="s-vocab"><h2>Từ vựng chủ đề (${u.words.length} từ)</h2>` + u.words.map(([en, vi, ipa, ex, exVi]) =>
      `<div class="word"><div class="row">${say(en)}<div class="txt"><div class="en" lang="en">${esc(en)}</div><div class="ipa">${esc(ipa)}</div><div class="vi">${esc(vi)}</div></div></div>` +
      `<div class="sample">${say(plain(ex))}<div class="txt"><div lang="en">${bold(ex)}</div><div class="vi">${esc(exVi)}</div></div></div></div>`).join("") + `</div>` +
    `<div class="card" id="s-grammar"><h2>Ngữ pháp trọng tâm</h2>` + u.grammar.map((g) =>
      `<div class="row"><div class="txt"><div class="en">${esc(g.name)}</div><div>${rich(g.note)}</div><div class="vi">Ví dụ: ${esc(g.ex)}</div>` +
      (g.lessons || []).map(lessonOf).filter(Boolean).map((l) => `<a class="chiplink" href="#/lesson/${l.id}">📖 ${esc(l.title)} ➜</a>`).join("") +
      `</div></div>`).join("") + `</div>`;
}

// Gắn thêm vào trang do app.js dựng: nút quay lại Unit ở bài giảng, lời nhắc ôn ở trang nhà.
export async function decorate(name, arg, app) {
  if (name === "lesson") {
    const mine = (await getUnits()).filter((u) => u.lessons.includes(arg));
    const h = app.querySelector("h1 + .sub");
    if (!h || !mine.length || location.hash !== `#/lesson/${arg}`) return;
    h.insertAdjacentHTML("afterend", `<p class="backunits">` + mine.map((u) => `<a class="chiplink" href="#/unit/${u.n}">${u.emoji} Từ vựng ${unitName(u)} lớp ${gradeOf(u)} ➜</a>`).join("") + `</p>`);
  } else if (name === "") {
    const list = await getUnits();
    const all = cardsOf(list);
    const review = all.filter((c) => state(c) && isDue(c)).length;
    const hero = app.querySelector(".card.hero");
    if (!hero || location.hash.replace(/^#\/?/, "")) return;
    hero.insertAdjacentHTML("afterend", tile("#/cards", "🃏", "Thẻ từ vựng", review ? `${review} thẻ đang chờ ôn` : `${all.length} từ của ${list.length} Unit`, "var(--pink)", `${known(all)}/${all.length}`));
  }
}

// ---------- chọn bộ thẻ ----------
async function menu(app) {
  const list = await getUnits();
  const all = cardsOf(list);
  const grades = [...new Set(list.map(gradeOf))];
  const section = (g) => {
    const us = list.filter((u) => gradeOf(u) === g), cs = cardsOf(us), key = g === 10 ? "all" : `all${g}`;
    return `<h2 class="group">Lớp ${g}</h2>` +
      tile(`#/cards/${key}`, "🌈", `Ôn tất cả lớp ${g}`, "Mỗi lượt 20 thẻ, ưu tiên thẻ tới hạn", "var(--purple)", `${known(cs)}/${cs.length}`) +
      tile(`#/cards/game-${key}`, "🎮", `Trò chọn nghĩa lớp ${g}`, `10 câu trộn cả ${us.length} Unit`, "var(--green)") +
      us.map((u) => { const one = cardsOf([u]); return tile(`#/cards/${u.n}`, u.emoji, `${unitName(u)}: ${u.title}`, u.vi, u.color, `${known(one)}/${one.length}`); }).join("");
  };
  app.innerHTML = `<h1>🃏 Thẻ từ vựng</h1><p class="sub">Chạm để lật. Nhớ thì vuốt phải, chưa nhớ thì vuốt trái. Từ hay quên sẽ quay lại sớm hơn.</p>` +
    `<div class="card"><p>Đã thuộc <b>${known(all)}/${all.length}</b> từ</p>${bar(known(all), all.length)}<p class="sub">Một từ được tính là thuộc khi cậu nhớ nó ở hai ngày khác nhau.</p></div>` +
    `<div class="seg" role="group" aria-label="Chiều lật"><button data-dir="en">Anh → Việt</button><button data-dir="vi">Việt → Anh</button></div>` +
    grades.map(section).join("") +
    `<button class="btn ghost" id="cards-reset">🗑️ Xoá tiến độ thẻ từ</button>`;
  const seg = [...app.querySelectorAll("[data-dir]")];
  const paint = () => seg.forEach((b) => { b.classList.toggle("on", b.dataset.dir === store.dir); b.setAttribute("aria-pressed", b.dataset.dir === store.dir); });
  seg.forEach((b) => b.addEventListener("click", () => { store.dir = b.dataset.dir; save(); paint(); }));
  paint();
  app.querySelector("#cards-reset").addEventListener("click", () => {
    if (!confirm("Xoá tiến độ thẻ từ trên máy này?")) return;
    store = { dir: store.dir, cards: {} }; save(); menu(app);
  });
}

// ---------- lật thẻ ----------
let onKey;
const unbind = () => { if (onKey) removeEventListener("keydown", onKey); onKey = null; };
addEventListener("hashchange", unbind);

function faces(c) {
  const word = `<div class="big" lang="en">${esc(c.en)}</div><div class="ipa">${esc(c.ipa)}</div>${say(c.en)}`;
  const meaning = `<div class="big">${esc(c.vi)}</div>`;
  const example = `<div class="sample">${say(plain(c.ex))}<div class="txt"><div lang="en">${bold(c.ex)}</div><div class="vi">${esc(c.exVi)}</div></div></div>`;
  return store.dir === "en" ? [word, meaning + example] : [meaning, word + example];
}

function session(app, list, title, again) {
  const due = list.filter(isDue);
  const practice = !due.length;
  // thẻ đã học mà tới hạn đi trước, sau đó tới thẻ mới
  const queue = (practice ? shuffle(list) : [...shuffle(due.filter(state)), ...shuffle(due.filter((c) => !state(c)))]).slice(0, 20);
  const total = queue.length;
  const missed = new Set();
  let done = 0;

  const finish = () => {
    unbind();
    app.innerHTML = `<div class="card center"><div class="score">${missed.size ? "😼" : "🏆"}<br>${total - missed.size}/${total}</div>` +
      `<p>${missed.size ? `${missed.size} từ cần gặp lại. Bơ để dành cho cậu rồi.` : "Nhớ sạch từ đầu tới cuối! Bơ phục."}</p>` +
      `<p class="sub">Đã thuộc ${known(list)}/${list.length} từ trong bộ này.</p>` +
      `<button class="btn" id="more">🔁 Ôn thêm lượt nữa</button><a class="btn ghost" href="#/cards">Chọn bộ khác</a></div>`;
    app.querySelector("#more").addEventListener("click", again);
    scrollTo(0, 0);
  };

  const show = () => {
    if (!queue.length) return finish();
    const c = queue[0];
    const [front, back] = faces(c);
    app.innerHTML = `<p class="sub">${esc(title)} · còn ${queue.length} thẻ${practice ? " · ôn trước hạn" : ""}</p>${bar(done, total)}` +
      `<div class="flash" tabindex="0" aria-label="Thẻ từ, bấm để lật"><div class="inner">` +
      `<div class="side front">${front}<span class="hint">chạm để lật 👆</span></div>` +
      `<div class="side back" inert>${back}</div></div>` +
      `<span class="stamp yes">Đã nhớ</span><span class="stamp no">Chưa nhớ</span></div>` +
      `<div class="grade"><button class="btn red" data-ok="0">🙈 Chưa nhớ</button><button class="btn green" data-ok="1">😺 Đã nhớ</button></div>`;
    const card = app.querySelector(".flash");
    const [f, b] = card.querySelectorAll(".side");
    const flip = () => { const on = card.classList.toggle("flipped"); f.inert = on; b.inert = !on; };
    let answered = false;
    const answer = (ok) => {
      if (answered) return;
      answered = true;
      queue.shift();
      // chỉ lần trả lời đầu tiên tính vào hộp; thẻ quên quay lại cuối lượt cho tới khi nhớ
      if (!missed.has(c.id)) grade(c, ok);
      if (ok) done++; else { missed.add(c.id); queue.push(c); }
      card.classList.add(ok ? "go-right" : "go-left");
      setTimeout(() => { if (card.isConnected) show(); }, 180);
    };
    app.querySelectorAll("[data-ok]").forEach((btn) => btn.addEventListener("click", () => answer(btn.dataset.ok === "1")));

    let x0 = null, y0 = 0, dx = 0, moved = false;
    card.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; x0 = e.clientX; y0 = e.clientY; dx = 0; moved = false; });
    card.addEventListener("pointermove", (e) => {
      if (x0 === null) return;
      dx = e.clientX - x0;
      if (!moved && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(e.clientY - y0)) { moved = true; card.setPointerCapture(e.pointerId); }
      if (!moved) return;
      card.style.transform = `translateX(${dx}px) rotate(${dx / 25}deg)`;
      card.dataset.lean = dx > 70 ? "yes" : dx < -70 ? "no" : "";
    });
    const release = (cancel) => {
      if (x0 === null) return;
      x0 = null;
      card.style.transform = ""; delete card.dataset.lean;
      if (!cancel && moved && Math.abs(dx) > 70) answer(dx > 0);
    };
    card.addEventListener("pointerup", () => release(false));
    card.addEventListener("pointercancel", () => release(true));
    card.addEventListener("click", (e) => { if (e.target.closest("button")) return; if (moved) { moved = false; return; } flip(); });

    unbind();
    onKey = (e) => {
      if (!card.isConnected || e.target.closest("button, a")) return;
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); }
      else if (e.key === "ArrowRight") answer(true);
      else if (e.key === "ArrowLeft") answer(false);
    };
    addEventListener("keydown", onKey);
    scrollTo(0, 0);
  };
  show();
}

// ---------- trò chọn nghĩa ----------
function game(app, list, pool, title, again) {
  const questions = shuffle(list).slice(0, 10);
  let i = 0, score = 0;
  const show = () => {
    const c = questions[i];
    if (!c) {
      app.innerHTML = `<div class="card center"><div class="score">${score === questions.length ? "🏆" : "🎮"}<br>${score}/${questions.length}</div>` +
        `<button class="btn" id="more">🎲 Chơi lượt nữa</button><a class="btn ghost" href="#/cards">Về thẻ từ</a></div>`;
      app.querySelector("#more").addEventListener("click", again);
      return;
    }
    const others = shuffle([...new Set(pool.filter((x) => x.vi !== c.vi).map((x) => x.vi))]).slice(0, 3);
    const opts = shuffle([c.vi, ...others]);
    app.innerHTML = `<p class="sub">${esc(title)} · Câu ${i + 1}/${questions.length} · ⭐ ${score}</p>${bar(i, questions.length)}` +
      `<div class="card center"><div class="big" lang="en">${esc(c.en)}</div><div class="ipa">${esc(c.ipa)}</div>${say(c.en)}` +
      opts.map((o, k) => `<button class="opt" data-k="${k}">${esc(o)}</button>`).join("") + `<div class="after" aria-live="polite"></div></div>`;
    const buttons = [...app.querySelectorAll(".opt")];
    buttons.forEach((btn, k) => btn.addEventListener("click", () => {
      const ok = opts[k] === c.vi;
      buttons.forEach((b, j) => { b.disabled = true; if (opts[j] === c.vi) b.classList.add("right"); });
      if (ok) score++; else btn.classList.add("wrong");
      if (!ok) grade(c, false); // chọn sai thì đưa từ về hộp 1
      app.querySelector(".after").innerHTML = `<div class="why">${bold(c.ex)}<div class="vi">${esc(c.exVi)}</div></div><button class="btn" id="next">Tiếp ➡️</button>`;
      app.querySelector("#next").addEventListener("click", () => { i++; show(); });
    }));
    scrollTo(0, 0);
  };
  show();
}

// #/cards, #/cards/all, #/cards/all11, #/cards/3, #/cards/103, #/cards/game-all, #/cards/game-3
export async function cards(app, arg) {
  unbind();
  const list = await getUnits();
  if (!arg) return menu(app);
  const isGame = arg.startsWith("game-");
  const key = isGame ? arg.slice(5) : arg;
  const whole = key.match(/^all(\d*)$/);
  const mine = list.filter((u) => (whole ? gradeOf(u) === Number(whole[1] || 10) : String(u.n) === key));
  if (!mine.length) return menu(app);
  const set = cardsOf(mine);
  const title = whole ? `Cả ${mine.length} Unit lớp ${gradeOf(mine[0])}` : `${unitName(mine[0])} lớp ${gradeOf(mine[0])}`;
  const start = () => (isGame ? game(app, set, set, title, start) : session(app, set, title, start));
  start();
}
