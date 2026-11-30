function art() {
  return '<div class="hero-art" aria-hidden="true"><canvas data-vault></canvas></div>';
}
// Layered brushed-metal shackle and enamel body, projected onto a machined platform.
function paintVault(canvas) {
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  if (!width || !height) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);
  const scale = Math.min(width / 490, height / 297);
  c.translate(width / 2, height * 0.81);
  c.scale(scale, scale);
  const iso = (x, y, z) => [0.94 * x - 0.62 * y, 0.255 * x + 0.48 * y - 0.96 * z];
  function face(points, fill, stroke, line = 1) {
    c.beginPath();
    points.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = line;
      c.stroke();
    }
  }
  function gradient(x0, y0, x1, y1, stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([s, col]) => g.addColorStop(s, col));
    return g;
  }
  function ell(x, y, rx, ry, col, line = 1, dash = []) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.setLineDash(dash);
    c.strokeStyle = col;
    c.lineWidth = line;
    c.stroke();
    c.setLineDash([]);
  }
  const glow = c.createRadialGradient(0, -42, 8, 0, -42, 187);
  glow.addColorStop(0, "#6edaaa35");
  glow.addColorStop(0.55, "#46a38516");
  glow.addColorStop(1, "#3b937d00");
  c.fillStyle = glow;
  c.fillRect(-230, -265, 460, 330);
  ell(0, 5, 216, 59, "#88dec227", 1, [3, 6]);
  ell(0, 5, 200, 53, "#88dec230");
  ell(0, 5, 173, 42, "#88dec223");
  [
    [-192, 30],
    [183, -18],
    [-125, -40],
    [171, 31],
  ].forEach(([x, y]) => {
    c.beginPath();
    c.arc(x, y, 2.4, 0, 7);
    c.fillStyle = "#9ed7ae";
    c.fill();
  });
  const baseGlow = c.createRadialGradient(0, 0, 6, 0, 0, 144);
  baseGlow.addColorStop(0, "#9affc88c");
  baseGlow.addColorStop(1, "#5adfa800");
  c.save();
  c.scale(1, 0.25);
  c.fillStyle = baseGlow;
  c.fillRect(-160, -160, 320, 320);
  c.restore();
  const hex = (r, z) =>
    Array.from({ length: 6 }, (_, i) => {
      const t = ((i * 60 + 30) * Math.PI) / 180;
      return [Math.cos(t) * r, Math.sin(t) * r * 0.3 - z];
    });
  function platform(r, z, h, top, side) {
    const a = hex(r, z),
      b = hex(r, z - h);
    for (let i = 0; i < 3; i++)
      face([a[i], a[(i + 1) % 6], b[(i + 1) % 6], b[i]], side, "#78c4a257", 0.75);
    face(a, top, "#8ad9b5a6", 1.25);
  }
  platform(
    135,
    6,
    9,
    gradient(-79, -37, 61, 54, [
      [0, "#44756b"],
      [0.5, "#234a44"],
      [1, "#153936"],
    ]),
    "#173832",
  );
  platform(
    123,
    11,
    4,
    gradient(-100, -40, 85, 36, [
      [0, "#4b8d79"],
      [0.52, "#1c4c42"],
      [1, "#356954"],
    ]),
    "#64ad8b",
  );
  platform(
    114,
    16,
    6,
    gradient(-85, -38, 84, 26, [
      [0, "#5d9b85"],
      [0.45, "#356b5a"],
      [1, "#254f44"],
    ]),
    "#325e50",
  );
  ell(0, -16, 73, 20, "#9efdd36c");
  ell(0, -16, 56, 15, "#a5eac440", 1, [2, 4]);
  c.save();
  c.translate(2, -18);
  c.scale(1, 0.24);
  const shadow = c.createRadialGradient(0, 0, 2, 0, 0, 77);
  shadow.addColorStop(0, "#072c24d9");
  shadow.addColorStop(1, "#08312800");
  c.fillStyle = shadow;
  c.fillRect(-77, -77, 154, 154);
  c.restore();
  function plane(depth, fn) {
    c.save();
    const p = iso(0, depth, 0);
    c.transform(0.94, 0.255, 0, 0.96, p[0], p[1]);
    fn();
    c.restore();
  }
  function round(x, y, w, h, r, fill, stroke, line = 1) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = line;
      c.stroke();
    }
  }
  function shackle(depth, width, color) {
    plane(depth, () => {
      c.beginPath();
      c.moveTo(-42, -119);
      c.lineTo(-42, -169);
      c.bezierCurveTo(-42, -230, 42, -230, 42, -169);
      c.lineTo(42, -118);
      c.lineCap = "round";
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    });
  }
  shackle(-10, 19, "#193f3d");
  shackle(-6, 18, "#548e7f");
  shackle(-3, 18, "#88ac96");
  plane(0, () => {
    const metal = gradient(-55, -194, 55, -150, [
      [0, "#587a66"],
      [0.12, "#c1e5ca"],
      [0.26, "#eaffe6"],
      [0.48, "#93b99d"],
      [0.6, "#688d78"],
      [0.79, "#557e69"],
      [0.94, "#c9e7cc"],
      [1, "#6d957a"],
    ]);
    c.beginPath();
    c.moveTo(-42, -119);
    c.lineTo(-42, -169);
    c.bezierCurveTo(-42, -230, 42, -230, 42, -169);
    c.lineTo(42, -118);
    c.strokeStyle = metal;
    c.lineWidth = 16;
    c.lineCap = "round";
    c.stroke();
  });
  shackle(4, 1.8, "#dff9d7a8");
  for (let d = -23; d <= 21; d += 1.6) {
    const side = gradient(-67, -150, 64, -48, [
      [0, "#98cfad"],
      [0.14, "#74b799"],
      [0.33, "#407a65"],
      [0.7, "#265546"],
      [1, "#1e453b"],
    ]);
    plane(d, () => round(-70, -139, 140, 102, 13, side, null));
  }
  plane(22, () => {
    const bevel = gradient(-65, -141, 70, -37, [
      [0, "#d0f7d1"],
      [0.19, "#91c39e"],
      [0.44, "#5c9678"],
      [0.78, "#467c62"],
      [1, "#224c3b"],
    ]);
    round(-70, -139, 140, 102, 13, bevel, "#abd8b2", 1.3);
    const enamel = gradient(-60, -136, 61, -36, [
      [0, "#80b99b"],
      [0.22, "#579b7b"],
      [0.47, "#397b5e"],
      [0.76, "#29694f"],
      [1, "#285d46"],
    ]);
    round(-65, -134, 130, 91, 10, enamel, "#d0efd34d");
    c.save();
    c.beginPath();
    c.roundRect(-65, -134, 130, 91, 10);
    c.clip();
    for (let y = -134; y < -42; y += 2) {
      c.strokeStyle = y % 4 ? "#e3ffe506" : "#012e190d";
      c.lineWidth = 0.6;
      c.beginPath();
      c.moveTo(-65, y);
      c.lineTo(65, y - 8);
      c.stroke();
    }
    c.restore();
    [
      [-54, -122],
      [54, -122],
      [-54, -55],
      [54, -55],
    ].forEach(([x, y]) => {
      c.beginPath();
      c.arc(x, y, 2.6, 0, 7);
      c.fillStyle = "#214e3d";
      c.fill();
      c.beginPath();
      c.moveTo(x - 1, y + 1);
      c.lineTo(x + 1, y - 1);
      c.strokeStyle = "#9cc8a3";
      c.stroke();
    });
    function port(r, fill, stroke) {
      c.beginPath();
      c.arc(0, -89, r, 0, Math.PI * 2);
      c.fillStyle = fill;
      c.fill();
      c.strokeStyle = stroke;
      c.lineWidth = 1.1;
      c.stroke();
    }
    port(27, "#32694f", "#96c8a0");
    port(
      23,
      gradient(-15, -110, 21, -64, [
        [0, "#93c99e"],
        [0.45, "#5e9d75"],
        [1, "#3f7855"],
      ]),
      "#1d4f39",
    );
    port(17, "#609c73", "#b5deb588");
    c.beginPath();
    c.arc(0, -92, 5.6, 0, Math.PI * 2);
    c.fillStyle = "#173f2f";
    c.fill();
    face(
      [
        [-2.8, -90],
        [2.8, -90],
        [4.2, -79],
        [-4.2, -79],
      ],
      "#173f2f",
    );
  });
}
let vaultObserver;
function attachArt() {
  vaultObserver?.disconnect();
  vaultObserver = new ResizeObserver((entries) =>
    entries.forEach(({ target }) => paintVault(target)),
  );
  document.querySelectorAll("[data-vault]").forEach((el) => {
    paintVault(el);
    vaultObserver.observe(el);
  });
}
const layoutPreferenceKey = "secret-keeper-entry-layout";
const columnThreshold = matchMedia("(min-width: 320px)");
function restoreLayout() {
  try {
    const stored = localStorage.getItem(layoutPreferenceKey);
    return ["columns", "stacked"].includes(stored) ? stored : "auto";
  } catch {
    return "auto";
  }
}
function applyEntryLayout(value) {
  const entry = document.querySelector(".entry");
  if (!entry) return;
  entry.dataset.preference = value;
  entry.dataset.layout =
    value === "auto" ? (columnThreshold.matches ? "columns" : "stacked") : value;
}
columnThreshold.addEventListener("change", () => {
  if (document.querySelector(".entry")?.dataset.preference === "auto") applyEntryLayout("auto");
});
