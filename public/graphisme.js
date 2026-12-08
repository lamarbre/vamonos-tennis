/* ═══════════════════════ GRAPHISME ═══════════════════════
   Ce qui se voit : les trophées (dessinés en SVG, aucun fichier à charger),
   la vitrine qui les range, la fête quand on soulève une coupe, et l'atelier
   où l'on règle l'apparence de son joueur. Chargé avant game.js ; les fonctions
   de game.js (visageSvg, TR…) ne sont appelées qu'à l'exécution. */
const Graph = (() => {

/* ───────────── Les métaux ───────────── */
const METAUX = {
  or:     ['#FFF1B8', '#F2C94C', '#B7861B'],
  argent: ['#FFFFFF', '#D5DCE3', '#8C98A5'],
  bronze: ['#FBD2A8', '#D9894A', '#8E4F1F']
};
let uid = 0;

/* Les catégories de titres, de la plus prestigieuse à la plus modeste.
   La clé est celle de c.me.titles. */
const CATS = [
  { k:'slam',   forme:'coupe',   metal:'or',     nom:'Grands Chelems' },
  { k:'finals', forme:'globe',   metal:'or',     nom:'Masters' },
  { k:'m1000',  forme:'coupe',   metal:'argent', nom:'Masters 1000' },
  { k:'atp500', forme:'flute',   metal:'argent', nom:'Série 500' },
  { k:'atp250', forme:'flute',   metal:'bronze', nom:'Série 250' },
  { k:'ch',     forme:'plateau', metal:'argent', nom:'Challengers' },
  { k:'itf',    forme:'medaille',metal:'bronze', nom:'ITF' }
];
/* Le niveau d'un tournoi (tour.js) donne la catégorie de son trophée. */
function catDe(tier){
  if (/^itf/.test(tier)) return 'itf';
  if (/^ch/.test(tier)) return 'ch';
  return CATS.some(c => c.k === tier) ? tier : 'atp250';
}

/* ───────────── Un trophée ─────────────
   viewBox 0 0 64 64. `eteint` : la silhouette d'un trophée pas encore gagné. */
function trophee(k, taille, eteint){
  const cat = CATS.find(c => c.k === k) || CATS[4];
  const id = 'tg' + (++uid);
  const m = METAUX[cat.metal];
  const def = eteint ? '' : `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${m[0]}"/><stop offset=".45" stop-color="${m[1]}"/><stop offset="1" stop-color="${m[2]}"/></linearGradient></defs>`;
  const f = eteint ? 'rgba(255,255,255,.10)' : `url(#${id})`;
  const reflet = eteint ? '' : `<path d="M24 14 Q22 24 26 32" stroke="#fff" stroke-width="2" fill="none" opacity=".55" stroke-linecap="round"/>`;
  const socle = `<rect x="20" y="52" width="24" height="7" rx="1.5" fill="${eteint ? 'rgba(255,255,255,.08)' : '#2B2118'}"/>
    <rect x="23" y="54.5" width="18" height="2" rx="1" fill="${eteint ? 'transparent' : m[1]}" opacity=".7"/>`;
  let corps;
  switch (cat.forme){
    case 'coupe': corps = `
      <path d="M14 14 Q6 14 7 22 Q8 30 19 32" stroke="${f}" stroke-width="3.2" fill="none"/>
      <path d="M50 14 Q58 14 57 22 Q56 30 45 32" stroke="${f}" stroke-width="3.2" fill="none"/>
      <path d="M16 9 H48 Q48 34 34 38 V45 H30 V38 Q16 34 16 9Z" fill="${f}"/>
      <path d="M24 45 H40 L42 52 H22Z" fill="${f}"/>${reflet}`; break;
    case 'globe': corps = `
      <circle cx="32" cy="22" r="14" fill="${f}"/>
      <path d="M18 22 H46 M32 8 V36 M21 13 Q32 19 43 13 M21 31 Q32 25 43 31" stroke="${eteint ? 'transparent' : m[2]}" stroke-width="1.2" fill="none" opacity=".7"/>
      <path d="M29 36 H35 V45 H29Z" fill="${f}"/><path d="M23 45 H41 L43 52 H21Z" fill="${f}"/>
      ${eteint ? '' : '<circle cx="27" cy="17" r="3" fill="#fff" opacity=".5"/>'}`; break;
    case 'flute': corps = `
      <path d="M22 6 H42 Q41 26 34 32 V45 H30 V32 Q23 26 22 6Z" fill="${f}"/>
      <path d="M25 45 H39 L41 52 H23Z" fill="${f}"/>
      ${eteint ? '' : '<path d="M27 9 Q26 19 29 26" stroke="#fff" stroke-width="1.8" fill="none" opacity=".55" stroke-linecap="round"/>'}`; break;
    case 'plateau': corps = `
      <ellipse cx="32" cy="27" rx="22" ry="22" fill="${f}"/>
      <ellipse cx="32" cy="27" rx="15" ry="15" fill="none" stroke="${eteint ? 'transparent' : m[2]}" stroke-width="1.5" opacity=".7"/>
      <ellipse cx="32" cy="27" rx="7" ry="7" fill="${eteint ? 'transparent' : m[0]}" opacity=".6"/>
      <path d="M29 48 H35 V52 H29Z" fill="${f}"/>`; break;
    default: /* médaille */ corps = `
      <path d="M22 4 L30 24 H34 L42 4 H35 L32 14 L29 4Z" fill="${eteint ? 'rgba(255,255,255,.08)' : '#2E7BE6'}"/>
      <circle cx="32" cy="36" r="14" fill="${f}"/>
      <circle cx="32" cy="36" r="9.5" fill="none" stroke="${eteint ? 'transparent' : m[2]}" stroke-width="1.4" opacity=".8"/>
      ${eteint ? '' : '<path d="M28 33 L32 29 L36 33 L32 43Z" fill="#fff" opacity=".35"/>'}`;
  }
  return `<svg class="trophee" viewBox="0 0 64 64" width="${taille}" height="${taille}" aria-hidden="true">${def}${corps}${cat.forme === 'plateau' || cat.forme === 'medaille' ? '' : socle}</svg>`;
}

/* ───────────── La vitrine ─────────────
   Les sept trophées du circuit, rangés sur deux étagères. Ceux qu'on n'a pas
   encore gagnés restent en silhouette : on voit ce qui manque. */
function vitrine(titres){
  titres = titres || {};
  const total = CATS.reduce((s, c) => s + (titres[c.k] || 0), 0);
  const case_ = c => {
    const n = titres[c.k] || 0;
    return `<div class="vt-case${n ? '' : ' vide'}">${trophee(c.k, 54, !n)}
      ${n > 1 ? `<span class="vt-n">×${n}</span>` : ''}
      <span class="vt-nom">${esc(TR(c.nom))}</span></div>`;
  };
  return `<div class="vitrine">
    <div class="vt-etagere">${CATS.slice(0, 3).map(case_).join('')}</div>
    <div class="vt-etagere">${CATS.slice(3).map(case_).join('')}</div>
    <div class="vt-pied">${total ? `${total} ${total > 1 ? TR('titres') : TR('titre')}` : TR('La vitrine attend son premier trophée.')}</div>
  </div>`;
}

/* ───────────── La fête du titre ─────────────
   Des confettis qui tombent une fois, la coupe, le visage. Rien ne bouge si le
   téléphone demande moins d'animations. */
function confettis(n){
  const calme = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calme) return '';
  const cols = ['#F2C94C', '#4AC878', '#2E7BE6', '#E8433A', '#FFFFFF', '#A855F7'];
  let h = '';
  for (let i = 0; i < (n || 42); i++){
    const l = Math.random() * 100, d = (Math.random() * 1.4).toFixed(2), t = (2.4 + Math.random() * 1.8).toFixed(2);
    const r = Math.round(Math.random() * 360), w = 5 + Math.round(Math.random() * 6);
    h += `<i style="left:${l}%;width:${w}px;height:${Math.round(w * 1.6)}px;background:${cols[i % cols.length]};animation-delay:${d}s;animation-duration:${t}s;transform:rotate(${r}deg)"></i>`;
  }
  return `<div class="confettis" aria-hidden="true">${h}</div>`;
}
function feteTitre(o){
  /* o : { look, nom, tournoi, niveau, surf, annee, cat } */
  return `<div class="fete surf-${o.surf || 'hard'}">${confettis()}
    <div class="fete-quand">${esc(TR('VAINQUEUR DU TOURNOI'))}</div>
    <div class="fete-coupe">${trophee(o.cat, 132)}</div>
    <div class="fete-titre">${esc(o.tournoi)}</div>
    <div class="fete-sous">${esc(o.niveau)} · ${o.annee}</div>
    ${o.look ? `<div class="fete-visage">${visageSvg(o.look, 64)}</div>` : ''}
    <div class="fete-nom">${esc(o.nom)}</div>
  </div>`;
}

/* ───────────── L'image du titre, à partager ─────────────
   Même famille que la carte de carrière (share.js) : fond sombre, la coupe au
   centre, la couleur de la surface en bandeau. Asynchrone : le trophée SVG est
   d'abord converti en image. */
const COUL_SURF = { clay:'#D6673A', hard:'#2E7BE6', grass:'#43A65A' };
function carteTitre(o){
  return new Promise(resolve => {
    const W = 1080, H = 1350;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d');
    const teinte = COUL_SURF[o.surf] || COUL_SURF.hard;
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0A1A13'); g.addColorStop(1, '#101E2C');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = teinte; x.globalAlpha = 0.18;
    x.beginPath(); x.arc(W / 2, 520, 430, 0, Math.PI * 2); x.fill();
    x.globalAlpha = 1; x.fillRect(0, 0, W, 12);
    const T = (t, px, py, size, col, poids) => {
      x.font = `${poids || 400} ${size}px "Segoe UI", system-ui, sans-serif`;
      x.fillStyle = col; x.textAlign = 'center'; x.fillText(t, px, py);
    };
    const fin = () => {
      T(TR('VAINQUEUR DU TOURNOI'), W / 2, 150, 34, 'rgba(255,255,255,.55)', 700);
      T(o.tournoi, W / 2, 900, 84, '#FFFFFF', 800);
      T(`${o.niveau} · ${o.annee}`, W / 2, 960, 34, teinte, 600);
      if (o.look && typeof dessineVisage === 'function'){ try { dessineVisage(x, o.look, W / 2 - 80, 1010, 160); } catch (e){} }
      T(o.nom, W / 2, 1230, 46, '#FFFFFF', 700);
      x.textAlign = 'left';
      T('VAMONOS TENNIS', W / 2, 1300, 28, '#4AC878', 800);
      resolve(cv);
    };
    try {
      const img = new Image();
      img.onload = () => { x.drawImage(img, W / 2 - 260, 230, 520, 520); fin(); };
      img.onerror = fin;
      const svg = trophee(o.cat, 520).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    } catch (e){ fin(); }
  });
}
function texteTitre(o, url){
  return `🏆 ${o.tournoi} ${o.annee} — ${o.nom}\n${o.niveau}\n${TR('Ma carrière continue sur Vamonos Tennis.')}${url ? '\n' + url : ''}`;
}
/* Partage du titre : image + texte quand le navigateur sait le faire, sinon texte. */
async function partagerTitre(o){
  const url = (typeof Share !== 'undefined' && Share.URL_JEU) || 'https://www.vamonostennis.com/';
  const txt = texteTitre(o, url);
  if (window.Pub && Pub.natif){ Pub.appel('partager', { texte: txt }, 60e3); return 'partagé'; }
  try {
    const cv = await carteTitre(o);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png', 0.94));
    const f = new File([blob], 'vamonos-titre.png', { type:'image/png' });
    if (navigator.canShare && navigator.canShare({ files:[f] })){ await navigator.share({ text: txt, files:[f] }); return 'partagé'; }
  } catch (e){}
  try { if (navigator.share){ await navigator.share({ text: txt }); return 'partagé'; } } catch (e){ return 'annulé'; }
  if (typeof Share !== 'undefined') Share.copier(txt);
  return 'copié';
}

/* ───────────── L'atelier d'apparence ─────────────
   Un aperçu et cinq rangées de pastilles. Chaque touche redessine l'aperçu tout
   de suite ; `change` est appelé pour que l'écran qui l'héberge enregistre. */
function rangees(){
  return [
    { k:'p', t:TR('Peau'),    n:PEAUX.length,      coul:i => PEAUX[i] },
    { k:'c', t:TR('Coupe'),   n:6,                 coupe:true },
    { k:'t', t:TR('Cheveux'), n:CHEVEUX.length,    coul:i => CHEVEUX[i] },
    { k:'b', t:TR('Bandeau'), n:BANDEAUX.length,   coul:i => BANDEAUX[i], aucun:true },
    { k:'m', t:TR('Tenue'),   n:TENUES.length,     coul:i => TENUES[i] }
  ];
}
function atelierHtml(lk){
  return `<div class="atelier">${rangees().map(r => {
    const opts = [];
    if (r.aucun) opts.push(`<button type="button" class="at-o at-aucun${lk[r.k] < 0 ? ' actif' : ''}" data-k="${r.k}" data-v="-1" aria-label="${esc(TR('Aucun'))}">∅</button>`);
    for (let i = 0; i < r.n; i++){
      const sel = (lk[r.k] == null ? 0 : lk[r.k]) === i;
      opts.push(r.coupe
        ? `<button type="button" class="at-o at-coupe${sel ? ' actif' : ''}" data-k="c" data-v="${i}">${visageSvg(Object.assign({}, lk, { c:i, b:-1 }), 34)}</button>`
        : `<button type="button" class="at-o${sel ? ' actif' : ''}" data-k="${r.k}" data-v="${i}" style="--pastille:${r.coul(i)}"></button>`);
    }
    return `<div class="at-r"><span class="at-t">${r.t}</span><div class="at-os">${opts.join('')}</div></div>`;
  }).join('')}</div>`;
}
function brancherAtelier(racine, lk, change){
  racine.querySelectorAll('.at-o').forEach(b => b.onclick = () => {
    lk[b.dataset.k] = Number(b.dataset.v);
    racine.querySelectorAll(`.at-o[data-k="${b.dataset.k}"]`).forEach(o => o.classList.toggle('actif', o === b));
    // Les vignettes de coupe suivent la peau et la couleur des cheveux.
    if (b.dataset.k !== 'c') racine.querySelectorAll('.at-coupe').forEach(o => {
      o.innerHTML = visageSvg(Object.assign({}, lk, { c:Number(o.dataset.v), b:-1 }), 34); });
    if (change) change(lk);
  });
}

return { CATS, catDe, trophee, vitrine, confettis, feteTitre, carteTitre, texteTitre, partagerTitre,
         atelierHtml, brancherAtelier };
})();
window.Graph = Graph;
