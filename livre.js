/* ══════════════════════════════════════════════════════════════════════════
   VAMONOS TENNIS — Le livre du circuit

   La mémoire du monde de la partie : les records et ceux qui les tiennent, les
   vainqueurs des grands tournois année après année, et les légendes retirées.
   Tout tient dans w.livre, facultatif : une carrière commencée avant ce livre le
   reçoit à sa reprise (voir Save.hydrate), sans rien perdre.

     w.livre = { r:{ slam:{n,nom,na,an}, … },      le record et son détenteur
                 l:[ {n,na,de,a,s,t,o,b,p?}, … ],  les légendes (p : d'avant la partie)
                 o:{ idJoueur: semaines n°1 } }

   Les champions d'avant 2026 sont inventés, et cohérents entre eux : on rejoue
   trente-cinq ans de Grands Chelems, puis on compte.
   ══════════════════════════════════════════════════════════════════════════ */

const Livre = (() => {

const R = () => (typeof Alea !== 'undefined' ? Alea.R() : Math.random());
const ri = (a, b) => Math.floor(a + R() * (b - a + 1));
const T_ = (fr, v) => {
  let s = (typeof TR === 'function') ? TR(fr) : fr;
  if (v) Object.keys(v).forEach(k => { s = s.split('{' + k + '}').join(v[k]); });
  return s;
};
const CHELEMS = ['Melbourne', 'Paris', 'Londres', 'New York'];
const DEBUT = 1990, LEGENDES_MAX = 60;
const DEF = k => (typeof LIVRE_RECORDS !== 'undefined' ? LIVRE_RECORDS : []).find(x => x.k === k) || {};
const mieux = (k, a, b) => DEF(k).sens === -1 ? a < b : a > b;

/* Les titres qui comptent : le grand circuit, ni Challengers ni ITF. */
const grands = p => { const t = p.titles; return t.slam + t.finals + t.m1000 + t.atp500 + t.atp250; };
const memeChelem = slams => { const n = {}; let m = 0;
  (slams || []).forEach(s => { n[s.name] = (n[s.name] || 0) + 1; m = Math.max(m, n[s.name]); }); return m; };
const GRANDS_TOURNOIS = new Set((typeof MAJORS !== 'undefined' ? MAJORS : [])
  .filter(t => t.tier !== 'davis').map(t => t.name));

/* ───────────── Avant 2026 ───────────── */
function creer(w){
  const champs = [];
  for (let an = 1980; an <= 2014; an += ri(1, 2)){
    const nat = NATIONS[ri(0, NATIONS.length - 1)];
    champs.push({ n: World.makeName(nat, w.gender), na: nat.id, de: an, a: an + ri(9, 16),
                  force: 0.25 + Math.pow(R(), 2.2) * 2.2, plafond: ri(4, 9),
                  surf: { clay: 0.5 + R(), hard: 0.6 + R() * 0.8, grass: 0.5 + R() }, g: {}, s: 0, vieux: 0 });
  }
  /* Deux géants, à deux époques : les records à battre viennent d'eux. */
  const geant = (min, max, plafond) => {
    const p = champs.filter(c => c.de >= min && c.de <= max); if (!p.length) return;
    const g = p[ri(0, p.length - 1)]; g.force = 7; g.plafond = plafond; g.a = Math.max(g.a, g.de + 15);
  };
  geant(1986, 1993, ri(9, 12)); geant(2003, 2009, ri(14, 17));

  const T = CHELEMS.map(n => w.calendar.find(t => t.name === n)).filter(Boolean);
  for (let an = DEBUT; an < BAL.startYear; an++) T.forEach(t => {
    const pool = champs.filter(c => an >= c.de + 1 && an <= c.a && c.s < c.plafond);
    if (!pool.length || t.history[an]) return;
    const poids = c => c.force * c.surf[t.surf] * (an < c.de + 3 || an > c.a - 2 ? 0.35 : 1);
    let r = R() * pool.reduce((x, c) => x + poids(c), 0), g = pool[pool.length - 1];
    for (const c of pool){ r -= poids(c); if (r <= 0){ g = c; break; } }
    t.history[an] = g.n; g.s++; g.g[t.name] = (g.g[t.name] || 0) + 1;
    g.vieux = Math.max(g.vieux, 18 + an - g.de);
  });

  const leg = champs.filter(c => c.s > 0).map(c => ({
    n: c.n, na: c.na, de: c.de, a: Math.min(c.a, BAL.startYear - 1), s: c.s,
    t: Math.round(c.s * 4.6 + ri(8, 20)), b: 1,
    o: c.s >= 2 ? Math.round(c.s * (13 + R() * 5)) : ri(0, 9), p: 1, _m: Math.max(...Object.values(c.g)), _v: c.vieux
  })).sort((a, b) => b.s - a.s);
  const tete = (f, sens) => leg.slice().sort((a, b) => (f(b) - f(a)) * (sens || 1))[0];
  // Un total de carrière se date de la dernière saison ; une saison record, du sommet.
  const rec = (c, n) => ({ n, nom: c.n, na: c.na, an: c.a });
  const sommet = (c, n) => Object.assign(rec(c, n), { an: Math.min(c.a, c.de + ri(5, 11)) });
  const un = tete(c => c.s), so = tete(c => c.o), st = tete(c => c.t), sm = tete(c => c._m), sv = tete(c => c._v);
  const autre = leg[Math.min(leg.length - 1, ri(1, 3))], jeune = leg[Math.min(leg.length - 1, ri(2, 5))];
  const livre = { r: {
      slam: rec(un, un.s), no1: rec(so, so.o), titres: rec(st, st.t), meme: rec(sm, sm._m),
      saison: sommet(ri(0, 1) ? un : autre, ri(11, 13)), gagnes: sommet(autre, ri(84, 91)),
      age: Object.assign(rec(sv, Math.min(36, Math.max(33, sv._v))), { an: sv.a }),
      jeune: Object.assign(rec(jeune, ri(19, 20)), { an: jeune.de + 2 })
    }, l: leg.slice(0, 14).map(c => { const o = Object.assign({}, c); delete o._m; delete o._v; return o; }), o: {} };
  w.livre = livre;
  return livre;
}

/* Une carrière commencée avant ce livre : on lui écrit le passé, puis on relit les
   vainqueurs des Grands Chelems déjà joués pour y retrouver les champions retirés. */
function rattraper(w){
  creer(w); alleger(w);
  const actifs = new Set(w.players.map(p => p.name)), parNom = {};
  w.calendar.forEach(t => { if (t.tier !== 'slam') return;
    Object.keys(t.history).forEach(y => { const n = t.history[y];
      if (+y < BAL.startYear || actifs.has(n)) return;
      (parNom[n] = parNom[n] || []).push({ name: t.name, year: +y }); }); });
  Object.keys(parNom).forEach(n => {
    const g = parNom[n], an = g.map(x => x.year), m = memeChelem(g), a = Math.max(...an);
    w.livre.l.push({ n, na: '', de: Math.min(...an) - 5, a: Math.min(w.year - 1, a + 2), s: g.length, t: Math.round(g.length * 4.6), o: g.length >= 2 ? g.length * 12 : 0, b: 1 });
    if (g.length > w.livre.r.slam.n) w.livre.r.slam = { n: g.length, nom: n, na: '', an: a };
    if (m > w.livre.r.meme.n) w.livre.r.meme = { n: m, nom: n, na: '', an: a };
  });
  w.livre.l.sort((a, b) => prestige(b) - prestige(a));
}

/* Une seule personne détient un record : on ne remplace que si c'est mieux. */
function tenter(w, k, n, p, moi){
  const r = w.livre.r[k];
  if (!n || (r && !mieux(k, n, r.n))) return false;
  w.livre.r[k] = { n, nom: p.name, na: p.nation.id, an: w.year };
  if (moi) w.livre.r[k].moi = 1;
  return true;
}

/* ───────────── Chaque semaine ───────────── */
function semaine(w){
  if (!w.livre) return;
  const L = w.livre, un = w.ranking[0];
  if (un && !un.isHuman){
    L.o[un.id] = (L.o[un.id] || 0) + 1;
    if (L.o[un.id] > ((L.r.no1 || {}).n || 0)) annonce(w, 'no1', L.o[un.id], un);
    if (un.age < ((L.r.jeune || {}).n || 0)) annonce(w, 'jeune', un.age, un);
  }
  w.ranking.slice(0, 40).forEach(p => {
    if (p.isHuman) return;
    if (p.titles.slam > ((L.r.slam || {}).n || 99)) annonce(w, 'slam', p.titles.slam, p);
    const g = grands(p); if (g > ((L.r.titres || {}).n || 999)) annonce(w, 'titres', g, p);
    if (p.slams.length > 3){ const m = memeChelem(p.slams); if (m > ((L.r.meme || {}).n || 99)) annonce(w, 'meme', m, p); }
  });
}
/* Le circuit n'en parle que lorsque le record change de mains. */
function annonce(w, k, n, p){
  const avant = w.livre.r[k];
  if (!tenter(w, k, n, p)) return;
  if (!avant || avant.nom !== p.name)
    World.pushNews(w, T_('RECORD — {x} : {r}, {n}.', { x: p.name, r: T_(DEF(k).nom).toLowerCase(), n }), 'big');
}

/* ───────────── Une carrière s'achève sur le circuit ───────────── */
function retraite(w, p){
  if (!w.livre) return;
  const t = grands(p), o = w.livre.o[p.id] || 0;
  delete w.livre.o[p.id];
  if (!p.titles.slam && p.bestRank !== 1 && t < 14) return;
  const age = p.age, de = w.year - (age - 17);
  w.livre.l.push({ n: p.name, na: p.nation.id, de, a: w.year - 1, s: p.titles.slam, t, o, b: p.bestRank || 1 });
  w.livre.l.sort((a, b) => prestige(b) - prestige(a));
  if (w.livre.l.length > LEGENDES_MAX) w.livre.l.length = LEGENDES_MAX;
}
const prestige = x => x.s * 10 + x.o * 0.06 + x.t * 0.35;

/* ───────────── Le joueur face au livre ───────────── */
function mesNombres(c){
  const me = c.me, S = c.seasons || [], L = c.seasonLog || {};
  const g = l => (l || []).filter(n => GRANDS_TOURNOIS.has(n)).length;
  const no1 = c.ageNo1 || Math.min(...S.filter(s => s.rank === 1).map(s => s.age), 99);
  return { slam: me.titles.slam, no1: c.weeksNo1 || 0, titres: grands(me), meme: memeChelem(me.slams),
           saison: Math.max(0, g(L.titles), ...S.map(s => g(s.titles))),
           gagnes: Math.max(0, L.w || 0, ...S.map(s => s.w || 0)),
           age: Math.max(0, ...me.slams.map(s => s.age || 0)),
           jeune: me.bestRank === 1 && no1 < 99 ? no1 : 0 };
}
/* Renvoie les records que le joueur vient de prendre à quelqu'un d'autre. */
function moi(c){
  const w = c.world; if (!w.livre) return [];
  const mes = mesNombres(c), pris = [];
  Object.keys(w.livre.r).forEach(k => {
    const avant = w.livre.r[k];
    if (!mes[k] || !mieux(k, mes[k], avant.n)) return;
    tenter(w, k, mes[k], c.me, true);
    if (!avant.moi) pris.push({ k, n: mes[k], avant });
  });
  return pris;
}
/* Le tableau des records, avec la place du joueur. part : 0 à 1, où il en est. */
function vue(c){
  const w = c.world; if (!w.livre) return [];
  const mes = mesNombres(c);
  return (typeof LIVRE_RECORDS !== 'undefined' ? LIVRE_RECORDS : []).filter(d => w.livre.r[d.k]).map(d => {
    const r = w.livre.r[d.k], m = mes[d.k];
    return { k: d.k, icon: d.icon, nom: d.nom, ans: !!d.ans, rec: r, moi: m, tenu: !!r.moi,
             part: d.sens === -1 || d.ans ? 0 : Math.min(1, m / r.n) };
  });
}
/* Ce qui est à portée cette année : de quoi donner un but à celui qui a déjà tout gagné. */
function enVue(c){
  const w = c.world; if (!w.livre) return [];
  const L = c.seasonLog || {}, g = (L.titles || []).filter(n => GRANDS_TOURNOIS.has(n)).length;
  return vue(c).filter(x => {
    if (x.tenu || x.ans) return false;
    if (x.k === 'saison'){ x.moi = g; x.part = g / x.rec.n; return g >= 5 && x.part >= 0.5; }
    if (x.k === 'gagnes'){ x.moi = L.w || 0; x.part = x.moi / x.rec.n; return x.part >= 0.7; }
    if (x.k === 'meme') return x.moi >= 3 && x.part >= 0.5;
    if (x.k === 'slam') return x.moi >= 3 && x.part >= 0.4;
    return x.part >= 0.5;
  }).sort((a, b) => b.part - a.part).slice(0, 3);
}

/* ───────────── Les vainqueurs, année après année ───────────── */
function tournois(w){
  const ordre = { slam: 0, finals: 1, olympics: 2, davis: 3, m1000: 4 };
  return w.calendar.filter(t => t.major && ordre[t.tier] != null && t.davisStage !== 'group')
    .sort((a, b) => ordre[a.tier] - ordre[b.tier] || a.week - b.week);
}
function vainqueurs(t, w){
  return Object.keys(t.history || {}).map(Number)
    .filter(y => y < w.year || (y === w.year && t.week < w.week)).sort((a, b) => b - a).map(y => ({ an: y, nom: t.history[y] }));
}
/* On allège la mémoire : pour les petits tournois, seuls les deux derniers vainqueurs restent. */
function alleger(w){
  w.calendar.forEach(t => { if (t.major) return;
    Object.keys(t.history).forEach(y => { if (+y < w.year - 2) delete t.history[y]; }); });
}
/* Actifs ou retirés, les plus grands du moment. */
function legendes(w){
  const act = w.ranking.filter(p => p.titles.slam || p.bestRank === 1 || grands(p) >= 14).map(p => ({
    n: p.name, na: p.nation.id, id: p.id, s: p.titles.slam, t: grands(p), o: (w.livre.o || {})[p.id] || 0, b: p.bestRank, actif: 1, moi: p.isHuman ? 1 : 0 }));
  return w.livre.l.concat(act).sort((a, b) => prestige(b) - prestige(a));
}

return { creer, rattraper, semaine, retraite, moi, vue, enVue, mesNombres, tournois, vainqueurs, alleger, legendes, grands, CHELEMS };
})();
