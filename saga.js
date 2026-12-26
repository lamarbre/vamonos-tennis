/* ══════════════════════════════════════════════════════════════════════════
   VAMONOS TENNIS — Ce qui relie les saisons entre elles

   Les écrans de la grande mise à jour : le livre du circuit, la fiche d'un joueur, la
   dernière saison et le dernier match, les retrouvailles après une absence, l'annonce
   des badges et des records. Les règles sont dans career.js et livre.js ; ici, on montre.
   Chargé avant game.js, dont il utilise les outils ($, G, TR, fullScreen…) à l'appel.
   ══════════════════════════════════════════════════════════════════════════ */

const Saga = (() => {

const natDe = id => (NATIONS.find(n => n.id === id) || {}).flag || '';
const pluriel = (n, un, des) => n > 1 ? des : un;

/* ═════════ Les annonces ═════════
   Un petit panneau en haut de l'écran, quelques secondes, jamais sur un bouton. */
let file = [], enCours = false;
function annonce(icone, titre, texte){
  file.push({ icone, titre, texte, t:Date.now() });
  if (!enCours) suivante();
}
/* Une annonce qui a trop attendu n'a plus rien à voir avec ce qui est à l'écran. */
const taire = () => { file = []; };
function suivante(){
  file = file.filter(x => Date.now() - x.t < 12e3);
  const a = file.shift(); if (!a){ enCours = false; return; }
  enCours = true;
  const d = document.createElement('div');
  d.className = 'annonce'; d.setAttribute('role', 'status');
  d.innerHTML = `<span class="an-i">${a.icone}</span><span><b>${esc(a.titre)}</b><span>${esc(a.texte || '')}</span></span>`;
  document.body.appendChild(d);
  let fini = false;
  const fermer = () => { if (fini) return; fini = true; d.classList.remove('vu'); setTimeout(() => { d.remove(); suivante(); }, 260); };
  d.onclick = fermer;
  requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add('vu')));
  setTimeout(fermer, 3400);
}

/* Les badges se gardent dès qu'ils sont gagnés, et non plus à la retraite : neuf
   carrières sur dix ne vont pas jusque-là. Jamais pendant le défi du jour. */
function rangerBadges(c){
  const b = Store.get('badges', []), neufs = c.badges.filter(x => !b.includes(x));
  if (neufs.length) Store.set('badges', b.concat(neufs));
  return neufs;
}
function nouveautes(c){
  if (!c || c.defi) return;
  rangerBadges(c);
  const l = c.nouveauxBadges || []; c.nouveauxBadges = [];
  G.badgesSaison = (G.badgesSaison || []).concat(l);
  if (l.length > 2) annonce('🏅', TX('{n} nouveaux badges', { n:l.length }), l.map(id => (BADGES.find(b => b.id === id) || {}).name).filter(Boolean).slice(0, 3).join(' · '));
  else l.forEach(id => { const b = BADGES.find(x => x.id === id); if (b) annonce(b.icon, TR('Nouveau badge') + ' — ' + b.name, b.desc); });
  const vus = c.recordsVus || 0, r = (c.records || []).slice(vus); c.recordsVus = (c.records || []).length;
  r.slice(0, 2).forEach(x => { const d = LIVRE_RECORDS.find(k => k.k === x.k);
    if (d) annonce('📖', TR('Vous entrez dans le livre'), TR(d.nom) + TR(' : ') + x.n); });
}

/* ═════════ Le carnet : la vie du circuit ═════════ */
function noteHtml(n){
  return `<div class="row note"><span class="r-main"><span class="r-t">${esc(Career.texteCarnet(n))}</span>
    <span class="r-s">${TR('semaine')} ${n.week} · ${n.year}</span>${fxHtml(n.fx)}</span></div>`;
}
/* La dernière note, si elle date d'il y a moins de cinq semaines. */
function carnetHtml(c){
  const n = (c.carnet || [])[0], w = c.world; if (!n) return '';
  if ((w.year - n.year) * World.W + w.week - n.week > 5) return '';
  return `<div class="sec">${TR('LE CARNET')}</div><div class="panel">${noteHtml(n)}</div>`;
}

/* ═════════ L'offre d'un sponsor ═════════
   Le même bloc dans l'onglet Équipe et dans le plan de saison Express, où les offres
   arrivaient sans jamais pouvoir être acceptées. */
