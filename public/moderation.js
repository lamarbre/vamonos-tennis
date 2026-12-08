/* ═══════════════════════ SIGNALER ET BLOQUER ═══════════════════════
   Le pseudo est le seul texte écrit par un joueur que les autres voient (classement
   mondial, défi du jour, ligues). Chaque ligne d'un autre joueur porte un bouton ⋯ :
   - Signaler : le pseudo part à la modération (masqué d'office au troisième
     signalant, examiné sous 24 h depuis l'administration) ;
   - Bloquer : le joueur disparaît de vos classements, sur cet appareil.
   Les lignes ne portent qu'une marque (h), jamais l'identifiant du joueur.
   S'appuie sur game.js (fullScreen, TR, esc, $) au moment de l'appel. */
const Moderation = (() => {

const CLE = 'vamonos_bloques';
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE) || '[]').filter(b => b && b.h); } catch (e){ return []; } };
const ecrire = l => { try { localStorage.setItem(CLE, JSON.stringify(l.slice(-500))); } catch (e){} };
const estBloque = h => lire().some(b => b.h === h);

const MOTIFS = [
  { id:'insulte',    txt:'Insultant ou grossier' },
  { id:'haine',      txt:'Haineux ou discriminatoire' },
  { id:'sexuel',     txt:'Sexuel ou choquant' },
  { id:'usurpation', txt:'Se fait passer pour quelqu\'un' },
  { id:'autre',      txt:'Autre raison' }
];

/* Les lignes d'un classement, sans les joueurs bloqués. */
function filtrer(rows){
  const b = new Set(lire().map(x => x.h));
  return (rows || []).filter(r => !r.h || !b.has(r.h));
}

/* Le bouton ⋯ d'une ligne (rien sur sa propre ligne). */
function bouton(r){
  if (!r || r.moi || !r.h) return '';
  return `<button type="button" class="mod-btn" data-h="${esc(r.h)}" data-p="${esc(r.pseudo || '')}"
    aria-label="${esc(TR('Signaler ou bloquer ce joueur'))}">⋯</button>`;
}

/* La note sous un classement : comment signaler, et l'accès aux joueurs bloqués. */
function note(){
  const n = lire().length;
  return `<div class="p-meta mod-note">${TR('Un pseudo vous choque ? Touchez ⋯ pour le signaler ou bloquer le joueur.')}${
    n ? ` <button type="button" class="mod-lien" data-mod="bloques">${TR('Joueurs bloqués')} (${n})</button>` : ''}</div>`;
}

/* Branche les boutons d'un écran ; rafraichir() redessine le classement. */
function brancher(racine, rafraichir){
  if (!racine) return;
  racine.querySelectorAll('.mod-btn').forEach(b => b.onclick = e => {
    e.stopPropagation();
    menu(b.dataset.h, b.dataset.p, rafraichir);
  });
  racine.querySelectorAll('[data-mod="bloques"]').forEach(b => b.onclick = () => ecranBloques(rafraichir));
}

/* Une feuille posée en bas de l'écran, fermée par un toucher à côté. */
function feuille(html){
  fermer();
  const v = document.createElement('div');
  v.className = 'tuto mod-voile'; v.id = 'mod-voile';
  v.innerHTML = `<div class="tuto-c mod-c" role="dialog" aria-modal="true">${html}</div>`;
  v.onclick = e => { if (e.target === v) fermer(); };
  document.body.appendChild(v);
  return v;
}
function fermer(){ const v = document.getElementById('mod-voile'); if (v) v.remove(); }

function menu(h, pseudo, rafraichir){
  const nom = pseudo ? esc(pseudo) : '—';
  const v = feuille(`<div class="mod-t">${nom}</div>
    <button type="button" class="btn btn-ghost" id="mod-sig">🚩 ${TR('Signaler ce pseudo')}</button>
    <button type="button" class="btn btn-ghost" id="mod-blo">🚫 ${TR('Bloquer ce joueur')}</button>
    <button type="button" class="btn-mini mod-annuler" id="mod-non">${TR('Annuler')}</button>`);
  v.querySelector('#mod-non').onclick = fermer;
  v.querySelector('#mod-sig').onclick = () => signaler(h, pseudo, rafraichir);
  v.querySelector('#mod-blo').onclick = () => bloquer(h, pseudo, rafraichir);
}

