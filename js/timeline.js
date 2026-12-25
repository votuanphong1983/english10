// Sơ đồ trục thời gian vẽ bằng SVG (không cần ảnh). Trái = quá khứ, giữa = bây giờ, phải = tương lai.
const T = (x, y, s, size = 15, color = "#2b2140", weight = 700) =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="${weight}" fill="${color}">${s}</text>`;
const dot = (x, y, c, r = 9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const axis =
  `<line x1="14" y1="90" x2="340" y2="90" stroke="#6d6485" stroke-width="4" stroke-linecap="round"/>` +
  `<path d="M334 82 L348 90 L334 98 Z" fill="#6d6485"/>` +
  `<line x1="180" y1="42" x2="180" y2="112" stroke="#ff8a3d" stroke-width="4" stroke-dasharray="6 5"/>` +
  T(180, 134, "BÂY GIỜ", 14, "#ff8a3d", 900) + T(58, 134, "quá khứ", 13, "#6d6485") + T(300, 134, "tương lai", 13, "#6d6485");
const bar = (x, w, c, extra = "") => `<rect x="${x}" y="76" width="${w}" height="28" rx="14" fill="${c}" ${extra}/>`;

const KINDS = {
  "present-simple": () => [50, 93, 136, 180, 224, 267, 310].map((x) => dot(x, 90, "#2f8cff")).join("") + T(180, 26, "lặp đi lặp lại 🔁", 17),
  "present-continuous": () =>
    bar(135, 90, "#ff5d8f", 'opacity=".9"') + T(180, 95, "đang…", 15, "#fff", 900) + T(180, 26, "đang chạy dở 🎬", 17),
  "past-simple": () => dot(90, 90, "#ff8a3d", 14) + T(90, 62, "✅ xong!", 16) + T(90, 26, "hôm qua 📸", 17),
  "past-continuous": () =>
    bar(40, 110, "#7b5cff") + T(95, 95, "đang ngủ 😴", 13, "#fff", 900) + T(112, 62, "⚡", 30) + T(112, 24, "chuông reo!", 15),
  "present-perfect": () =>
    `<path d="M70 90 Q125 18 180 90" fill="none" stroke="#17b26a" stroke-width="6" stroke-linecap="round"/>` +
    dot(70, 90, "#17b26a", 11) + dot(180, 90, "#17b26a", 11) + T(125, 40, "còn dính 🔗", 16) + T(70, 116, "bắt đầu", 12, "#6d6485"),
  future: () =>
    dot(250, 90, "#e8a200", 14) + T(255, 118, "🎟️ going to", 14) +
    dot(182, 90, "#f0443c", 7) + `<path d="M182 82 Q215 30 318 74" fill="none" stroke="#f0443c" stroke-width="4" stroke-dasharray="5 5"/>` +
    dot(318, 82, "#f0443c", 9) + T(262, 26, "⚡ will: nảy ra", 14),
};

function frame(body, extra = axis, h = 140) {
  return `<svg viewBox="0 0 360 ${h}" role="img" aria-label="Sơ đồ thời gian">${extra}${body}</svg>`;
}
const box = (x, y, w, c, s, size = 14) => `<rect x="${x}" y="${y}" width="${w}" height="36" rx="10" fill="${c}"/>` + T(x + w / 2, y + 23, s, size, "#fff", 800);

export function timeline(kind) {
  if (kind === "conditional")
    return frame(
      box(10, 100, 140, "#17b26a", "If it rains…") + box(210, 100, 140, "#17b26a", "I will stay.") +
      `<path d="M152 118 H202" stroke="#17b26a" stroke-width="5"/><path d="M198 110 L210 118 L198 126 Z" fill="#17b26a"/>` + T(180, 156, "Loại 1: đường thật 🚶", 14) +
      box(10, 22, 140, "#7b5cff", "If I had wings…") + box(210, 22, 140, "#7b5cff", "I would fly.") +
      `<path d="M152 40 H202" stroke="#7b5cff" stroke-width="5" stroke-dasharray="6 5"/><path d="M198 32 L210 40 L198 48 Z" fill="#7b5cff"/>` + T(180, 14, "☁️ Loại 2: trên mây ☁️", 14),
      "", 165);
  if (kind === "passive")
    return frame(
      box(8, 10, 100, "#2f8cff", "The cat") + box(128, 10, 104, "#ff5d8f", "ate") + box(252, 10, 100, "#17b26a", "the fish.") +
      `<path d="M302 50 C 302 100, 70 70, 58 106" fill="none" stroke="#17b26a" stroke-width="4"/><path d="M50 98 L57 112 L68 101 Z" fill="#17b26a"/>` +
      box(8, 116, 100, "#17b26a", "The fish") + box(128, 116, 104, "#ff5d8f", "was eaten") + box(252, 116, 100, "#2f8cff", "by the cat.") +
      T(120, 70, "con cá nhảy lên đầu 🐟", 13),
      "", 160);
  return frame((KINDS[kind] || KINDS["present-simple"])());
}