function sponsorHtml(c){
  const s = c.pendingSponsor; if (!s) return '';
  return `<div class="sec">${TR('OFFRE EN ATTENTE')}</div>
    <div class="inbox-item good"><div class="it">${s.icon} ${s.name}</div>
    <div class="ib">${TX('{m} par an pendant {n} ans.', { m:M$(s.annual), n:s.years })}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:9px">
      <button class="btn btn-primary" id="sp-yes" style="margin:0;font-size:13px;padding:9px">${TR('Accepter')}</button>
      <button class="btn btn-ghost" id="sp-no" style="margin:0;font-size:13px;padding:9px">${TR('Refuser')}</button>
    </div></div>`;
}
function sponsorBrancher(c, redessine){
  if (!c.pendingSponsor || !$('sp-yes')) return;
  $('sp-yes').onclick = () => { const s = c.pendingSponsor;
    c.sponsors.push({ type:s.type, name:s.name, icon:s.icon, annual:s.annual, years:s.years });
    c.pendingSponsor = null; autosave(); redessine(); };
  $('sp-no').onclick = () => { c.pendingSponsor = null; autosave(); redessine(); };
}

/* ═════════ Records en vue ═════════ */
const valeur = x => x.ans ? x.n + ' ' + TR('ans') : x.n;
function recordsEnVue(c){
  if (typeof Livre === 'undefined' || c.defi) return '';
  const l = Livre.enVue(c); if (!l.length) return '';
  return `<div class="sec">${TR('RECORDS EN VUE')}</div><div class="panel">${l.map(x => `<div class="rv">
      <div class="rv-t"><span>${x.icon} ${esc(TR(x.nom))}</span><b>${x.moi} / ${x.rec.n}</b></div>
      <div class="rv-b"><i style="width:${Math.round(x.part * 100)}%"></i></div>
      <div class="rv-d">${TR('Détenteur')}${TR(' : ')}${natDe(x.rec.na)} ${esc(x.rec.nom)}</div></div>`).join('')}</div>`;
}

/* ═════════ La relève ═════════ */
function releveHtml(c){
  const p = c.releve; if (!p || p.retired) return '';
  const h = c.h2h[p.id], d = c.me.rank - p.rank;
  const mot = d > 0 ? TR('Cette fois, c\'est vous qui regardez vers le haut.')
    : p.rank <= 100 ? TR('L\'écart se réduit saison après saison.')
    : TR('Tout le monde connaît déjà son nom. Le classement suivra.');
  return `<div class="panel fiche-mini"><div class="fiche-visage">${visageSvg(lookPnj(p), 56)}</div>
    <div><div class="r-t">🌱 ${esc(p.name)} ${p.nation.flag}</div>
    <div class="r-s">#${p.rank} · ${p.age} ${TR('ans')} · ${esc(p.style.short)}${h ? ` · ${TR('face à face')} ${h.w}–${h.l}` : ''}<br>${mot}</div></div></div>`;
}

/* ═════════ Les blocs du bilan de saison, communs aux deux rythmes ═════════ */
function bilanHtml(c, s){
  let h = '';
  const rec = (c.records || []).filter(x => x.an === s.year);
  if (rec.length) h += `<div class="sec">${TR('VOUS ENTREZ DANS LE LIVRE')}</div><div class="panel livre-or">${rec.map(x => {
      const d = LIVRE_RECORDS.find(k => k.k === x.k) || {};
      return `<div class="row"><span class="r-main"><span class="r-t">${d.icon || '📖'} ${esc(TR(d.nom || ''))}</span></span><span class="r-v">${x.n}</span></div>`; }).join('')}</div>`;
  const b = (G.badgesSaison || []).map(id => BADGES.find(x => x.id === id)).filter(Boolean);
  if (b.length) h += `<div class="sec">${TR('NOUVEAUX BADGES')}</div><div class="badge-grid">${b.map(x =>
      `<div class="badge"><span class="bi">${x.icon}</span><div class="bn">${x.name}</div><div class="bd">${x.desc}</div></div>`).join('')}</div>`;
  const notes = (c.carnet || []).filter(n => n.year === s.year).slice(0, 3);
  if (notes.length) h += `<div class="sec">${TR('LA VIE DU CIRCUIT')}</div><div class="panel">${notes.map(noteHtml).join('')}</div>`;
  const rl = releveHtml(c);
  if (rl) h += `<div class="sec">${TR('LA RELÈVE')}</div>${rl}`;
  return h;
}