function signaler(h, pseudo, rafraichir){
  const v = feuille(`<div class="mod-t">${TR('Pourquoi signaler ce pseudo ?')}</div>
    ${MOTIFS.map(m => `<button type="button" class="btn btn-ghost mod-motif" data-m="${m.id}">${TR(m.txt)}</button>`).join('')}
    <button type="button" class="btn-mini mod-annuler" id="mod-non">${TR('Annuler')}</button>`);
  v.querySelector('#mod-non').onclick = fermer;
  v.querySelectorAll('.mod-motif').forEach(b => b.onclick = () => {
    v.querySelectorAll('button').forEach(x => x.disabled = true);
    fetch('/api/signaler', { method:'POST', headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ h, pseudo, motif: b.dataset.m, joueur: (window.Stats && Stats.id) || '' }) })
      .then(r => r.ok ? r.json() : Promise.reject(r.status))
      .then(() => merci(h, pseudo, rafraichir))
      .catch(() => {
        const t = v.querySelector('.mod-t');
        if (t) t.textContent = TR('Signalement impossible pour l\'instant. Réessayez plus tard.');
        v.querySelectorAll('button').forEach(x => x.disabled = false);
      });
  });
}

function merci(h, pseudo, rafraichir){
  const v = feuille(`<div class="mod-t">${TR('Merci, c\'est signalé.')}</div>
    <div class="mod-d">${TR('Notre équipe examine chaque signalement sous 24 heures. Un pseudo jugé inacceptable est masqué pour tout le monde.')}</div>
    ${estBloque(h) ? '' : `<button type="button" class="btn btn-ghost" id="mod-blo">🚫 ${TR('Bloquer aussi ce joueur')}</button>`}
    <button type="button" class="btn btn-primary" id="mod-ok">${TR('OK')}</button>`);
  v.querySelector('#mod-ok').onclick = fermer;
  const b = v.querySelector('#mod-blo'); if (b) b.onclick = () => bloquer(h, pseudo, rafraichir);
}

function bloquer(h, pseudo, rafraichir){
  if (!estBloque(h)) ecrire(lire().concat([{ h, p: String(pseudo || '').slice(0, 24), quand: Date.now() }]));
  const v = feuille(`<div class="mod-t">${TR('Joueur bloqué')}</div>
    <div class="mod-d">${TR('Il n\'apparaîtra plus dans vos classements sur cet appareil. Vous pouvez le débloquer à tout moment depuis « Joueurs bloqués », sous les classements.')}</div>
    <button type="button" class="btn btn-primary" id="mod-ok">${TR('OK')}</button>`);
  v.querySelector('#mod-ok').onclick = () => { fermer(); if (rafraichir) rafraichir(); };
}

function ecranBloques(rafraichir){
  const dessiner = () => {
    const l = lire();
    const v = feuille(`<div class="mod-t">${TR('Joueurs bloqués')}</div>
      ${l.length ? l.map(b => `<div class="mod-ligne"><span>${esc(b.p || '—')}</span>
        <button type="button" class="btn-mini" data-h="${esc(b.h)}">${TR('Débloquer')}</button></div>`).join('')
        : `<div class="mod-d">${TR('Aucun joueur bloqué.')}</div>`}
      <button type="button" class="btn btn-primary" id="mod-ok">${TR('OK')}</button>`);
    v.querySelector('#mod-ok').onclick = () => { fermer(); if (rafraichir) rafraichir(); };
    v.querySelectorAll('.mod-ligne .btn-mini').forEach(b => b.onclick = () => {
      ecrire(lire().filter(x => x.h !== b.dataset.h)); dessiner();
    });
  };
  dessiner();
}

return { filtrer, bouton, note, brancher, fermer, get bloques(){ return lire().length; } };
})();
window.Moderation = Moderation;
