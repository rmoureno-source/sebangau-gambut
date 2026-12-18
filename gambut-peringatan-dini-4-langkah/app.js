"use strict";
/* Peringatan Dini 4 Langkah - Kebakaran Gambut Sabangau.
   Semua perhitungan dilakukan di peramban. Kode ditulis sendiri. */

const $ = s => document.querySelector(s);
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
const fmt = (v, d = 2) => v.toFixed(d).replace(".", ",");
const KEYS = ["tp", "wt", "sm", "rf"];
const VARS = {
  wt: { name: "Muka air tanah", unit: "m", d: 3 },
  sm: { name: "Kelembapan tanah", unit: "%", d: 1 },
  rf: { name: "Curah hujan", unit: "", d: 4 },
  tp: { name: "Suhu", unit: "°C", d: 1 }
};
const THR = -0.4, SM_DRY = 45, H = 4, N_REG = 14;
const LEVELS = [
  { n: "Rendah", rule: "WT di atas −0,4 m", act: "Pantau rutin dan catat muka air harian." },
  { n: "Sedang", rule: "WT −0,4 s.d. −0,7 m", act: "Tambah frekuensi patroli dan periksa sekat kanal." },
  { n: "Tinggi", rule: "WT −0,7 s.d. −1,0 m", act: "Siagakan regu dan alat pemadam, batasi pembakaran, basahi gambut lewat sekat kanal." },
  { n: "Ekstrem", rule: "WT di bawah −1,0 m", act: "Siaga penuh: patroli intensif, larang bakar lahan, koordinasi dengan BPBD/Manggala Agni." }
];

let raw = {}, imp = {}, evalRes = null;
const state = { method: "auto", best: "linear" };