/* ═════════ La dernière saison ═════════ */
const finie = c => c.me.age > BAL.ageMax || !!c.flags.wants_retire || (c.derniere && c.derniere < c.world.year);
const encorePossible = c => !c.flags.wants_retire && !c.flags.ruine && c.me.age <= BAL.ageMax && !(c.sursis > 0);

function derniereHtml(c){
  if (c.defi) return '';
  if (c.derniere === c.world.year) return `<div class="panel derniere"><div class="r-t">👋 ${TR('Votre dernière saison')}</div>
      <div class="r-s">${TR('C\'est annoncé. Vous jouerez davantage de matchs en main cette année, et le tout dernier sera pour vous.')}</div>
      ${c.flags.wants_retire ? '' : `<button class="btn-mini" id="der-non" type="button">${TR('Revenir sur ma décision')}</button>`}</div>`;
  if (!Career.peutAnnoncer(c)) return '';
  return `<button class="btn btn-ghost" id="der-oui">👋 ${TR('ANNONCER MA DERNIÈRE SAISON')}</button>`;
}
function derniereBrancher(c, redessine){
  if ($('der-oui')) $('der-oui').onclick = () => {
    if (!confirm(TR('Annoncer que cette saison sera la dernière ?\n\nElle se joue jusqu\'au bout, et vous pourrez encore changer d\'avis.'))) return;
    Career.annoncerDerniere(c); if (window.Stats) Stats.evt('derniere_saison', String(c.me.age)); autosave(); redessine();
  };
  if ($('der-non')) $('der-non').onclick = () => { c.derniere = 0; autosave(); redessine(); };
}

/* Toute fin de carrière passe par ici. La ruine et le défi du jour n'ont pas droit au
   dernier match ; une carrière sans une seule saison non plus. */
function raccrocher(){
  const c = G.c;
  taire();
  if (!c || c.defi || c.flags.ruine || !(c.seasons || []).length) return endCareer();
  dernierMatch();
}

/* ═════════ Le dernier match ═════════ */
function dernierMatch(){
  const c = G.c, surf = Career.bestSurf(c);
  if (!G.adieu || G.adieu.c !== c) G.adieu = Object.assign({ c, surf }, Career.dernierAdversaire(c, surf));
  const a = G.adieu, p = a.p, v = { x:p.name, n:a.h2h ? a.h2h.w + a.h2h.l : 0 };
  const mot = { rival:  TX('On vous a demandé contre qui. Vous n\'avez pas réfléchi longtemps.', v),
                ancien: TX('{x} ne joue plus depuis longtemps. Pour ce soir, {x} a retrouvé ses raquettes au fond du garage.', v),
                releve: TX('Vous pouviez choisir quelqu\'un de votre âge. Vous avez choisi la suite.', v),
                croise: TX('Vous avez joué {n} fois l\'un contre l\'autre sans jamais vraiment vous parler. Ce sera ce soir.', v) }[a.role];
  if (window.Stats) Stats.voir('dernier-match');
  setSurface(surf);
  fullScreen(`<div class="mh surf-${surf}">
      <div class="mh-court">${courtSvg(surf, { h:58 })}</div>
      <div class="mh-top">${TR('SOIRÉE D\'ADIEU')} · ${esc(SURFACES[surf].name.toUpperCase())}</div>
      <div class="week-what" style="margin-top:4px">${TR('Votre dernier match')}</div>
      <div class="week-why">${TR('Un seul match, au meilleur des trois sets. Il ne compte pour aucun classement. C\'est pour ça que tout le monde est venu.')}</div></div>
    <div class="panel fiche-mini"><div class="fiche-visage">${visageSvg(lookPnj(p), 72)}</div>
      <div><div class="r-t">${esc(p.name)} ${p.nation.flag}</div>
      <div class="r-s">${a.h2h ? `${TR('Face à face')} ${a.h2h.w}–${a.h2h.l}<br>` : ''}${mot}</div></div></div>
    <button class="btn btn-primary" id="ad-jouer">${TR('ENTRER SUR LE COURT')}</button>
    ${encorePossible(c) ? `<button class="btn btn-ghost" id="ad-encore">🎾 ${TR('ENCORE UNE SAISON')}</button>` : ''}
    <button class="btn btn-ghost" id="ad-partir">${TR('PARTIR SANS JOUER')}</button>`);
  $('ad-partir').onclick = () => { G.adieu = null; setSurface(''); endCareer(); };
  if ($('ad-encore')) $('ad-encore').onclick = () => {
    Career.seRaviser(c); G.adieu = null; setSurface(''); autosave(true);
    c.mode === 'express' ? (c.express && c.express.year === c.world.year ? exRun() : exPlan()) : setTab('week');
  };
  $('ad-jouer').onclick = () => {
    const m = creeMatch(c.me, p, { surface:surf, bo5:false, tournament:TR('Votre dernier match'), round:'',
      tacticA:Career.scout(c, p, surf).tactic, fatigueA:0, fatigueB:0, clutchBonus:0 });
    m.maxMoments = 5; m.adieu = true;
    G.match = m; G.exMatch = true;          // on ne joue que les points qui comptent, dans les deux rythmes
    if (window.Stats) Stats.voir('match');
    MatchEngine.playAll(m); renderMatch(); show('sc-match');
  };
}
function finAdieu(m, gagne){
  const c = G.c;
  c.adieu = { nom:m.p[1].name, gagne, score:MatchEngine.scoreLine(m, 0).replace(/-/g, '\u2011') };   // un score ne se coupe pas en deux
  G.match = null; G.exMatch = false; G.adieu = null; setSurface('');
  endCareer();
}

