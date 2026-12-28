// Limpieza de notas, elección de cuerdas y tablatura (sin dependencias)
const NOM = ['Do','Do#','Re','Re#','Mi','Fa','Fa#','Sol','Sol#','La','La#','Si'];
const CUERDAS = ['e','B','G','D','A','E'];

// Agrupa las notas que suenan juntas, quita armónicos y deja las voces pedidas
function agrupar(events, voces) {
  const sorted = [...events].sort((a, b) => a.t - b.t);
  const groups = [];
  for (const n of sorted) {
    const g = groups[groups.length - 1];
    if (g && n.t - g[0].t < 0.06) g.push(n); else groups.push([n]);
  }
  return groups.map(g => {
    const real = g.filter(n => !g.some(o => o !== n && [12, 19, 24].includes(n.m - o.m) && n.a < o.a * 0.8));
    real.sort((a, b) => b.a - a.a);
    const out = [];
    for (const n of real) if (out.length < voces && !out.some(o => o.m === n.m)) out.push(n);
    return out.sort((a, b) => b.m - a.m);
  });
}

// Todas las formas de tocar un grupo, una cuerda por nota
function formas(group, open) {
  let res = [[]];
  for (const n of group) {
    const next = [];
    for (const r of res) open.forEach((o, s) => {
      const f = n.m - o;
      if (f >= 0 && f <= 19 && !r.some(p => p.s === s)) next.push([...r, { s, f }]);
    });
    res = next;
  }
  return res.filter(r => {
    const fr = r.map(p => p.f).filter(f => f);
    return !fr.length || Math.max(...fr) - Math.min(...fr) <= 5;
  });
}

// Elige las posiciones moviendo la mano lo menos posible
function posiciones(groups, offset) {
  const open = [64, 59, 55, 50, 45, 40].map(n => n + offset);
  const items = [];
  for (let g of groups) {
    g = g.filter(n => n.m >= open[5] && n.m <= open[0] + 19);
    if (!g.length) continue;
    let f = formas(g, open);
    if (!f.length) { g = [g[0]]; f = formas(g, open); }
    items.push({ notes: g, f });
  }
  const mean = (r, k) => r.reduce((a, p) => a + p[k], 0) / r.length;
  let prev = null;
  const back = items.map(it => {
    const row = it.f.map(r => {
      const fr = r.map(p => p.f), st = r.map(p => p.s);
      const own = mean(r, 'f') * 0.15 + (Math.max(...fr) - Math.min(...fr)) * 0.6 + (Math.max(...st) - Math.min(...st)) * 0.7;
      let c = own, from = 0;
      if (prev) {
        c = Infinity;
        prev.forEach((q, j) => {
          const v = q.c + Math.abs(mean(r, 'f') - mean(q.r, 'f')) + Math.abs(mean(r, 's') - mean(q.r, 's')) * 0.5 + own;
          if (v < c) { c = v; from = j; }
        });
      }
      return { r, c, from };
    });
    prev = row;
    return row;
  });
  let j = prev ? prev.reduce((b, v, k) => (v.c < prev[b].c ? k : b), 0) : 0;
  for (let i = items.length - 1; i >= 0; i--) {
    const x = back[i][j];
    items[i].notes.forEach((n, k) => (n.p = x.r[k]));
    j = x.from;
  }
  return items.map(it => it.notes);
}

// Siguiente cuerda libre para una nota
function mover(note, group, offset) {
  const open = [64, 59, 55, 50, 45, 40].map(n => n + offset);
  for (let k = 1; k < 6; k++) {
    const s = (note.p.s + k) % 6, f = note.m - open[s];
    if (f >= 0 && f <= 19 && !group.some(o => o !== note && o.p.s === s)) { note.p = { s, f }; return; }
  }
}

function tablatura(groups) {
  let out = '', rows = CUERDAS.map(n => n + '|');
  const flush = () => { out += rows.map(r => r + '|').join('\n') + '\n\n'; rows = CUERDAS.map(n => n + '|'); };
  groups.forEach((g, i) => {
    const gap = i ? g[0].t - groups[i - 1][0].t : 0;
    const pad = '-'.repeat(1 + Math.min(4, Math.floor(gap / 0.25)));
    const w = Math.max(...g.map(n => String(n.p.f).length));
    rows = rows.map((r, s) => {
      const n = g.find(n => n.p.s === s);
      return r + pad + (n ? String(n.p.f) : '').padEnd(w, '-');
    });
    if (rows[0].length > 32) flush();
  });
  if (rows[0].length > 2) flush();
  return out.trim();
}

if (typeof module !== 'undefined') module.exports = { agrupar, posiciones, mover, tablatura, NOM, CUERDAS };