/* ---------- CSV ---------- */
function parseCSV(t) {
  const rows = []; let r = [], f = "", q = false;
  for (const ch of t) {
    if (q) { if (ch === '"') q = false; else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { r.push(f); f = ""; }
    else if (ch === "\r" || ch === "\n") { if (f !== "" || r.length) { r.push(f); rows.push(r); r = []; f = ""; } }
    else f += ch;
  }
  if (f !== "" || r.length) { r.push(f); rows.push(r); }
  return rows;
}
const num = v => (v === undefined || v.trim() === "" ? null : parseFloat(v.replace(",", ".")));

/* ---------- Imputasi ---------- */
const known = a => a.map((v, i) => (v == null ? -1 : i)).filter(i => i >= 0);

function linear(a) {
  const k = known(a);
  return a.map((v, i) => {
    if (v != null) return v;
    const l = [...k].reverse().find(j => j < i), r = k.find(j => j > i);
    if (l == null) return a[r];
    if (r == null) return a[l];
    return a[l] + (a[r] - a[l]) * (i - l) / (r - l);
  });
}

function ma(a, w = 2) {
  return a.map((v, i) => {
    if (v != null) return v;
    for (let m = w; ; m++) {
      const s = [];
      for (let j = i - m; j <= i + m; j++) if (j !== i && a[j] != null) s.push(a[j]);
      if (s.length >= 2 || m > a.length) return s.length ? mean(s) : 0;
    }
  });
}

function spline(a) { // spline kubik alami
  const x = known(a), n = x.length, y = x.map(i => a[i]);
  const h = [], l = [1], mu = [0], z = [0];
  for (let i = 0; i < n - 1; i++) h[i] = x[i + 1] - x[i];
  for (let i = 1; i < n - 1; i++) {
    const al = 3 * (y[i + 1] - y[i]) / h[i] - 3 * (y[i] - y[i - 1]) / h[i - 1];
    l[i] = 2 * (x[i + 1] - x[i - 1]) - h[i - 1] * mu[i - 1];
    mu[i] = h[i] / l[i];
    z[i] = (al - h[i - 1] * z[i - 1]) / l[i];
  }
  const c = Array(n).fill(0), b = [], d = [];
  for (let j = n - 2; j >= 0; j--) {
    c[j] = z[j] - mu[j] * c[j + 1];
    b[j] = (y[j + 1] - y[j]) / h[j] - h[j] * (c[j + 1] + 2 * c[j]) / 3;
    d[j] = (c[j + 1] - c[j]) / (3 * h[j]);
  }
  return a.map((v, i) => {
    if (v != null) return v;
    if (i < x[0]) return y[0];
    if (i > x[n - 1]) return y[n - 1];
    let j = 0; while (x[j + 1] < i) j++;
    const t = i - x[j];
    return y[j] + b[j] * t + c[j] * t * t + d[j] * t ** 3;
  });
}

const METHODS = {
  linear: { name: "Interpolasi linier", fn: linear },
  ma: { name: "Rata-rata bergerak", fn: ma },
  spline: { name: "Spline kubik alami", fn: spline }
};

/* ---------- Evaluasi (W3) ---------- */
function rng(seed) { // mulberry32
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function evaluate(key, seed, runs = 30) {
  const base = raw[key], k = known(base), nHide = Math.max(1, Math.round(0.1 * k.length));
  const acc = {}; Object.keys(METHODS).forEach(m => acc[m] = { rmse: [], mape: [] });
  for (let r = 0; r < runs; r++) {
    const rand = rng(seed + r), idx = [...k];
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const hide = idx.slice(0, nHide), masked = base.slice();
    hide.forEach(i => masked[i] = null);
    for (const m in METHODS) {
      const out = METHODS[m].fn(masked);
      const e = hide.map(i => out[i] - base[i]);
      acc[m].rmse.push(Math.sqrt(mean(e.map(v => v * v))));
      const nz = hide.filter(i => base[i] !== 0);
      if (nz.length) acc[m].mape.push(mean(nz.map(i => Math.abs((out[i] - base[i]) / base[i]))) * 100);
    }
  }
  const res = {};
  for (const m in acc) res[m] = { rmse: mean(acc[m].rmse), mape: acc[m].mape.length ? mean(acc[m].mape) : null };
  res._hidden = nHide;
  return res;
}
const bestOf = res => Object.keys(METHODS).reduce((a, b) => (res[b].rmse < res[a].rmse ? b : a));

/* ---------- Proyeksi (W4) & klasifikasi (W5) ---------- */
function project(a, N = N_REG, h = H) { // regresi linier N titik terakhir
  const s = a.length - N, xs = [...Array(N)].map((_, i) => s + i), ys = a.slice(s);
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0;
  xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
  const b = sxy / sxx, a0 = my - b * mx;
  return [...Array(h)].map((_, i) => a0 + b * (a.length + i));
}

function classify(wt, sm) {
  let l = wt > THR ? 0 : wt > -0.7 ? 1 : wt > -1.0 ? 2 : 3;
  const up = sm < SM_DRY && l < 3;
  if (up) l++;
  return { l, up };
}

/* ---------- Grafik SVG ---------- */
function chart(key, series, o = {}) {
  const W = 720, Ht = 280, p = { l: 52, r: 12, t: 12, b: 26 };
  const from = o.from || 0, proj = o.proj || [], n = series.length, last = n + proj.length - 1;
  const obs = raw[key];
  let vals = series.slice(from).concat(proj);
  if (o.thr != null) vals.push(o.thr);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
  const X = i => p.l + (i - from) / (last - from) * (W - p.l - p.r);
  const Y = v => p.t + (hi - v) / (hi - lo) * (Ht - p.t - p.b);
  let s = `<svg viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Grafik ${VARS[key].name}">`;
  for (let t = 0; t <= 4; t++) {
    const v = lo + (hi - lo) * t / 4, y = Y(v);
    s += `<line x1="${p.l}" x2="${W - p.r}" y1="${y}" y2="${y}" stroke="#e3e8e4"/><text x="${p.l - 6}" y="${y + 4}" text-anchor="end" font-size="11" fill="#5c6b62">${fmt(v, VARS[key].d > 2 ? 2 : 1)}</text>`;
  }
  for (let t = 0; t <= 5; t++) {
    const i = Math.round(from + (last - from) * t / 5);
    s += `<text x="${X(i)}" y="${Ht - 8}" text-anchor="middle" font-size="11" fill="#5c6b62">${i + 1}</text>`;
  }
  for (let i = from; i < n; i++) if (obs[i] == null)
    s += `<rect x="${X(i) - 2}" y="${p.t}" width="4" height="${Ht - p.t - p.b}" fill="#d6dbd7" opacity=".7"/>`;
  if (o.thr != null) s += `<line x1="${p.l}" x2="${W - p.r}" y1="${Y(o.thr)}" y2="${Y(o.thr)}" stroke="#c62828" stroke-dasharray="5 4"/><text x="${W - p.r}" y="${Y(o.thr) - 4}" text-anchor="end" font-size="11" fill="#c62828">ambang −0,4 m</text>`;
  s += `<polyline fill="none" stroke="#e8710a" stroke-width="1.5" points="${series.map((v, i) => i >= from ? X(i) + "," + Y(v) : "").filter(Boolean).join(" ")}"/>`;
  let d = "";
  for (let i = from; i < n; i++) d += obs[i] == null ? "" : (i > from && obs[i - 1] != null ? "L" : "M") + X(i) + " " + Y(obs[i]);
  s += `<path d="${d}" fill="none" stroke="#1f6fb5" stroke-width="2"/>`;
  for (let i = from; i < n; i++) if (obs[i] == null) s += `<circle cx="${X(i)}" cy="${Y(series[i])}" r="3.5" fill="#e8710a"/>`;
  if (proj.length) {
    s += `<polyline fill="none" stroke="#c62828" stroke-width="2" stroke-dasharray="4 3" points="${[n - 1, ...proj.map((_, i) => n + i)].map((i, k) => X(i) + "," + Y(k ? proj[k - 1] : series[n - 1])).join(" ")}"/>`;
    proj.forEach((v, i) => s += `<circle cx="${X(n + i)}" cy="${Y(v)}" r="3.5" fill="#c62828"/>`);
  }
  return s + "</svg>";
}

/* ---------- Render ---------- */
function levelCard(title, wt, sm, extra = "") {
  const { l, up } = classify(wt, sm);
  return { l, html: `<div class="step lv${l} ${extra}"><h3>${title}</h3><span class="pill">${LEVELS[l].n}</span>
    <p>WT ${fmt(wt, 2)} m · KT ${fmt(sm, 1)}%${up ? " (kering, level naik)" : ""}</p><p class="act">${LEVELS[l].act}</p></div>` };
}

function renderWarn() {
  const n = imp.wt.length, pw = project(imp.wt), ps = project(imp.sm).map(v => Math.max(0, v));
  const today = levelCard(`Hari ke-${n} (terakhir)`, imp.wt[n - 1], imp.sm[n - 1], "today");
  const cards = pw.map((w, i) => levelCard(`H+${i + 1} (hari ke-${n + i + 1})`, w, ps[i]));
  $("#timeline").innerHTML = today.html + cards.map(c => c.html).join("");
  const worst = Math.max(...cards.map(c => c.l)), first = cards.findIndex(c => c.l === worst);
  const b = $("#banner"); b.className = "lv" + worst; b.style.background = "var(--c)";
  b.innerHTML = `<b>Peringatan: level ${LEVELS[worst].n.toUpperCase()}</b>Level tertinggi dalam 4 hari ke depan dicapai pada H+${first + 1}. ${LEVELS[worst].act}`;
  $("#chartWarn").innerHTML = chart("wt", imp.wt, { from: n - 60, proj: pw, thr: THR }) +
    `<p class="legend"><span class="k b"></span>asli <span class="k o"></span>imputasi <span class="k" style="background:#c62828"></span>proyeksi (regresi linier ${N_REG} hari terakhir)</p>`;
  $("#rules").innerHTML = `<table class="rules"><tr><th>Level</th><th>Aturan (muka air tanah, WT)</th><th>Tindakan</th></tr>` +
    LEVELS.map((v, i) => `<tr><td><span class="pill lv${i}" style="--c:var(--l${i})">${v.n}</span></td><td>${v.rule}</td><td>${v.act}</td></tr>`).join("") +
    `</table><p class="note">Tambahan: jika kelembapan tanah (KT) &lt; ${SM_DRY}%, level dinaikkan satu tingkat (maksimum Ekstrem). Ambang −0,4 m mengacu pada PP No. 57 Tahun 2016. Batas −0,7 dan −1,0 m adalah pilihan penulis, bukan ketentuan regulasi.</p>`;
}

function renderData() {
  const key = $("#selVar").value, v = VARS[key], m = state.method === "auto" ? state.best : state.method;
  $("#methodInfo").textContent = `Metode aktif: ${METHODS[m].name}${state.method === "auto" ? " (RMSE terendah pada muka air tanah)" : ""}. Data hilang pada ${v.name}: ${raw[key].filter(x => x == null).length} hari.`;
  $("#chartData").innerHTML = chart(key, imp[key], { thr: key === "wt" ? THR : null });
  let h = "<tr><th>Hari</th>" + KEYS.map(k => `<th>${VARS[k].name}${VARS[k].unit ? " (" + VARS[k].unit + ")" : ""}</th>`).join("") + "</tr>";
  raw.day.forEach((dy, i) => {
    h += `<tr><td>${dy}</td>` + KEYS.map(k => raw[k][i] == null
      ? `<td class="miss" title="data hilang, diimputasi">${fmt(imp[k][i], VARS[k].d)}*</td>`
      : `<td>${fmt(raw[k][i], VARS[k].d)}</td>`).join("") + "</tr>";
  });
  $("#tbl").innerHTML = h;
}

function renderEval() {
  const key = $("#evVar").value;
  evalRes = evaluate(key, +$("#seed").value || 42);
  const b = bestOf(evalRes);
  $("#evTbl").innerHTML = "<tr><th>Metode</th><th>RMSE</th><th>MAPE (%)</th></tr>" +
    Object.keys(METHODS).map(m => `<tr class="${m === b ? "best" : ""}"><td>${METHODS[m].name}</td><td>${fmt(evalRes[m].rmse, 4)}</td><td>${evalRes[m].mape == null ? "n/a" : fmt(evalRes[m].mape, 2)}</td></tr>`).join("");
  $("#evBest").textContent = `Terbaik berdasarkan RMSE: ${METHODS[b].name}. Nilai tersembunyi per pengulangan: ${evalRes._hidden}. MAPE dihitung tanpa nilai asli nol.`;
}

function renderMeto() {
  $("#metoText").innerHTML = `<h2 style="margin-top:0">Metodologi dan Keterbatasan</h2>
  <p><b>Sumber data.</b> 192 pengamatan harian lahan gambut Sabangau, Kalimantan Tengah (suhu, muka air tanah, kelembapan tanah, curah hujan), dibagikan dosen dalam format CSV dan tidak diubah. Data hilang: 3 hari berurutan (hari 114–116) pada muka air, kelembapan, dan curah hujan, serta 1 hari suhu (hari 145).</p>
  <p><b>Metode.</b> Tahap 1, imputasi dengan interpolasi linier, rata-rata bergerak, dan spline kubik alami. Tahap 2, evaluasi dengan menyembunyikan ±10% nilai yang diketahui secara acak (30 pengulangan) lalu menghitung RMSE dan MAPE. Tahap 3, proyeksi H = 4 hari memakai regresi linier ${N_REG} hari terakhir pada data hasil imputasi. Regresi dipilih karena sederhana, mudah dijelaskan, dan menangkap tren penurunan muka air; rata-rata bergerak akan tertinggal dari tren.</p>
  <p><b>Klasifikasi risiko.</b> Empat level berbasis muka air tanah dengan ambang regulasi −0,4 m, ditambah kenaikan satu level bila kelembapan tanah di bawah ${SM_DRY}%. Aturan lengkap ada di halaman Peringatan.</p>
  <p><b>Asumsi dan keterbatasan.</b></p><ul>
  <li>Tren 14 hari terakhir dianggap berlanjut linier; hujan mendadak tidak terwakili.</li>
  <li>Satu lokasi dan satu periode data; hasil tidak dapat digeneralisasi ke tempat lain.</li>
  <li>Batas level −0,7 dan −1,0 m serta ambang kelembapan ${SM_DRY}% adalah pilihan penulis, belum divalidasi dengan kejadian api.</li>
  <li>Ini bukan PFVI lengkap dan bukan model ARIMA/LSTM/GRU seperti pada peatfr.</li></ul>
  <p><b>Aplikasi ini bukan alat peringatan resmi.</b> Jangan dipakai sebagai satu-satunya dasar keputusan lapangan.</p>
  <p><b>Sumber.</b> Mahdiyasa et al. (2025), Ecological Informatics, doi:10.1016/j.ecoinf.2025.103532; Taufik et al. (2022), Agricultural and Forest Meteorology; paket R peatfr (github.com/mellygsln/peatfr) sebagai rujukan alur keilmuan saja, tanpa menyalin kode; PP No. 57 Tahun 2016; Syam'ani (2025), Pemrosesan Citra Penginderaan Jauh Berbasis Python dan Google Earth Engine, Vol. 1 (ULM Press). Tanpa pustaka eksternal: grafik dibuat dengan SVG sendiri.</p>`;
}

function recompute() {
  const m = state.method === "auto" ? state.best : state.method;
  KEYS.forEach(k => imp[k] = METHODS[m].fn(raw[k]));
  renderWarn(); renderData();
}

/* ---------- Init ---------- */
document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll("nav button,.tab").forEach(e => e.classList.remove("on"));
  b.classList.add("on"); $("#" + b.dataset.tab).classList.add("on");
});
$("#selVar").onchange = renderData;
$("#selMethod").onchange = e => { state.method = e.target.value; recompute(); };
$("#evVar").onchange = $("#btnEval").onclick = renderEval;

fetch("sabangau_sample.csv").then(r => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}).then(t => {
  const rows = parseCSV(t).slice(1).filter(r => r.length >= 5);
  raw = { day: rows.map(r => +r[0]), tp: rows.map(r => num(r[1])), wt: rows.map(r => num(r[2])), sm: rows.map(r => num(r[3])), rf: rows.map(r => num(r[4])) };
  state.best = bestOf(evaluate("wt", 42));
  recompute(); renderEval(); renderMeto();
}).catch(() => { $("#banner").textContent = "Gagal memuat data. Jalankan lewat server lokal (mis. npx serve) atau Vercel."; });