/* ═════════ Le nom de la carrière ═════════ */
function finHtml(c, fin){
  if (!fin) return '';
  const a = c.adieu, ep = Career.epilogues(c);
  const tenus = typeof Livre !== 'undefined' ? Livre.vue(c).filter(x => x.tenu) : [];
  const lignes = [];
  if (a) lignes.push(a.gagne ? TX('Votre dernier match, contre {x} : gagné, {s}. Vous avez rendu la raquette avant qu\'on vous la demande.', { x:a.nom, s:a.score })
                             : TX('Votre dernier match, contre {x} : perdu, {s}. Personne n\'a quitté le stade avant vous.', { x:a.nom, s:a.score }));
  ep.forEach(t => lignes.push(t));
  return `<div class="fin-carte"><div class="fin-i">${fin.icon}</div><div class="fin-n">${esc(fin.nom)}</div>
      <p>${esc(fin.txt)}</p></div>
    ${lignes.length ? `<div class="sec">${TR('ET APRÈS')}</div><div class="panel">${lignes.map(t => `<div class="scnote">${esc(t)}</div>`).join('')}</div>` : ''}
    ${tenus.length ? `<div class="sec">${TR('VOS RECORDS DANS LE LIVRE')}</div><div class="panel livre-or">${tenus.map(x =>
      `<div class="row"><span class="r-main"><span class="r-t">${x.icon} ${esc(TR(x.nom))}</span></span><span class="r-v">${valeur(Object.assign({ ans:x.ans }, x.rec))}</span></div>`).join('')}</div>` : ''}`;
}
/* Au palmarès : les fins déjà vécues, et celles qui restent à découvrir. */
function finsHtml(list){
  const par = {}; list.forEach(p => { if (p.fin && !par[p.fin]) par[p.fin] = p; });
  const n = Object.keys(par).length; if (!n) return '';
  return `<div class="sec">${TR('VOS FINS DE CARRIÈRE')} · ${n}/${FINS.length}</div><div class="badge-grid">${FINS.map(f => {
    const p = par[f.id];
    return `<div class="badge${p ? '' : ' locked'}"><span class="bi">${p ? f.icon : '🔒'}</span>
      <div class="bn">${p ? esc(TR(p.g === 'w' && f.nomF || f.nom)) : '???'}</div>${p ? `<div class="bd">${esc(p.name)}</div>` : ''}</div>`; }).join('')}</div>`;
}

/* ═════════ Le livre du circuit ═════════ */
function livre(retour){
  const c = G.c, w = c && c.world;
  if (!w || !w.livre) return retour && retour();
  if (window.Stats) Stats.voir('livre');
  const moi = c.me.name, ligneRec = x => {
    const r = x.rec, tenu = x.tenu;
    return `<div class="row${tenu ? ' tenu' : ''}"><span class="r-main"><span class="r-t">${x.icon} ${esc(TR(x.nom))}</span>
      <span class="r-s">${tenu ? '★ ' : ''}${natDe(r.na)} ${esc(r.nom)} · ${r.an}${!tenu && x.moi ? ` · ${TR('Vous')}${TR(' : ')}${valeur({ ans:x.ans, n:x.moi })}` : ''}</span></span>
      <span class="r-v">${valeur({ ans:x.ans, n:r.n })}</span></div>`; };
  const tournoi = t => { const v = Livre.vainqueurs(t, w); if (!v.length) return '';
    const nomDe = n => t.tier === 'davis' ? TR(n) : n;
    return `<details class="lt"><summary><span><span class="dot ${t.surf}"></span> ${esc(t.tier === 'davis' ? TR('Coupe Davis') : nomTournoi(t.name))}</span>
        <span class="lt-d">${v[0].an} · ${esc(nomDe(v[0].nom))}</span></summary>
      <div class="lt-l">${v.slice(0, 40).map(x => `<div class="${x.nom === moi ? 'me' : ''}"><i>${x.an}</i> ${esc(nomDe(x.nom))}</div>`).join('')}</div></details>`; };
  const leg = Livre.legendes(w).slice(0, 25);
  fullScreen(`<div class="week-hero"><div class="week-when">${TR('LE LIVRE DU CIRCUIT')}</div>
      <div class="week-what">${TR('Ceux qui ont écrit l\'histoire')}</div>
      <div class="week-why">${TR('Les records, les vainqueurs et les légendes de votre circuit. Il se remplit chaque semaine, avec ou sans vous.')}</div></div>
    <div class="sec">${TR('LES RECORDS')}</div><div class="panel">${Livre.vue(c).map(ligneRec).join('')}</div>
    <div class="sec">${TR('LES VAINQUEURS')}</div><div class="panel lts">${Livre.tournois(w).map(tournoi).join('')}</div>
    <div class="sec">${TR('LES LÉGENDES')}</div><div class="panel">${leg.map((x, i) => `<div class="draw-line${x.moi ? ' me' : ''}${x.id && !x.moi ? ' pj' : ''}"${x.id && !x.moi ? ` data-pj="${x.id}"` : ''}>
        <span class="dl-r">${i + 1}</span>
        <span style="min-width:0"><span class="rg-nom">${natDe(x.na)} ${esc(x.n)}</span>
          <span class="rg-meta">${x.actif ? TR('en activité') : x.de + '–' + x.a} · ${x.t} ${pluriel(x.t, TR('titre'), TR('titres'))}${(x.moi ? c.weeksNo1 : x.o) ? ' · ' + (x.moi ? c.weeksNo1 : x.o) + ' ' + TR('sem. n°1') : ''}</span></span>
        <span class="r-v">${x.s} ${TR('GC')}</span></div>`).join('')}</div>`, retour);
  document.querySelectorAll('#full-body [data-pj]').forEach(b => b.onclick = () => fiche(b.dataset.pj, () => livre(retour)));
}

/* ═════════ La fiche d'un joueur du circuit ═════════ */
function tourNom(n){ return n < 0 ? TR('Qualifications') : n === 0 ? '' : Career.roundName({ rounds:n }, 0); }
function fiche(id, retour){
  const c = G.c, p = c.world.players.find(x => String(x.id) === String(id)); if (!p) return;
  const h = c.h2h[p.id], f = c.me.gender === 'w', no1 = ((c.world.livre || {}).o || {})[p.id] || 0;
  fullScreen(`<div class="fiche"><div class="week-when">#${p.rank} ${TR('mondial')}</div>
      <div class="fiche-visage">${visageSvg(lookPnj(p), 104)}</div>
      <div class="week-what">${esc(p.name)} ${p.nation.flag}</div>
      <div class="week-why">${p.age} ${TR('ans')} · ${esc(p.style.name)} · ${p.hand === 'G' ? TR('gaucher') : TR('droitier')}${
        p.id === c.rival.id ? ' · ⚔️ ' + TR('votre rival') : c.releve && c.releve.id === p.id ? ' · 🌱 ' + TR('la relève') : ''}</div></div>
    <div class="stat-grid">
      <div class="sg"><b>#${p.bestRank || p.rank}</b><span>${TR('AU MIEUX')}</span></div>
      <div class="sg"><b>${Livre.grands(p)}</b><span>${TR('TITRES')}</span></div>
      <div class="sg"><b>${p.titles.slam}</b><span>${TR('CHELEMS')}</span></div>
      <div class="sg"><b>${no1}</b><span>${TR('SEM. N°1')}</span></div></div>
    ${p.slams.length ? `<div class="panel"><div class="p-meta">${p.slams.map(s => nomTournoi(s.name) + ' ' + s.year).join(' · ')}</div></div>` : ''}
    <div class="sec">${TR('FACE À VOUS')}</div>
    ${h ? `<div class="panel"><div class="row"><span class="r-main"><span class="r-t">${TR('Face à face')}</span></span>
        <span class="r-v" style="color:${h.w > h.l ? 'var(--good)' : h.w < h.l ? 'var(--bad)' : 'var(--txt2)'}">${h.w}–${h.l}</span></div>
        ${(h.m || []).map(x => `<div class="draw-line"><span class="dl-r">${x[0]}</span><span>${esc(nomTournoi(x[1]))}${x[2] ? ` <span class="seed">${esc(tourNom(x[2]))}</span>` : ''}</span>
          <span class="r-v ${x[3] ? 'dl-w' : 'dl-l'}">${x[3] ? TR('gagné') : TR('perdu')}</span></div>`).join('')}</div>`
      : `<div class="empty">${f ? TR('Vous ne l\'avez encore jamais affrontée.') : TR('Vous ne l\'avez encore jamais affronté.')}</div>`}`, retour);
}

/* ═════════ Les retrouvailles ═════════
   Après trois jours d'absence, on ne sait plus où l'on en était. On le dit en un écran. */
const ABSENCE = 3;
function absence(sv){
  const t = (sv && sv.stamp) || 0;
  return t ? Math.floor((Date.now() - t) / 864e5) : 0;
}
function retour(c, jours, suite){
  const s = (c.seasons || [])[c.seasons.length - 1], w = c.world, ob = c.objective, r = c.rival;
  const der = ((c.express && c.express.year === w.year && c.express.log) || []).slice(-3);
  const suivant = c.mode === 'express' && !(c.express && c.express.year === w.year)
    ? TX('Prochaine étape : votre plan pour {a}.', { a:w.year })
    : TX('Prochaine étape : la semaine {s} de la saison {a}.', { s:w.week, a:w.year });
  c.retour = 1;                                   // le premier adversaire de la reprise sera à portée
  if (window.Stats) Stats.evt('retour', String(jours));
  fullScreen(`<div class="fiche"><div class="week-when">${TR('OÙ EN ÉTIEZ-VOUS ?')}</div>
      <div class="fiche-visage">${visageSvg(lookDe(c), 104)}</div>
      <div class="week-what">${esc(c.me.name)} ${c.me.nation.flag}</div>
      <div class="week-why">${TX('{n} jours sans jouer. Rien n\'a bougé ici : on vous a gardé la place.', { n:jours })}</div></div>
    <div class="stat-grid">
      <div class="sg"><b>#${c.me.rank}</b><span>${TR('MONDIAL')}</span></div>
      <div class="sg"><b>${c.me.age}</b><span>${TR('ANS')}</span></div>
      <div class="sg"><b>${Livre.grands(c.me) + c.me.titles.ch + c.me.titles.itf}</b><span>${TR('TITRES')}</span></div>
      <div class="sg"><b>${M$(c.money)}</b><span>${TR('EN CAISSE')}</span></div></div>
    <div class="panel">
      ${s ? `<div class="scnote">${TX('Fin de la saison {a} : #{r} mondial, titres : {t}.', { a:s.year, r:s.rank, t:s.titles.length })}</div>` : ''}
      ${der.map(x => `<div class="scnote">${esc(nomTournoi(x.name))}${TR(' : ')}${esc(TR(x.res))}</div>`).join('')}
      ${ob ? `<div class="scnote">🎯 ${esc(ob.label)}</div>` : ''}
      ${r ? `<div class="scnote">⚔️ ${TX('{x} est #{r} mondial.', { x:r.name, r:r.rank })}</div>` : ''}
      <div class="scnote good">${suivant}</div></div>
    <button class="btn btn-primary" id="rt-ok">${TR('REPRENDRE')}</button>`, home);
  $('rt-ok').onclick = suite;
}

return { annonce, taire, nouveautes, rangerBadges, carnetHtml, sponsorHtml, sponsorBrancher, recordsEnVue, releveHtml, bilanHtml,
         finie, derniereHtml, derniereBrancher, raccrocher, dernierMatch, finAdieu, finHtml, finsHtml,
         livre, fiche, absence, retour, ABSENCE };
})();
