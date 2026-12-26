/* ══════════════════════════════════════════════════════════════════════════
   VAMONOS TENNIS — Interface
   ══════════════════════════════════════════════════════════════════════════ */

const $  = id => document.getElementById(id);
const el = (t, c, h) => { const e = document.createElement(t);
  if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; };
const esc = s => String(s).replace(/[&<>]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[m]));

const G = { c:null, tab:'week', draft:{}, back:[], match:null, ui:{} };

/* ───────────── Drapeaux ─────────────
   Windows ne sait pas afficher les indicateurs regionaux : 🇫🇷 y devient
   deux lettres cote a cote. On le detecte en mesurant la largeur du glyphe
   (un vrai drapeau tient en un seul caractere) et, si besoin, on remplace
   tous les drapeaux par une pastille au code du pays. */
function flagsRender(){
  try {
    const el = document.createElement('span');
    el.style.cssText = 'position:absolute;visibility:hidden;font-size:40px;white-space:nowrap';
    el.textContent = '\u{1F1EB}\u{1F1F7}';                 // FR : un drapeau si supporte
    document.body.appendChild(el);
    const one = el.offsetWidth;
    el.textContent = '\u{1F1EB}\u{1F1EB}';                 // jamais un drapeau valide
    const two = el.offsetWidth;
    el.remove();
    return one < two * 0.75;
  } catch (e){ return true; }
}

/* On remplace directement dans les données : tout le reste du jeu continue
   d'écrire `nation.flag` sans rien savoir de cette histoire. */
(function setupFlags(){
  if (flagsRender()) return;
  NATIONS.forEach(n => { n.flag = `<span class="natcode">${n.code || n.id.toUpperCase()}</span>`; });
})();

/* Sauvegarde automatique : aux frontières de semaine, après chaque match,
   et quand l'onglet passe en arrière-plan. Jamais pendant un rendu. */
let saveTimer = null;
function autosave(now){
  if (G.c && G.c.defi) return;   // un défi ne s'enregistre jamais par-dessus la carrière
  if (!G.c || G.c.retired) return;
  clearTimeout(saveTimer);
  if (now) { Save.write(G.c); return; }
  saveTimer = setTimeout(() => Save.write(G.c), 350);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) autosave(true); });
window.addEventListener('pagehide', () => autosave(true));
const M$ = Career.money;

/* La nation proposée par défaut suit la langue du joueur. */
const NATION_LANGUE = { fr:'FRA', en:'GBR', es:'ESP', de:'ALL', it:'ITA', pt:'BRE' };
const Store = {
  read(){ try { return JSON.parse(localStorage.getItem('matchpoint_v2')) || {}; } catch(e){ return {}; } },
  get(k,d){ const v = this.read()[k]; return v===undefined ? d : v; },
  set(k,v){ const o = this.read(); o[k]=v; try{ localStorage.setItem('matchpoint_v2', JSON.stringify(o)); }catch(e){} }
};

/* ───────────── Habillage par surface ─────────────
   Quand on entre sur un court, la surface prend possession de l'écran. */
function setSurface(surf){
  document.body.dataset.surf = surf || '';
}

/* Un court vu du dessus, aux couleurs de la surface. Vingt lignes de SVG
   valent mieux qu'un écran entièrement gris. */
function courtSvg(surf, opt){
  opt = opt || {};
  const c = { clay:'#D6673A', hard:'#2E7BE6', grass:'#43A65A' }[surf] || '#2E7BE6';
  const out = { clay:'#8E4023', hard:'#1B4F96', grass:'#2A6B36' }[surf] || '#1B4F96';
  const h = opt.h || 74;
  return `<svg class="court" viewBox="0 0 240 120" preserveAspectRatio="xMidYMid meet"
      aria-hidden="true">
    <rect x="2" y="2" width="236" height="116" rx="4" fill="${out}" opacity=".55"/>
    <rect x="26" y="14" width="188" height="92" fill="${c}" opacity=".38"/>
    <g stroke="#EAF2F7" stroke-width="1.4" opacity=".75" fill="none">
      <rect x="26" y="14" width="188" height="92"/>
      <rect x="26" y="26" width="188" height="68"/>
      <line x1="66" y1="26" x2="66" y2="94"/>
      <line x1="174" y1="26" x2="174" y2="94"/>
      <line x1="66" y1="60" x2="174" y2="60"/>
      <line x1="120" y1="14" x2="120" y2="18"/>
      <line x1="120" y1="102" x2="120" y2="106"/>
    </g>
    <line x1="120" y1="8" x2="120" y2="112" stroke="#EAF2F7" stroke-width="2.2" opacity=".9"/>
  </svg>`;
}

function show(id){
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  $(id).classList.add('active');
  Pub.banniere(id);
  if (window.Stats) Stats.voir(id === 'sc-career' ? 'onglet:' + G.tab : id);
  window.scrollTo({ top:0, behavior:'instant' });
}
document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => {
  const f = G.back.pop(); (typeof f === 'function' ? f : home)();
});

/* ══════════════════ ACCUEIL ══════════════════ */
/* ═════════ Jours joués ═════════
   Un jour compte dès qu'on lance ou reprend une partie, ou qu'on joue le défi. On
   montre le total : il monte et ne redescend jamais, une absence ne fait rien perdre.
   Date locale du joueur : sa journée, pas celle du serveur. */
const Serie = (() => {
  const CLE = 'vamonos_serie';
  const jour = d => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function lire(){
    let s = null; try { s = JSON.parse(localStorage.getItem(CLE) || 'null'); } catch (e){}
    s = s || { dernier:'', n:0, record:0 };
    const hier = jour(new Date(Date.now() - 864e5));
    // Série rompue si le dernier jour joué n'est ni aujourd'hui ni hier.
    const vivante = s.dernier === jour() || s.dernier === hier;
    // Le total n'était pas compté avant : on part du plus long passage connu.
    return { dernier: s.dernier, n: vivante ? s.n : 0, record: s.record || 0, faitAujourdhui: s.dernier === jour(),
             total: Math.max(s.total || 0, s.record || 0, s.n || 0) };
  }
  function marquer(){
    const s = lire();
    if (s.faitAujourdhui) return s;
    const n = s.n + 1, rec = Math.max(s.record, n);
    try { localStorage.setItem(CLE, JSON.stringify({ dernier: jour(), n, record: rec, total: s.total + 1 })); } catch (e){}
    if (window.Stats) Stats.evt('serie', String(n));
    return lire();
  }
  return { lire, marquer };
})();

function home(){
  Saga.taire(); I18N.genre('m');
  const badges = Store.get('badges', []);
  const pan = Store.get('pantheon', []);
  const sv = Save.peek();
  const bc = $('btn-continue');
  if (sv){
    bc.classList.remove('hidden');
    bc.innerHTML = `${TR('REPRENDRE')} — ${esc(sv.name)} ${sv.nation}<br>
      <span style="font-size:11px;letter-spacing:.04em;text-transform:none;color:var(--txt3)">
      ${sv.age} ${TR('ans')} · #${sv.rank} ${TR('mondial')} · ${TR('semaine')} ${sv.week} · ${sv.year}</span>`;
    bc.onclick = () => {
      const c = Save.read();
      if (!c){ alert(TR('Sauvegarde illisible.')); Save.clear(); return home(); }
      G.c = c; G.tab = 'week'; G.back = [];
      Serie.marquer();
      Career.dejaLus(Store.get('vus', []));
      Saga.rangerBadges(c); c.nouveauxBadges = []; G.badgesSaison = [];
      const jours = Saga.absence(sv);
      // Un plan de saison ne vaut que pour son année : reprendre une sauvegarde faite
      // sur l'écran de bilan doit ramener au choix du plan, pas relancer l'année écoulée
      // avec son quota de matchs clés déjà épuisé.
      const suite = () => Pub.interstitiel('partie').then(() => {
        // La dernière saison est finie, le dernier match pas encore joué.
        if (Saga.finie(c)) return Saga.raccrocher();
        if (c.mode === 'express')
          return (c.express && c.express.year === c.world.year) ? exRun() : exPlan();
        setTab('week');
      });
      I18N.genre(c.me.gender).then(() => jours >= Saga.ABSENCE && c.seasons.length ? Saga.retour(c, jours, suite) : suite());
    };
  } else bc.classList.add('hidden');
  document.querySelector('.home-meta').textContent =
    `${badges.length}/${BADGES.length} ${TR('badges')} · ${pan.length} ${pan.length>1?TR('carrières au palmarès'):TR('carrière au palmarès')}`;
  compteAccueil();
  /* Mentions légales dans la langue du joueur ; dans l'application, de quoi revenir sur
     son choix de publicité à tout moment. */
  const lg = (window.I18N && I18N.langue) || 'fr', pageLegale = lg === 'fr' ? 'legal.html' : 'legal-' + lg + '.html';
  const zl = document.querySelector('.home-legal');
  if (zl){
    zl.innerHTML = `<a href="${pageLegale}">${TR('Mentions légales et confidentialité')}</a>`
      + (Pub.natif ? ` · <a href="#" id="btn-confid">${TR('Choix publicitaires')}</a>` : '');
    if ($('btn-confid')) $('btn-confid').onclick = e => { e.preventDefault(); Pub.confidentialite(); };
  }
  /* Les liens vers les guides : utiles sur le site, inutiles dans l'application. */
  const hg = document.querySelector('.home-guides'); if (hg) hg.classList.toggle('hidden', !!Pub.natif);
  /* Sur téléphone : le bouton principal mène à la bonne boutique (appli.js).
     Sur ordinateur, les deux boutiques, plus bas. Dans l'appli, ce serait absurde. */
  Appli.accueil();
  const zst = $('home-stores');
  if (zst){
    const play = `<a class="btn btn-ghost store-lien" href="${Appli.lien('ordinateur', false)}" data-boutique="ordinateur" target="_blank" rel="noopener">
      <span class="store-ico" aria-hidden="true">▶</span><span><small>${TR('Disponible sur')}</small>Google Play</span></a>`;
    const apple = `<a class="btn btn-ghost store-lien" href="${Appli.lien('ordinateur', true)}" data-boutique="ordinateur" target="_blank" rel="noopener">
      <svg class="store-ico" aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
        stroke-width="2.2" stroke-linecap="round"><path d="M12.6 4.5 6.2 15.6M11.4 4.5l6.4 11.1M4.6 13.2h14.8M5.6 18.2l.9-1.6"/></svg>
      <span><small>${TR('Télécharger dans l’')}</small>App Store</span></a>`;
    zst.innerHTML = Pub.natif || Appli.mobile ? '' : `<div class="home-row home-stores">${play + apple}</div>`;
  }
  const zp = $('home-pub');
  if (zp){
    zp.innerHTML = !Pub.actif ? '' : Pub.sansPub
      ? `<p class="home-sanspub">✓ ${TR('Version sans publicité')}</p>`
      : `<button class="btn btn-ghost btn-compte" id="btn-sanspub">${TR('Jouer sans publicité')} — ${Pub.prix}</button>`;
    if ($('btn-sanspub')) $('btn-sanspub').onclick = () => sansPubScreen(home);
  }
  // La série et le défi du jour, visibles dès l'accueil : la raison de revenir.
  const se = Serie.lire(), zs = $('home-serie');
  if (zs){
    zs.innerHTML = `📅 <b>${se.total}</b> ${se.total > 1 ? TR('jours passés sur le circuit') : TR('jour passé sur le circuit')}`;
    zs.classList.toggle('hidden', !se.total);
  }
  let defiFait = null; try { defiFait = JSON.parse(localStorage.getItem('vamonos_defi_' + jourDefi()) || 'null'); } catch (e){}
  if ($('btn-defi')) $('btn-defi').innerHTML = '🎯 ' + TR('Défi du jour') + (defiFait ? ' ✓' : ' <span class="pastille"></span>');
  const bs = $('btn-son');
  if (bs){ bs.textContent = Son.actif ? '🔊' : '🔇'; bs.onclick = () => { bs.textContent = Son.bascule() ? '🔊' : '🔇'; Son.jouer('gagne'); }; }
  $('btn-start').onclick = pickPseudo;
  $('btn-badges').onclick = () => fullScreen(badgesHtml(), home);
  $('btn-pantheon').onclick = () => fullScreen(palmaresHtml(), home);
  if ($('btn-mondial')) $('btn-mondial').onclick = () => classementScreen(null, home);
  if ($('btn-defi')) $('btn-defi').onclick = defiScreen;

  /* Reprendre une carrière venue d'un autre appareil, et avertir quand ce navigateur
     ne peut rien retenir — le pire scénario est de découvrir la perte après coup. */
  const zone = $('home-io');
  if (zone){
    zone.classList.toggle('alerte', !Save.storageOk());
    zone.innerHTML = Save.storageOk()
      ? `<button class="btn btn-ghost" id="btn-import">📂 ${TR('REPRENDRE DEPUIS UN FICHIER')}</button>`
      : `<div class="panel" style="border-left:3px solid var(--bad)">
           <div class="r-t">⚠️ ${TR('Ce navigateur ne peut pas enregistrer votre partie')}</div>
           <div class="r-s">${TR('Navigation privée, stockage désactivé, ou page ouverte depuis un fichier local. Vous pouvez jouer, mais rien ne sera conservé en fermant l\'onglet.')}</div></div>
         <button class="btn btn-ghost" id="btn-import">📂 ${TR('REPRENDRE DEPUIS UN FICHIER')}</button>`;
    $('btn-import').onclick = importerCarriere;
  }
  if (window.Stats){ Stats.bonjour(); }
  rappels(se, !!defiFait);
  // Un lien d'invitation à une ligue mène droit à l'écran pour la rejoindre.
  const invitation = window.Ligues && Ligues.invitationEnAttente();
  if (invitation) return Ligues.ecran(null, home, invitation);
  show('sc-home');
}

/* Reprendre une carrière enregistrée dans un fichier. */
function importerCarriere(){
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.mpsave,application/json,.json';
  inp.onchange = () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    const fr = new FileReader();
    fr.onload = () => {
      const res = Save.importText(String(fr.result));
      if (typeof res === 'string'){ alert(res); return; }
      home();
    };
    fr.readAsText(f);
  };
  inp.click();
}

/* ══════════════════ CRÉATION ══════════════════ */

/* Le premier écran d'une carrière : un nom (le pseudo des classements devient aussi le
   nom du joueur, pour qu'on s'y reconnaisse), et le rythme, express ou complet, choisi
   d'entrée. Pas de compte, pas de mot de passe, pas d'adresse. L'écran suivant est la
   fiche du joueur : visage, tenue, main, revers — on le fait sien avant le premier point. */
const RYTHMES = [
  { id:'express', titre:'⚡ Carrière express', duree:'Environ une heure, en plusieurs fois si vous voulez',
    desc:"Un plan par saison, le circuit s'occupe du reste. Vous jouez les matchs qui comptent." },
  { id:'full', titre:'🗓️ Carrière complète', duree:'Plusieurs heures',
    desc:'Semaine après semaine : votre calendrier, votre entraînement, chaque match jeu par jeu.' }
];
function pickPseudo(){
  G.retirages = 0; G.retiragesBonus = 0; G.lookGarde = null; G.nomGarde = null;
  const actuel = (window.Stats && Stats.pseudo) || '';
  G.back = [];
  let rythme = G.rythme || 'express';
  fullScreen(`<div class="week-hero">
      <div class="week-when">${TR('NOUVELLE CARRIÈRE')}</div>
      <div class="week-what">${TR("Comment s'appelle votre joueur ?")}</div>
      <div class="week-why">${TR('Ce nom sera celui de votre joueur, et votre pseudo dans les classements.')}</div></div>
    <input id="pseudo" class="champ" type="text" maxlength="24" autocomplete="nickname"
           placeholder="${TR('Votre nom de joueur')}" value="${esc(actuel === 'Anonyme' ? '' : actuel)}">
    <p class="p-meta" style="margin:-4px 0 10px">${TR('Visible des autres joueurs dans les classements. Insultes, propos haineux ou choquants interdits : ces pseudos sont masqués.')} <a href="${(window.I18N && I18N.langue && I18N.langue !== 'fr') ? 'legal-' + I18N.langue + '.html' : 'legal.html'}#conduite">${TR('Règles')}</a></p>
    <div class="sec">${TR('VOTRE RYTHME')}</div>
    <div class="rythmes">${RYTHMES.map(r => `<button type="button" class="rythme${r.id === rythme ? ' actif' : ''}" data-r="${r.id}">
        <b>${TR(r.titre)}</b><span>${TR(r.desc)}</span><i>${TR(r.duree)}</i></button>`).join('')}</div>
    <p class="p-meta" style="margin:2px 0 12px">${TR('Vous pourrez changer de rythme en cours de carrière.')}</p>
    <button class="btn btn-primary" id="prapide">🎾 ${TR('CRÉER MON JOUEUR')}</button>
    <p class="p-meta" style="margin:-4px 0 10px">${TR("À l'écran suivant : son visage, sa tenue, sa main forte. Le reste est tiré pour vous.")}</p>
    <button class="btn btn-ghost" id="pgo">⚙️ ${TR('TOUT RÉGLER MOI-MÊME')}</button>
    <p class="p-meta" style="margin:-4px 0 10px">${TR('Nation, style de jeu, formation, niveau de difficulté.')}</p>
    <p class="p-meta" style="margin-top:14px">${TR('Aucun compte, aucun mot de passe, aucune adresse e-mail. Le jeu retient seulement ce pseudo et le déroulé de vos parties.')}</p>`, home);

  document.querySelectorAll('.rythme').forEach(b => b.onclick = () => {
    rythme = G.rythme = b.dataset.r;
    document.querySelectorAll('.rythme').forEach(o => o.classList.toggle('actif', o === b));
  });
  const champ = $('pseudo');
  const nommer = () => {
    const v = (champ.value || '').trim().slice(0, 24);
    if (window.Stats) Stats.bonjour(v || 'Anonyme');
    G.nomGarde = v || null;              // le pseudo devient le nom du joueur (vide : le jeu en tire un)
  };
  const partir = () => { nommer(); creation(); };
  /* Le chemin court : nation de la langue, le reste tiré au sort, puis la fiche du
     joueur pour le personnaliser. 43 % des abandons se produisaient avant la fin de la
     première saison : on garde le moins d'écrans possible avant le premier point. */
  $('prapide').onclick = () => {
    nommer();
    if (window.Stats) Stats.evt('depart_rapide', rythme);
    const langue = (window.I18N && I18N.langue) || 'fr';
    const natCode = NATION_LANGUE[langue] || 'FRA';
    const nation = NATIONS.find(n => n.code === natCode) || NATIONS[0];
    const pick = a => a[Math.floor(Math.random() * a.length)];
    G.draft = { nation, gender: Math.random() < 0.5 ? 'm' : 'w',
                style: pick(STYLES), origin: pick(ORIGINS), lifestyle: pick(LIFESTYLES),
                mode: rythme, rapide: true };
    launch();
  };
  $('pgo').onclick = partir;
  champ.onkeydown = e => { if (e.key === 'Enter') $('prapide').click(); };
  setTimeout(() => { try { champ.focus(); } catch (e){} }, 60);
}
function renderPick(title, sub, items, grid){
  $('pick-title').textContent = title;
  if (window.Stats) Stats.voir('creation:' + title.slice(0, 24));
  $('pick-sub').textContent = sub;
  const l = $('pick-list');
  l.className = grid ? 'pick-list grid-nat' : 'pick-list';
  l.innerHTML = '';
  items.forEach((it,i) => {
    const b = el('button','opt', it.html);
    b.style.animationDelay = (i*18)+'ms';
    b.onclick = it.go;
    l.appendChild(b);
  });
  show('sc-pick');
}

function surfLine(sf){
  return ['clay','hard','grass'].map(k => {
    const v = (sf && sf[k]) || 0;
    return `${SURFACES[k].icon} ${SURFACES[k].short} ${v>0?'+':''}${v}`;
  }).join(' · ');
}

function launch(){
  fullScreen(`<div class="card" style="text-align:center;padding:40px 20px">
    <div class="week-what">${TR('CONSTRUCTION DU CIRCUIT')}</div>
    <p class="week-why" style="margin-top:10px">${TR('1 150 joueurs, 900 tournois, une saison entière jouée à blanc pour que le classement mondial soit réel avant votre arrivée…')}</p>
    <div class="charge"><i></i></div></div>`);
  Serie.marquer();
  const accord = I18N.genre(G.draft.gender);
  creerMonde(G.draft, c => accord.then(() => {
    G.c = c;
    G.c.mode = G.draft.mode || 'full';
    // Un retirage garde le visage et le nom déjà choisis : seul le talent change.
    c.look = G.lookGarde || lookAlea(c.me.gender);
    if (G.nomGarde) c.me.name = G.nomGarde;
    Career.dejaLus(Store.get('vus', [])); G.badgesSaison = [];
    G.tab = 'week'; G.back = [];
    ficheJoueur();
  }));
}
/* La partie n'existe — télémétrie et sauvegarde — qu'une fois le joueur validé.
   Avant, chaque retirage créait une partie fantôme et écrasait la sauvegarde. */
function demarrerPartie(){
  G.c.me.jeu = Career.jeuDe(G.c.look);
  // Des retirages obtenus par une vidéo comptent comme un coup de pouce.
  if (G.retiragesBonus) G.c.aides = (G.c.aides || 0) + 1;
  if (window.Stats) Stats.nouvellePartie(G.c, G.draft);
  autosave(true);
}

/* ══════════════════ VISAGE ET FICHE DU JOUEUR ══════════════════ */
const PEAUX   = ['#F6D3B3', '#EBC09A', '#D9A57B', '#B98058', '#8E5B3C', '#5E3B26'];
const CHEVEUX = ['#1E1A17', '#3D2A1C', '#6B4526', '#A8742F', '#D9B45A', '#B9432A', '#8C8C8C'];
const BANDEAUX = ['#E8433A', '#F5D76E', '#EAF2F7', '#2E7BE6', '#43A65A'];
/* La tenue : le blanc d'origine d'abord, pour que les visages d'avant ne changent pas. */
const TENUES   = ['#EAF2F7', '#1F2937', '#E8433A', '#2E7BE6', '#43A65A', '#F5D76E', '#A855F7', '#F97316'];
function lookAlea(gender){
  const r = n => Math.floor(Math.random() * n);
  const coupes = gender === 'w' ? [2, 3, 4, 0, 2, 3] : [0, 1, 4, 5, 0, 2];
  return { p:r(PEAUX.length), c:coupes[r(coupes.length)], t:r(CHEVEUX.length - 1),
           b: Math.random() < 0.4 ? r(BANDEAUX.length) : -1, m: r(TENUES.length),
           main: Math.random() < 0.12 ? 'G' : 'D', revers: Math.random() < 0.2 ? 1 : 2 };
}
/* Une carrière d'avant cette version n'a pas de visage : on lui en donne un. */
function lookDe(c){
  if (!c.look){ c.look = lookAlea(c.me.gender); c.look.main = 'D'; c.look.revers = 2; }   // neutre : rien ne change en match
  return c.look;
}
/* Les autres joueurs du circuit : un visage stable, déduit de leur identité. */
function lookPnj(p){
  if (p._look) return p._look;
  let h = 2166136261 >>> 0; const s = String(p.id) + '|' + p.name;
  for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const r = n => { h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x9E3779B9) >>> 0; return h % n; };
  const coupes = (G.c && G.c.me.gender === 'w') ? [2, 3, 4, 0, 2, 3] : [0, 1, 4, 5, 0, 2];
  return p._look = { p:r(PEAUX.length), c:coupes[r(coupes.length)], t:r(CHEVEUX.length - 1), b: r(10) < 4 ? r(BANDEAUX.length) : -1, m: r(TENUES.length) };
}
function lookPour(p){ return (G.c && p === G.c.me) ? lookDe(G.c) : lookPnj(p); }

/* Le même visage, dessiné sur un canvas (image de partage). */
function dessineVisage(x, lk, px, py, taille){
  const peau = PEAUX[lk.p] || PEAUX[0], ch = CHEVEUX[lk.t] || CHEVEUX[0];
  const ell = (cx, cy, rx, ry, col) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); };
  x.save(); x.translate(px, py); x.scale(taille / 100, taille / 100);
  x.beginPath(); x.arc(50, 50, 50, 0, Math.PI * 2); x.clip();
  ell(50, 50, 50, 50, '#16303F');
  x.fillStyle = TENUES[lk.m] || TENUES[0]; x.fill(new Path2D('M18 100 Q20 76 50 74 Q80 76 82 100Z'));
  x.fillStyle = peau; x.fillRect(43, 64, 14, 14);
  ell(29.5, 48, 3.5, 5, peau); ell(70.5, 48, 3.5, 5, peau); ell(50, 46, 20, 24, peau);
  const cap = 'M29 46 Q27 19 50 19 Q73 19 71 46 Q65 31 50 31 Q35 31 29 46Z';
  x.fillStyle = ch;
  if (lk.c === 0) x.fill(new Path2D(cap));
  else if (lk.c === 1){ x.globalAlpha = 0.55; x.fill(new Path2D('M30 44 Q29 22 50 22 Q71 22 70 44 Q64 29 50 29 Q36 29 30 44Z')); x.globalAlpha = 1; }
  else if (lk.c === 2) x.fill(new Path2D('M27 47 Q24 17 50 17 Q76 17 73 47 L75 76 Q68 79 66 71 L66 45 Q60 31 50 31 Q40 31 34 45 L34 71 Q32 79 25 76Z'));
  else if (lk.c === 3){ ell(77, 36, 9, 9, ch); x.fill(new Path2D(cap)); }
  else if (lk.c === 4) [[33,33,8],[42,25,9],[54,23,9],[65,28,9],[69,38,7],[30,42,6]].forEach(k => ell(k[0], k[1], k[2], k[2], ch));
  if (lk.b >= 0){ x.fillStyle = BANDEAUX[lk.b]; x.fillRect(30, 33, 40, 5.5); }
  ell(42, 47, 2.3, 2.3, '#1B1B1B'); ell(58, 47, 2.3, 2.3, '#1B1B1B');
  x.strokeStyle = '#1B1B1B'; x.lineWidth = 1.8; x.lineCap = 'round'; x.stroke(new Path2D('M43.5 58 Q50 63.5 56.5 58'));
  x.restore();
}

/* Le rival : un visage, un face-à-face, une phrase qui dit où en est l'histoire. */
function rivalHtml(c){
  const r = c.rival; if (!r) return '';
  const h = c.h2h[r.id] || {}, w = h.w || 0, l = h.l || 0, f = c.me.gender === 'w';
  let hist;
  if (!w && !l) hist = TR('Vous ne vous êtes encore jamais affrontés. Même génération, mêmes ambitions : ça viendra.');
  else if (w > l) hist = `${TR('Vous menez')} ${w}–${l}. ${f ? TR('Elle vous cherche.') : TR('Il vous cherche.')}`;
  else if (l > w) hist = `${f ? TR('Elle mène') : TR('Il mène')} ${l}–${w}. ${TR('Votre bête noire, pour l\'instant.')}`;
  else hist = `${w}–${l}. ${TR('Personne ne lâche.')}`;
  const ecart = c.me.rank - r.rank;
  const pos = ecart > 0 ? `${ecart} ${TR('places devant vous')}` : ecart < 0 ? `${-ecart} ${TR('places derrière vous')}` : '';
  return `<div class="panel fiche-mini"><div class="fiche-visage">${visageSvg(lookPnj(r), 56)}</div>
    <div><div class="r-t">⚔️ ${esc(r.name)} ${r.nation.flag}</div>
    <div class="r-s">#${r.rank} · ${r.age} ${TR('ans')} · ${esc(r.style.short)}${pos ? ' · ' + pos : ''}<br>${hist}</div></div></div>`;
}

/* ══════════════════ SONS ══════════════════
   Synthétisés à la volée : aucun fichier à charger. Coupables d'un simple appui. */
const Son = (() => {
  let ctx = null, actif = true;
  try { actif = localStorage.getItem('vamonos_son') !== '0'; } catch (e){}
  function ac(){
    if (!ctx){ const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function note(f, t0, d, type, vol){
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), gn = a.createGain(), t = a.currentTime + t0;
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    gn.gain.setValueAtTime(vol || 0.12, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(gn); gn.connect(a.destination); o.start(t); o.stop(t + d + 0.02);
  }
  const SONS = {
    frappe:   () => { note(190, 0, 0.07, 'triangle', 0.18); note(95, 0, 0.05, 'sine', 0.12); },
    gagne:    () => { note(660, 0, 0.12); note(880, 0.10, 0.18); },
    perdu:    () => { note(220, 0, 0.25, 'sine', 0.12); },
    victoire: () => { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.11, 0.24)); },
    defaite:  () => { note(330, 0, 0.2); note(247, 0.18, 0.35); }
  };
  return {
    jouer(n){ if (!actif) return; try { SONS[n] && SONS[n](); } catch (e){} },
    get actif(){ return actif; },
    bascule(){ actif = !actif; try { localStorage.setItem('vamonos_son', actif ? '1' : '0'); } catch (e){} return actif; }
  };
})();

/* ══════════════════ PREMIER MATCH : UNE SEULE BULLE ══════════════════
   Trois fenêtres à la suite retardaient le premier choix : l'essentiel tient en une. */
function tutoMatch(){
  let vu = false; try { vu = localStorage.getItem('vamonos_tuto') === '1'; } catch (e){}
  if (vu || $('tuto') || !G.c || (G.c.seasons || []).length > 0) return;
  const d = document.createElement('div'); d.id = 'tuto'; d.className = 'tuto';
  /* En Express, le match défile seul jusqu'au premier point décisif : parler de
     « boutons du bas » décrirait un écran que le joueur n'a pas. */
  d.innerHTML = `<div class="tuto-c"><div class="card-cat">${TR('COMMENT ÇA MARCHE')}</div>
      <div class="r-t" style="margin:6px 0">${TR('Aux points décisifs, c\'est vous')}</div>
      ${G.exMatch ? '' : `<div class="card-txt">${TR('Vous avancez avec les boutons du bas : un jeu, un set, ou tout le match d\'un coup.')}</div>`}
      <div class="card-txt">${TR('Balle de break, balle de set : le match s\'arrête et vous choisissez quoi tenter. Le pourcentage est votre chance de gagner le point.')}</div>
      <button class="btn btn-primary" id="tuto-ok">${TR('COMPRIS')}</button></div>`;
  d.querySelector('#tuto-ok').onclick = () => { try { localStorage.setItem('vamonos_tuto', '1'); } catch (e){} d.remove(); };
  document.body.appendChild(d);
}

/* ══════════════════ CRÉATION EN UN SEUL ÉCRAN ══════════════════
   Sept écrans successifs devenus une page : tout est pré-réglé, on change ce
   qu'on veut, on lance. Le détail chiffré du choix courant s'affiche sous chaque
   groupe. */
function creation(){
  const lg = (window.I18N && I18N.langue) || 'fr';
  const d = G.draft = {
    nation: NATIONS.find(n => n.code === (NATION_LANGUE[lg] || 'FRA')) || NATIONS[0],
    gender:'m', style:STYLES[0], origin:ORIGINS[0], lifestyle:LIFESTYLES[0], mode:G.rythme || 'express', diff:0 };
  G.back = [];
  if (window.Stats) Stats.voir('creation:unique');
  const fxVie = l => Object.entries(l.fx).map(([k, v]) => {
      const nm = { disc:TR('Discipline'), form:TR('Fraîcheur'), body:TR('Corps'), rep:TR('Notoriété'), mor:TR('Moral') }[k] || k;
      return `${nm} ${v > 0 ? '+' : ''}${v}`; }).join(' · ') + (l.potBonus ? ` · ${TR('potentiel')} ${l.potBonus > 0 ? '+' : ''}${l.potBonus}` : '');
  const tDiff = [
    [TR('Le circuit tel qu\'il est. Le bon choix pour une première carrière.'), TR('Score normal')],
    [TR('Vos adversaires vous résistent davantage. Le top 10 se mérite.'), TR('Score ×1,3 au classement des vrais joueurs')],
    [TR('Pour ceux qui ont déjà tout gagné. Un Grand Chelem devient un exploit.'), TR('Score ×1,7 au classement des vrais joueurs')]
  ];
  const GR = [
    { k:'nation', t:TR('VOTRE NATION'), items:NATIONS, serre:true, lab:n => `${n.flag} ${n.name}`,
      det:n => `<b>${surfLine(n.surf)}</b>` },
    { k:'gender', t:TR('VOTRE CIRCUIT'), items:['m', 'w'], lab:v => v === 'm' ? TR('Circuit masculin') : TR('Circuit féminin'),
      det:v => v === 'm' ? TR('Grands Chelems en trois sets gagnants. Des matchs qui peuvent durer cinq heures.')
                         : TR('Tableaux en deux sets gagnants. Un circuit plus ouvert, où tout peut basculer en une saison.') },
    { k:'style', t:TR('VOTRE STYLE DE JEU'), items:STYLES, lab:s => `${s.icon} ${s.name}`,
      det:s => `${s.desc}<br><b>${surfLine(s.surf)}</b>` },
    { k:'origin', t:TR('VOTRE FORMATION'), items:ORIGINS, lab:o => `${o.icon} ${o.name}`,
      det:o => `${o.desc}<br><b>${ATTRS.map(a => a.name.slice(0, 3) + ' ' + o.attrs[a.k]).join(' · ')}</b>` },
    { k:'lifestyle', t:TR('VOTRE HYGIÈNE DE VIE'), items:LIFESTYLES, lab:l => `${l.icon} ${l.name}`,
      det:l => `${l.desc}<br><b>${fxVie(l)}</b>` },
    { k:'mode', t:TR('VOTRE RYTHME'), items:['express', 'full'],
      lab:v => v === 'express' ? '⚡ ' + TR('Carrière express') : '🗓️ ' + TR('Carrière complète'),
      det:v => v === 'express'
        ? `${TR('Une saison se décide en un plan. Le circuit s\'occupe du reste, et vous ne reprenez la main que sur les matchs qui comptent.')}<br><b>${TR('Une carrière entière en une heure environ. Elle s\'arrête et se reprend quand vous voulez.')}</b>`
        : `${TR('Semaine après semaine. Vous composez votre calendrier, vous choisissez chaque bloc de travail, vous jouez vos matchs jeu par jeu.')}<br><b>${TR('Plusieurs heures. C\'est le simulateur intégral.')}</b>` },
    { k:'diff', t:TR('VOTRE NIVEAU'), items:[0, 1, 2], lab:i => ['🎾', '🔥', '👑'][i] + ' ' + TR(Career.DIFFS[i].name),
      det:i => `${tDiff[i][0]}<br><b>${tDiff[i][1]}</b>` }
  ];
  fullScreen(`<div class="week-hero"><div class="week-when">${TR('CRÉEZ VOTRE JOUEUR')}</div>
      <div class="week-why">${TR('Tout est déjà réglé : changez ce que vous voulez, puis lancez.')}</div></div>
      <div class="sec">${TR('VOTRE NOM')}</div>
      <input id="crnom" class="champ" type="text" maxlength="24" autocomplete="off"
             placeholder="${TR('Prénom Nom — vide : le jeu en tire un')}" value="${esc(G.nomGarde || '')}">`
    + GR.map((gr, gi) => `<div class="sec">${gr.t}</div>
      ${gr.serre ? `<button type="button" class="cr-pli" id="crpli-${gi}"><span>${gr.lab(d[gr.k])}</span><i>${TR('Changer')} ▾</i></button>` : ''}
      <div class="cr-g${gr.serre ? ' serre plie' : ''}" data-g="${gi}">${gr.items.map((it, i) =>
        `<button type="button" class="cr-o${d[gr.k] === it ? ' actif' : ''}" data-i="${i}">${gr.lab(it)}</button>`).join('')}</div>
      <div class="cr-d" id="crd-${gi}">${gr.det(d[gr.k])}</div>`).join('')
    + `<div class="cr-bas"><button class="btn btn-primary" id="crgo">🎾 ${TR('CRÉER MON JOUEUR')}</button></div>`, home);
  document.querySelectorAll('.cr-g').forEach(zone => {
    const gr = GR[Number(zone.dataset.g)];
    zone.querySelectorAll('.cr-o').forEach(b => b.onclick = () => {
      d[gr.k] = gr.items[Number(b.dataset.i)];
      zone.querySelectorAll('.cr-o').forEach(o => o.classList.toggle('actif', o === b));
      $('crd-' + zone.dataset.g).innerHTML = gr.det(d[gr.k]);
      const pli = $('crpli-' + zone.dataset.g);
      if (pli){ pli.querySelector('span').innerHTML = gr.lab(d[gr.k]); zone.classList.add('plie'); }
    });
    const pli = $('crpli-' + zone.dataset.g);
    if (pli) pli.onclick = () => zone.classList.toggle('plie');
  });
  $('crgo').onclick = () => {
    const nom = ($('crnom').value || '').trim().slice(0, 24);
    G.nomGarde = nom || null;            // repris à la construction du joueur
    launch();
  };
}

function visageSvg(lk, taille){
  const peau = PEAUX[lk.p] || PEAUX[0], ch = CHEVEUX[lk.t] || CHEVEUX[0];
  const coupe = [
    `<path d="M29 46 Q27 19 50 19 Q73 19 71 46 Q65 31 50 31 Q35 31 29 46Z" fill="${ch}"/>`,
    `<path d="M30 44 Q29 22 50 22 Q71 22 70 44 Q64 29 50 29 Q36 29 30 44Z" fill="${ch}" opacity=".55"/>`,
    `<path d="M27 47 Q24 17 50 17 Q76 17 73 47 L75 76 Q68 79 66 71 L66 45 Q60 31 50 31 Q40 31 34 45 L34 71 Q32 79 25 76Z" fill="${ch}"/>`,
    `<circle cx="77" cy="36" r="9" fill="${ch}"/><path d="M29 46 Q27 19 50 19 Q73 19 71 46 Q65 31 50 31 Q35 31 29 46Z" fill="${ch}"/>`,
    `<g fill="${ch}"><circle cx="33" cy="33" r="8"/><circle cx="42" cy="25" r="9"/><circle cx="54" cy="23" r="9"/><circle cx="65" cy="28" r="9"/><circle cx="69" cy="38" r="7"/><circle cx="30" cy="42" r="6"/></g>`,
    ``
  ][lk.c] || '';
  const bandeau = lk.b >= 0 ? `<rect x="30" y="33" width="40" height="5.5" rx="2.5" fill="${BANDEAUX[lk.b]}"/>` : '';
  return `<svg viewBox="0 0 100 100" width="${taille}" height="${taille}" aria-hidden="true">
    <circle cx="50" cy="50" r="50" fill="#16303F"/>
    <path d="M18 100 Q20 76 50 74 Q80 76 82 100Z" fill="${TENUES[lk.m] || TENUES[0]}"/>
    <rect x="43" y="64" width="14" height="14" rx="5" fill="${peau}"/>
    <ellipse cx="29.5" cy="48" rx="3.5" ry="5" fill="${peau}"/><ellipse cx="70.5" cy="48" rx="3.5" ry="5" fill="${peau}"/>
    <ellipse cx="50" cy="46" rx="20" ry="24" fill="${peau}"/>
    ${coupe}${bandeau}
    <circle cx="42" cy="47" r="2.3" fill="#1B1B1B"/><circle cx="58" cy="47" r="2.3" fill="#1B1B1B"/>
    <path d="M43.5 58 Q50 63.5 56.5 58" stroke="#1B1B1B" stroke-width="1.8" fill="none" stroke-linecap="round"/>
  </svg>`;
}
function mainTexte(lk){
  return (lk.main === 'G' ? TR('Gaucher') : TR('Droitier')) + ' · ' + (lk.revers === 1 ? TR('revers à une main') : TR('revers à deux mains'));
}

function ficheJoueur(){
  const c = G.c, me = c.me, lk = lookDe(c);
  const rapide = c.mode === 'express' && !!(G.draft && G.draft.rapide);
  if (window.Stats) Stats.voir('fiche-joueur');
  const reste = Math.max(0, 3 + (G.retiragesBonus || 0) - (G.retirages || 0));
  const forts = ATTRS.slice().sort((a, b) => me.attrs[b.k] - me.attrs[a.k]).slice(0, 3);
  fullScreen(`<div class="fiche">
      <div class="week-when">${TR('VOTRE JOUEUR')}</div>
      <div class="fiche-visage" id="fv">${visageSvg(lk, 116)}</div>
      <div class="fiche-boutons"><button class="btn-mini" id="fvis" type="button">🎲 ${TR('Au hasard')}</button>
        <button class="btn-mini" id="fatel" type="button">🎨 ${TR('Personnaliser')}</button></div>
      <div id="fatelier" class="hidden">${Graph.atelierHtml(lk)}</div>
      <label class="fiche-lab" for="fnom">✏️ ${TR('Nom du joueur')}</label>
      <input id="fnom" class="champ" type="text" maxlength="24" value="${esc(me.name)}">
      <div class="week-why">${me.nation.flag} ${esc(me.nation.name)} · ${me.age} ${TR('ans')} · ${esc(me.style.name)}<br>
        ${TR('Talent')} <b class="fiche-talent">${potStars(me.pot)}</b> · #${me.rank} ${TR('mondial')}</div>
      <div class="chips">${forts.map(a => `<span class="chip">${esc(a.name)} ${Math.round(me.attrs[a.k])}</span>`).join('')}</div>
      <div class="bascule" id="bmain">
        <button type="button" data-v="D">${TR('Droitier')}</button><button type="button" data-v="G">${TR('Gaucher')}</button></div>
      <div class="bascule" id="brev">
        <button type="button" data-v="2">${TR('Revers à deux mains')}</button><button type="button" data-v="1">${TR('Revers à une main')}</button></div>
    </div>
    <div class="cr-bas"><button class="btn btn-primary" id="fgo">🎾 ${TR('COMMENCER LA CARRIÈRE')}</button></div>
    ${rapide ? `<button class="btn btn-ghost" id="fplan">${TR('Je préfère choisir mon plan')}</button>` : ''}
    <button class="btn btn-ghost" id="fre"${reste ? '' : ' disabled'}>🎲 ${TR('Retirer mon talent')} (${reste})</button>
    ${!reste && !G.retiragesBonus && Pub.peutRecompense() ? `<button class="btn btn-ghost btn-bonus" id="frebonus">🎬 ${TR('3 retirages de plus')}${bonusSuffixe()}</button>` : ''}
    <p class="p-meta" style="margin-top:12px">${TR('Le talent fixe votre plafond pour toute la carrière. Gaucher : service +1, échange −0,5. Revers à une main : volée +1,5, retour −1. Droitier à deux mains : neutre.')}</p>`, home);

  const marque = () => {
    document.querySelectorAll('#bmain button').forEach(b => b.classList.toggle('actif', b.dataset.v === lk.main));
    document.querySelectorAll('#brev button').forEach(b => b.classList.toggle('actif', Number(b.dataset.v) === lk.revers));
  };
  marque();
  document.querySelectorAll('#bmain button').forEach(b => b.onclick = () => { lk.main = b.dataset.v; marque(); });
  document.querySelectorAll('#brev button').forEach(b => b.onclick = () => { lk.revers = Number(b.dataset.v); marque(); });
  const atelier = () => Graph.brancherAtelier($('fatelier'), lk, () => { $('fv').innerHTML = visageSvg(lk, 116); });
  atelier();
  $('fatel').onclick = () => $('fatelier').classList.toggle('hidden');
  $('fvis').onclick = () => {
    const n = lookAlea(me.gender); n.main = lk.main; n.revers = lk.revers;
    Object.assign(lk, n);
    $('fv').innerHTML = visageSvg(lk, 116);
    $('fatelier').innerHTML = Graph.atelierHtml(lk); atelier();
  };
  const origine = me.name;
  const nomSaisi = () => { const v = ($('fnom').value || '').trim().slice(0, 24); return v || origine; };
  const lancer = choisirPlan => {
    me.name = nomSaisi();
    G.lookGarde = null; G.nomGarde = null;
    demarrerPartie();
    Pub.interstitiel('partie').then(() => {
      if (c.mode === 'express'){
        if (choisirPlan || !rapide) return exPlan();
        // Départ rapide : le meilleur plan pour un débutant, mesuré (chasser les points,
        // travailler la faiblesse du moment), et on va droit au premier match.
        Career.expressBegin(c, 'points', 'faible');
        return exRun();
      }
      /* Carrière complète : la première semaine s'ouvrait sur « Semaine libre, aucun
         tournoi au programme », sept onglets et trois boutons. On inscrit d'office le
         joueur au tournoi de la semaine : son premier écran est son premier tournoi. */
      if (!(c.seasons || []).length && !Career.entryFor(c, c.world.week)){
        const best = Career.bestFit(c, c.world.week);
        if (best) Career.enter(c, c.world.week, best.t.id);
      }
      setTab('week');
    });
  };
  $('fgo').onclick = () => lancer(false);
  if ($('fplan')) $('fplan').onclick = () => lancer(true);
  if ($('frebonus')) $('frebonus').onclick = () => Pub.recompense('retirages').then(ok => {
    if (!ok) return;
    G.retiragesBonus = 3; me.name = nomSaisi(); ficheJoueur();
  });
  $('fre').onclick = () => {
    if (reste <= 0) return;
    G.retirages = (G.retirages || 0) + 1;
    G.lookGarde = lk;
    if (nomSaisi() !== origine) G.nomGarde = nomSaisi();   // sinon on garde le nom déjà choisi
    if (window.Stats) Stats.evt('retirage', String(G.retirages));
    launch();
  };
}

/* Le circuit se construit dans un Web Worker (monde.js) pour que l'écran reste
   vivant. Au moindre souci — navigateur sans worker, erreur, délai dépassé — on
   retombe sur la construction directe, comme avant. */
function creerMonde(draft, fini){
  const direct = () => setTimeout(() => fini(Career.create(draft)), 60);
  let w = null, clos = false, garde = null;
  const repli = () => { if (clos) return; clos = true; clearTimeout(garde); try { w && w.terminate(); } catch (e){} direct(); };
  try {
    const tag = document.querySelector('script[src^="game.js"]');
    const v = tag ? (tag.getAttribute('src').split('v=')[1] || '') : '';
    w = new Worker('monde.js' + (v ? '?v=' + v : ''));
    garde = setTimeout(repli, 25000);
    w.onerror = repli;
    w.onmessage = e => {
      if (clos) return;
      let c = null;
      try { if (e.data && e.data.ok) c = Save.hydrate(JSON.parse(e.data.save)); } catch (err){}
      if (!c) return repli();
      clos = true; clearTimeout(garde); w.terminate();
      fini(c);
    };
    w.postMessage({ v, nation: NATIONS.indexOf(draft.nation), style: STYLES.indexOf(draft.style),
      origin: ORIGINS.indexOf(draft.origin), lifestyle: LIFESTYLES.indexOf(draft.lifestyle),
      gender: draft.gender, diff: draft.diff || 0, name: draft.name, mode: draft.mode || 'full',
      langue: (window.I18N && I18N.langue) || 'fr' });
  } catch (e){ repli(); }
}

/* ══════════════════ CHANGEMENT DE RYTHME ══════════════════
   L'écran de création le promet : on doit pouvoir changer d'avis. Les deux modes
   partagent le même moteur et le même état de carrière, donc la bascule se résume
   à changer c.mode et à repartir par la bonne porte. Un tournoi laissé en cours est
   repris proprement de part et d'autre : le mode complet retrouve son tableau,
   le mode Express le termine tout seul. */
function switchMode(to){
  const c = G.c;
  if (!c || c.mode === to) return;
  c.mode = to;
  G.exReturn = null;
  if (to === 'express'){
    // On conserve le quota de matchs clés déjà consommé cette année : sans ça,
    // un aller-retour express → complet → express le remettait à zéro.
    const dejaJoues = (c.express && c.express.year === c.world.year) ? c.express.keyCount : 0;
    c.express = null;
    G.exKeyCarry = dejaJoues;
    autosave(true);
    return exPlan();
  }
  c.express = null;
  G.tab = 'week';
  autosave(true);
  setTab('week');
}

/* Le bouton qui va vers l'autre rythme, avec ce qu'il faut de mise en garde. */
function modeSwitchBtn(){
  const c = G.c;
  return c.mode === 'express'
    ? `<button class="btn btn-ghost" id="tofull">🗓️ ${TR('Passer en carrière complète')}</button>`
    : `<button class="btn btn-ghost" id="toexp">⚡ ${TR('Passer en carrière express')}</button>`;
}
function wireModeSwitch(){
  const a = $('tofull'), b = $('toexp');
  if (a) a.onclick = () => {
    if (confirm(TR('Passer en carrière complète ?\n\nVous reprendrez la main sur chaque semaine et chaque match.') + ' '
      + TR('Votre classement, votre équipe et votre saison en cours sont conservés.'))) switchMode('full');
  };
  if (b) b.onclick = () => {
    if (confirm(TR('Passer en carrière express ?\n\nVous fixerez un plan pour l\'année et ne reprendrez la main que sur les matchs décisifs.') + ' '
      + TR('Votre classement, votre équipe et votre saison en cours sont conservés.'))) switchMode('express');
  };
}

/* ══════════════════ CADRE DE CARRIÈRE ══════════════════ */
function topbar(){
  const c = G.c, me = c.me, w = c.world;
  $('tb-name').innerHTML = `<span class="tb-vis">${visageSvg(lookDe(c), 26)}</span>` + esc(me.name) + ' ' + me.nation.flag;
  $('tb-sub').textContent = `${me.age} ${TR('ans')} · ${me.style.short} · ${TR('sem.')} ${w.week}/${World.W} ${w.year}`;
  $('tb-rank').textContent = '#' + me.rank;
  const mo = $('tb-money');
  mo.textContent = M$(c.money);
  mo.className = 'tb-money' + (c.money < 0 ? ' neg' : '');

  const bar = (id, v) => { const e = $(id); e.style.width = Math.max(2, v)+'%';
    e.style.background = v>62 ? 'var(--good)' : v>35 ? 'var(--warn)' : 'var(--bad)'; };
  bar('mb-fit', c.fitness); bar('mb-body', Career.bodyAvg(c)); bar('mb-mor', c.moral);
}

document.querySelectorAll('.tab').forEach(t => t.onclick = () => setTab(t.dataset.tab));

function setTab(tab){
  const change = G.tab !== tab || !$('sc-career').classList.contains('active');
  G.tab = tab;
  if (window.Stats && G.c) Stats.pouls(G.c);
  if (tab !== 'week') setSurface('');
  if (G.exReturn && tab === 'week'){ const f = G.exReturn; G.exReturn = null; return f(); }
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  topbar();
  $('tab-body').innerHTML = '';
  ({ week:tabWeek, cal:tabCal, train:tabTrain, team:tabTeam, rank:tabRank,
     prog:tabProg, me:tabMe })[tab]();
  show('sc-career');
  if (change){
    const tb = $('tab-body');
    tb.classList.remove('entre', 'entre-g', 'entre-d');
    void tb.offsetWidth;                       // relance l'animation
    tb.classList.add(G.glisse ? 'entre-' + G.glisse : 'entre');
  }
  G.glisse = null;
}

/* Glisser du doigt pour passer d'un onglet au suivant. On ignore le geste
   s'il part d'une zone qui défile elle-même à l'horizontale. */
(function(){
  const ORDRE = ['week', 'cal', 'train', 'team', 'rank', 'prog', 'me'];
  const z = $('tab-body'); let x0 = null, y0 = 0, t0 = 0;
  z.addEventListener('touchstart', e => {
    x0 = null;
    if (e.touches.length !== 1) return;
    for (let n = e.target; n && n !== z; n = n.parentElement){
      if (n.scrollWidth > n.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return;
      if (/^(INPUT|SELECT|TEXTAREA|CANVAS)$/.test(n.tagName)) return;
    }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
  }, { passive:true });
  z.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8 || Date.now() - t0 > 600) return;
    const j = ORDRE.indexOf(G.tab) + (dx < 0 ? 1 : -1);
    if (j < 0 || j >= ORDRE.length) return;
    G.glisse = dx < 0 ? 'g' : 'd';
    setTab(ORDRE[j]);
  }, { passive:true });
})();
const body = h => { $('tab-body').innerHTML = h; bonusInjecte($('tab-body'), G.tab); };

/* ══════════════════ COUPS DE POUCE ══════════════════
   Facultatifs, contre une vidéo (ou gratuits en version sans pub), six par jour.
   Jamais dans le défi du jour : tout le monde y joue à armes égales. */
function creeMatch(a, b, o){ const m = MatchEngine.create(a, b, o); m._re = [a, b, o]; m.trace = []; return m; }
/* Les points viennent d'être joués par le moteur : on les montre sur le court en
   direct, puis on met l'écran à jour. Un appui sur « Passer » saute à la fin. */
function animerPuis(m, points, vitesse){
  const ctrl = $('match-ctrl');
  $('sc-match').classList.remove('decision'); ctrl.classList.add('jeu');   // le point se joue sur le grand court
  ctrl.innerHTML = `<div class="jeu-bas"><button class="btn btn-ghost" id="dpasser">⏩ ${TR('Passer')}</button></div>`;
  $('dpasser').onclick = () => Direct.passer();
  Direct.jouer(points, m, { vitesse }, () => { if (G.match === m) renderMatch(); });
}
function bonusSuffixe(){ return Pub.sansPub ? '' : ` <span class="bonus-vid">${TR('vidéo')}</span>`; }
const BONUS = {
  prime: { ou:['week', 'plan'], si:c => c.money < 0,
    titre:() => TR('Prime de sponsor'), desc:c => TR('Un partenaire renfloue votre caisse :') + ' +' + M$(primeDe(c)),
    fait:c => { const p = primeDe(c); c.money += p; return TR('Prime versée :') + ' +' + M$(p); } },
  soins: { ou:['week', 'plan'], si:c => Career.isInjured(c) && Career.injuryWeeksLeft(c) > 1,
    titre:() => TR('Soins intensifs'), desc:() => TR('Deux semaines d\'indisponibilité en moins.'),
    fait:c => { c.me.injuredUntil = Math.max(c.world.absWeek + 1, c.me.injuredUntil - 2); return TR('Retour avancé de deux semaines.'); } },
  boost: { ou:['train'], si:c => !c._boost && !Career.entryFor(c, c.world.week) && !Career.isInjured(c),
    titre:() => TR('Séance doublée'), desc:() => TR('Votre prochaine semaine d\'entraînement compte double.'),
    fait:c => { c._boost = true; return TR('Séance doublée : choisissez votre travail de la semaine.'); } }
};
/* La moitié de la dette, entre 5 et 50 k€ : de quoi repartir, pas de quoi s'enrichir. */
function primeDe(c){ return Math.min(0.05, Math.max(0.005, -c.money * 0.5)); }
function bonusInjecte(racine, ou){
  const c = G.c; if (!racine || !c || c.defi || c.retired) return;
  const msg = G.bonusMsg; G.bonusMsg = null;
  const liste = Pub.peutRecompense() ? Object.keys(BONUS).filter(k => BONUS[k].ou.includes(ou) && BONUS[k].si(c)) : [];
  if (!liste.length && !msg) return;
  const d = document.createElement('div'); d.className = 'bonus';
  d.innerHTML = (msg ? `<div class="bonus-ok">✓ ${esc(msg)}</div>` : '') + liste.map(k =>
    `<button type="button" class="bonus-b" data-bonus="${k}"><span class="bonus-i">🎬</span>
      <span class="r-main"><span class="bonus-t">${BONUS[k].titre()}${bonusSuffixe()}</span>
      <span class="bonus-d">${BONUS[k].desc(c)}</span></span></button>`).join('') +
    (liste.length ? `<div class="bonus-n">${TR('Coups de pouce restants aujourd\'hui :')} ${Pub.restant}/${Pub.PLAFOND}</div>` : '');
  const avant = racine.querySelector('.btn-primary, .pick-row, .sec');
  if (avant && avant.parentNode === racine) racine.insertBefore(d, avant); else racine.appendChild(d);
  d.querySelectorAll('[data-bonus]').forEach(b => b.onclick = () => Pub.recompense(b.dataset.bonus).then(ok => {
    if (!ok) return;
    c.aides = (c.aides || 0) + 1;      // signalé au classement mondial
    G.bonusMsg = BONUS[b.dataset.bonus].fait(c);
    autosave(true);
    if (ou === 'plan') exPlan(); else setTab(G.tab);
  }));
}

function sansPubScreen(retour){
  fullScreen(`<div class="week-hero"><div class="week-when">${TR('SANS PUBLICITÉ')}</div>
      <div class="week-what">${TR('Jouez sans interruption')}</div>
      <div class="week-why">${TR('Un seul achat, pour toujours : plus aucune publicité imposée, et tous les coups de pouce sans regarder de vidéo.')}</div></div>
    <button class="btn btn-primary" id="sp-go">${TR('ACHETER')} — ${Pub.prix}</button>
    <button class="btn btn-ghost" id="sp-re">${TR('RESTAURER UN ACHAT')}</button>
    <div class="p-meta" id="sp-msg">${TR('Paiement unique, sans abonnement. Déjà acheté sur un autre appareil ? Touchez « Restaurer un achat ».')}</div>`, retour);
  const suite = ok => { if (ok) return retour(); if ($('sp-msg')) $('sp-msg').textContent = TR('Achat non finalisé.'); };
  $('sp-go').onclick = () => Pub.acheter().then(suite);
  $('sp-re').onclick = () => Pub.restaurer().then(ok => { if (ok) return retour(); if ($('sp-msg')) $('sp-msg').textContent = TR('Aucun achat à restaurer.'); });
}

/* ══════════════════ ONGLET SEMAINE ══════════════════ */
function tabWeek(){
  const c = G.c, w = c.world;
  const wk = Career.beginWeek(c);
  const def = Career.defending(c, w.week);

  if (wk.type === 'injured'){
    setSurface('');
    body(`<div class="week-hero">
      <div class="week-when">${TR('SEMAINE')} ${w.week} · ${w.year}</div>
      <div class="week-what">🩹 ${c.me.injury ? c.me.injury.name : TR('Blessé')}</div>
      <div class="week-why">${c.me.injury ? c.me.injury.label : TR('Indisponible')} —
        ${TR('encore')} <b>${wk.weeks} ${wk.weeks>1?TR('semaines'):TR('semaine')}</b> ${TR('avant le retour à la compétition.')}</div>
      <div class="chips"><span class="chip bad">${TR('Aucun tournoi possible')}</span>
        ${def ? `<span class="chip warn">${def} ${TR('pts perdus cette semaine')}</span>` : ''}</div>
    </div>
    <button class="btn btn-primary" id="go">${TR('PASSER LA SEMAINE EN RÉÉDUCATION')}</button>
    <button class="btn btn-ghost" id="ff">⏩ ${TR('PASSER PLUSIEURS SEMAINES')}</button>
    <div class="sec">${TR('ÉTAT DU CORPS')}</div>${bodyHtml()}`);
    $('go').onclick = () => { const m = Career.rehabWeek(c); advanceWeek(null, m ? [{txt:m,good:true}] : []); };
    $('ff').onclick = ffScreen;
    return;
  }

  if (wk.type === 'tournament'){
    const t = wk.t, tier = TIERS[t.tier];
    const cut = World.estimateCut(w, t);
    setSurface(t.surf);
    body(`<div class="week-hero surf-${t.surf}">
      <div class="hero-court">${courtSvg(t.surf, { h:52 })}</div>
      <div class="week-when">${TR('SEMAINE')} ${w.week} · ${w.year}</div>
      <div class="week-what">${nomTournoi(t.name)}</div>
      <div class="week-why">${tier.name} · ${TR('tableau de')} ${t.draw}${
        (t.span||1) > 1 ? ` · ${t.span} ${TR('semaines')}` : ''} · ${TR('dotation')} ${M$(tier.prize[tier.prize.length-1])} ${TR('au vainqueur')}</div>
      <div class="chips">
        <span class="chip ${t.surf}">${SURFACES[t.surf].icon} ${SURFACES[t.surf].name}</span>
        <span class="chip">${tier.pts[tier.pts.length-1]} ${TR('pts au vainqueur')}</span>
        <span class="chip ${wk.status==='direct'?'good':'warn'}">${wk.status==='direct'?TR('Entrée directe'):TR('Qualifications')}</span>
        ${def ? `<span class="chip warn">${def} ${TR('pts à défendre')}</span>` : ''}
        ${c.fitness < 45 ? `<span class="chip bad">${TR('Fraîcheur')} ${Math.round(c.fitness)} %</span>` : ''}
      </div></div>
      ${!(c.seasons || []).length && !c.me.wins && !c.me.losses ? `<div class="panel guide-1"><div class="r-s">
        <b>${TR('Votre premier tournoi.')}</b> ${TR('Touchez « Disputer le tournoi » : vous jouez le match jeu par jeu, et les points décisifs sont pour vous.')}</div></div>` : ''}
      <button class="btn btn-primary" id="go">${TR('DISPUTER LE TOURNOI')}</button>
      <button class="btn btn-ghost" id="skip">${TR('Renoncer et travailler cette semaine')}</button>
      <button class="btn btn-ghost" id="ff">⏩ ${TR('AVANCE RAPIDE')}</button>
      ${objectiveHtml()}${Saga.recordsEnVue(c)}${Saga.carnetHtml(c)}${feedHtml(4)}`);
    $('go').onclick = () => openTournament(t, wk.status);
    $('skip').onclick = () => { Career.clearEntry(c, w.week); setTab('week'); };
    $('ff').onclick = ffScreen;
    return;
  }

  const best = Career.bestFit(c, w.week);
  setSurface('');
  body(`<div class="week-hero">
    <div class="week-when">${TR('SEMAINE')} ${w.week} · ${w.year}</div>
    <div class="week-what">${TR('Semaine libre')}</div>
    <div class="week-why">${TR('Aucun tournoi au programme. C\'est le moment de travailler, de récupérer, ou de gagner un peu d\'argent.')}</div>
    <div class="chips">
      ${def ? `<span class="chip warn">${def} ${TR('pts à défendre — non défendus')}</span>` : ''}
      <span class="chip">${TR('Fraîcheur')} ${Math.round(c.fitness)} %</span>
      <span class="chip ${c.money<0?'bad':''}">${TR('Trésorerie')} ${M$(c.money)}</span>
    </div></div>
    ${best ? `<button class="btn btn-accent" id="ins">${TR('S\'INSCRIRE À')} ${esc(nomTournoi(best.t.name).toUpperCase())}</button>` : ''}
    <button class="btn btn-primary" id="work">${TR('CHOISIR LE TRAVAIL DE LA SEMAINE')}</button>
    <button class="btn btn-ghost" id="ff">⏩ ${TR('AVANCE RAPIDE')}</button>
    ${objectiveHtml()}${Saga.recordsEnVue(c)}${Saga.carnetHtml(c)}${feedHtml(5)}
    <div class="sec">${TR('BOÎTE DE RÉCEPTION')}</div>${inboxHtml(3)}`);
  if (best) $('ins').onclick = () => { Career.enter(c, w.week, best.t.id); setTab('week'); };
  $('work').onclick = () => setTab('train');
  $('ff').onclick = ffScreen;
}

/* ══════════════════ MODE EXPRESS ══════════════════
   Une saison = un plan. Puis on ne rend la main que sur ce qui compte. */

function exPlan(){
  const c = G.c;
  G.bonusPlan = true;
  if (window.Stats) Stats.voir('plan-saison');
  G.ui.exPlan = G.ui.exPlan || 'points';
  // On garde une compatibilité avec les parties commencées avant les axes de travail :
  // un ancien identifiant de bloc n'est plus une valeur valide ici.
  if (!TRAIN_AXES.some(a => a.id === G.ui.exTrain)) G.ui.exTrain = 'faible';
  const ob = c.objective;

  let h = `<div class="week-hero">
      <div class="week-when">${TR('SAISON')} ${c.world.year} · ${c.me.age} ${TR('ANS')}</div>
      <div class="week-what">${c.derniere === c.world.year ? TR('Votre dernière saison') : TR('Votre plan pour l\'année')}</div>
      <div class="week-why">${TR('Vous fixez une ligne, le circuit s\'occupe du reste.')}</div>
      <div class="chips"><span class="chip">#${c.me.rank} ${TR('mondial')}</span>
        <span class="chip">${TR('Fraîcheur')} ${Math.round(c.fitness)} %</span>
        <span class="chip">${TR('Corps')} ${Math.round(Career.bodyAvg(c))} %</span>
        <span class="chip ${c.money<0?'bad':''}">${M$(c.money)}</span></div></div>
    ${ob ? `<div class="panel" style="border-left:3px solid var(--warn)">
      <div class="r-t">🎯 ${esc(ob.label)}</div>
      <div class="r-s">${TX('Prime de {m} si vous y arrivez.', { m:M$(ob.reward) })}</div></div>` : ''}
    ${c.derniere === c.world.year ? Saga.derniereHtml(c) : ''}
    ${Saga.sponsorHtml(c)}
    ${Saga.recordsEnVue(c)}
    <div class="sec">${TR('OÙ JOUER CETTE ANNÉE')}</div><div id="explans"></div>
    <div class="sec">${TR('QUOI TRAVAILLER')}</div><div id="extr"></div>
    <div class="sec">${TR('VOTRE ÉQUIPE')}</div>
    <div class="panel"><div class="r-s">${STAFF_ROLES.map(r => {
        const s = Career.staffOf(c, r.k);
        return `${r.icon} ${esc(s.name)}`;
      }).join(' · ')}<br><span style="color:var(--txt3)">${TX('Charges {m} par semaine.', { m:M$(Career.weeklyCost(c)) })}</span></div></div>
    <button class="btn btn-ghost" id="exteam">🧢 ${TR('CHANGER MON ÉQUIPE')}</button>
    <button class="btn btn-primary" id="exgo">${TR('LANCER LA SAISON')}</button>
    ${c.derniere === c.world.year ? '' : Saga.derniereHtml(c)}
    ${c.seasons.length ? `<button class="btn btn-ghost" id="exlivre">📖 ${TR('LE LIVRE DU CIRCUIT')}</button>` : ''}
    ${modeSwitchBtn()}
    ${feedHtml(3)}`;
  fullScreen(h);
  wireModeSwitch();
  Saga.sponsorBrancher(c, exPlan); Saga.derniereBrancher(c, exPlan);
  if ($('exlivre')) $('exlivre').onclick = () => Saga.livre(exPlan);
  $('exteam').onclick = exTeam;

  SEASON_PLANS.forEach(pl => {
    const b = el('button','pick-row'+(G.ui.exPlan===pl.id?' sel':''),
      `<span class="r-main"><span class="pr-t">${pl.icon} ${pl.name}</span>
       <span class="pr-d">${pl.desc}</span></span>`);
    b.onclick = () => { G.ui.exPlan = pl.id; exPlan(); };
    $('explans').appendChild(b);
  });
  TRAIN_AXES.forEach(a => {
    const b = el('button','pick-row'+(G.ui.exTrain===a.id?' sel':''),
      `<span class="r-main"><span class="pr-t">${a.icon} ${a.name}</span>
       <span class="pr-d">${a.desc}</span></span>
       <span class="pr-r">${(() => {
         const tr = TRAININGS.find(t => t.id === Career.trainingForAxis(c, a.id));
         return tr ? tr.icon + '<br>' + tr.name : '';
       })()}</span>`);
    b.onclick = () => { G.ui.exTrain = a.id; exPlan(); };
    $('extr').appendChild(b);
  });
  $('exgo').onclick = () => {
    Career.expressBegin(c, G.ui.exPlan, G.ui.exTrain);
    if (G.exKeyCarry){ c.express.keyCount = G.exKeyCarry; G.exKeyCarry = 0; }
    exRun();
  };
}

/* En mode Express on ne voit jamais la barre d'onglets : sans cet écran, aucun
   entraîneur, aucun kiné n'était recrutable de toute la carrière. On règle donc
   son équipe une fois par an, depuis le plan de saison. */
function exTeam(){
  const c = G.c;
  fullScreen(`<div class="week-hero">
      <div class="week-when">${TR('VOTRE ÉQUIPE')} · ${c.world.year}</div>
      <div class="week-what">${TR('Qui travaille avec vous')}</div>
      <div class="week-why">${TR('Un entraîneur fait progresser votre jeu semaine après semaine. Un préparateur physique vous évite les blessures, un kiné vous remet debout plus vite. Tout cela se paie chaque semaine, jouée ou non.')}</div>
      <div class="chips"><span class="chip ${c.money<0?'bad':''}">${M$(c.money)} ${TR('en caisse')}</span>
        <span class="chip">${TR('Charges')} ${M$(Career.weeklyCost(c))}${TR('/sem.')}</span>
        <span class="chip">#${c.me.rank} ${TR('mondial')}</span></div>
      <div class="week-why" style="margin-top:8px">${TR('Talent brut')} <b>${c.me.pot}</b> ·
        ${TR('plafond atteignable avec cette équipe')} <b style="color:var(--gold)">${Career.effPot(c)}</b>
        <span style="color:var(--txt3)">${TR('— il faut 80 pour le top 100, 91 pour le top 10.')}</span></div></div>
    ${staffPackHtml(c)}
    ${G.ui.staffDetail ? `<div class="sec">${TR('POSTE PAR POSTE')}</div>${staffPickHtml(c)}` : ''}
    <button class="btn btn-ghost" id="exteam-det">${G.ui.staffDetail
      ? TR('▲ Masquer le détail') : TR('⚙️ Ajuster poste par poste')}</button>
    <button class="btn btn-primary" id="exteam-ok">${TR('REVENIR AU PLAN DE SAISON')}</button>`);
  wireStaffPicks(c, exTeam);
  $('exteam-det').onclick = () => { G.ui.staffDetail = !G.ui.staffDetail; exTeam(); };
  $('exteam-ok').onclick = exPlan;
}

/* Les quatre formules, en façade. */
function staffPackHtml(c){
  const cur = Career.currentStaffPack(c);
  return STAFF_PACKS.map(p => {
    // Ce que la formule donnerait réellement, compte tenu des finances du moment.
    const avant = Object.assign({}, c.staff), packAvant = c.staffPack;
    Career.applyStaffPack(c, p.id);
    const cap = Career.effPot(c), cout = Career.weeklyCost(c);
    const noms = STAFF_ROLES.map(r => Career.staffOf(c, r.k).name);
    c.staff = avant; c.staffPack = packAvant;
    return `<button class="pick-row${cur===p.id?' sel':''}" data-pack="${p.id}">
      <span class="r-main"><span class="pr-t">${p.icon} ${esc(p.name)}</span>
      <span class="pr-d">${esc(p.desc)}</span>
      <span class="pr-d" style="opacity:.65">${noms.map(esc).join(' · ')}</span></span>
      <span class="pr-r">${cout > BAL.weeklyBase ? M$(cout)+TR('/sem.') : TR('gratuit')}<br>
        <b style="color:var(--gold)">${TR('plafond')} ${cap}</b></span></button>`;
  }).join('');
}

/* Les clics, communs aux formules et au détail poste par poste. */
function wireStaffPicks(c, redraw, box){
  const root = $(box || 'full-body');
  root.querySelectorAll('[data-pack]').forEach(b => b.onclick = () => {
    Career.applyStaffPack(c, b.dataset.pack); autosave(); redraw();
  });
  root.querySelectorAll('[data-role]').forEach(b => b.onclick = () => {
    if (b.disabled) return;
    c.staff[b.dataset.role] = b.dataset.id;
    c.staffPack = null;                 // on sort des formules dès qu'on ajuste à la main
    autosave(); redraw();
  });
}

/* Avance jusqu'à la prochaine décision. */
function exRun(){
  const c = G.c;
  fullScreen(`<div class="card" style="text-align:center;padding:38px 18px">
    <div class="week-what">${TR('SAISON')} ${c.world.year} — ${TR('EN COURS')}</div>
    <p class="week-why" style="margin-top:8px">${TR('Semaine')} ${c.world.week} / ${World.W}…</p></div>`);
  if (window.Stats) Stats.pouls(c);
  setTimeout(() => {
    let r;
    // Une exception ici laissait l'écran figé sur « SAISON EN COURS », sans rien dire.
    // Un blocage muet est le pire des défauts : on le rend visible et on offre une sortie.
    try { r = Career.expressAdvance(c); }
    catch (err){ return exCrash(err); }
    Saga.nouveautes(c);
    autosave();
    if (!r) return exCrash(new Error('expressAdvance n\'a rien renvoyé'));
    if (r.type === 'keyMatch')   return exKeyMatch(r);
    if (r.type === 'event')      return eventScreen(r.event, exRun);
    if (r.type === 'seasonEnd')  return exSeasonEnd(r);
    if (r.type === 'careerEnd')  return Saga.raccrocher();
    if (r.type === 'needPlan')   return exPlan();
    exRun();
  }, 30);
}

/* La saison n'a pas pu avancer. On le dit, et on laisse une porte de sortie. */
function exCrash(err){
  const c = G.c;
  console.error('[VAMONOS TENNIS] blocage en saison', c && c.world ? c.world.year : '?', err);
  fullScreen(`<div class="card"><div class="card-cat">⚠️ ${TR('LA SAISON N\'A PAS PU AVANCER')}</div>
    <div class="card-txt">${TX('Le circuit s\'est arrêté en <b>{a}</b>, semaine {s}.', { a:c.world.year, s:c.world.week })}
      ${TR('Votre carrière est intacte — c\'est le déroulé de la saison qui a buté.')}</div>
    <div class="p-meta" style="margin-top:10px;font-family:monospace;font-size:11px;
      word-break:break-word;opacity:.75">${esc(String(err && err.message || err))}</div>
    <div class="card-opts">
      <button class="btn btn-primary" id="ex-retry">${TR('RÉESSAYER')}</button>
      <button class="btn btn-ghost" id="ex-plan">${TR('REVENIR AU PLAN DE SAISON')}</button>
      <button class="btn btn-ghost" id="ex-full">${TR('PASSER EN CARRIÈRE COMPLÈTE')}</button>
    </div></div>`);
  $('ex-retry').onclick = exRun;
  $('ex-plan').onclick  = () => { c.express = null; exPlan(); };
  $('ex-full').onclick  = () => switchMode('full');
}

/* Le match qui compte : on n'en joue que les points décisifs. */
function exKeyMatch(r){
  const c = G.c, st = r.st, opp = r.opp;
  const tier = TIERS[r.t.tier];
  const round = st.davis ? TR('Finale de Coupe Davis') : Career.roundName(st, st.round);
  const sc = st.davis ? null : Career.scout(c, opp, r.t.surf);
  setSurface(r.t.surf);

  fullScreen(`<div class="mh surf-${r.t.surf}">
      <div class="mh-court">${courtSvg(r.t.surf, { h:58 })}</div>
      <div class="mh-top">${esc(tier.name.toUpperCase())} · ${esc(nomTournoi(r.t.name).toUpperCase())}</div>
      <div class="week-what" style="margin-top:4px">${esc(round)}</div>
      <div class="week-why">${
        c.express && !c.express.premierJoue && !(c.seasons || []).length
          ? TR('Votre premier match sur le circuit. Vous n\'en jouerez que les points décisifs.')
        : !(c.seasons || []).length
          ? TR('Un match à votre portée. Vous n\'en jouerez que les points décisifs.')
        : c.releve && opp.id === c.releve.id
          ? TR('La relève est de l\'autre côté du filet. Tout le monde regarde ce match, et personne ne vous le dira.')
        : opp.id === c.rival.id
          ? TR('Votre rival est de l\'autre côté du filet. Vous n\'en jouerez que les points décisifs.')
        : c.derniere === c.world.year
          ? TR('Il n\'y en aura plus beaucoup comme celui-là. Vous en jouerez les points décisifs.')
          : TR('Le match de votre saison. Vous n\'en jouerez que les points décisifs.')}</div>
    </div>
    <div class="week-hero">
      <div class="week-when">${TR('FACE À VOUS')}</div>
      <div class="week-what">${esc(opp.name)} ${opp.nation.flag}</div>
      <div class="week-why">#${opp.rank} ${TR('mondial')} · ${opp.age} ${TR('ans')} · ${opp.style.name}</div>
    </div>
    ${sc ? scoutHtml(sc) : ''}
    <div class="sec">${TR('VOTRE PLAN DE JEU')}</div><div id="tacbox"></div>
    <div class="cr-bas"><button class="btn btn-primary" id="play">${TR('ENTRER SUR LE COURT')}</button></div>`);

  const reco = sc ? sc.tactic : 'balanced';
  if (!G.ui.tacticTouched) G.ui.tactic = reco;
  TACTICS.forEach(tc => {
    const b = el('button','pick-row'+((G.ui.tactic||'balanced')===tc.id?' sel':'')+(tc.id===reco?' reco':''),
      `<span class="r-main"><span class="pr-t">${tc.icon} ${tc.name}</span>
       <span class="pr-d">${tc.desc}</span></span>`);
    b.onclick = () => { G.ui.tactic = tc.id; G.ui.tacticTouched = true; exKeyMatch(r); };
    $('tacbox').appendChild(b);
  });

  $('play').onclick = () => {
    const m = creeMatch(c.me, opp, {
      surface: r.t.surf,
      // Sur le circuit féminin, tout se joue en deux sets gagnants — Chelems compris.
      bo5: c.me.gender === 'w' ? false : (st.davis ? true : !!tier.bo5),
      tournament: nomTournoi(r.t.name), round,
      tacticA: G.ui.tactic || 'balanced',
      fatigueA: Math.max(0, 100 - c.fitness), fatigueB: opp.fatigue || 0,
      clutchBonus: Career.clutchAgainst(c, opp)
    });
    m.maxMoments = m.bo5 ? 4 : 3;
    // Le tout premier match de la carrière : plus de décisions, et dès le premier set.
    if (c.express && !c.express.premierJoue && !(c.seasons || []).length){ m.premier = true; m.maxMoments = 5; }
    G.match = m; G.exMatch = true;
    if (window.Stats){ Stats.premierMatch(); Stats.voir('match'); }
    MatchEngine.playAll(m);       // on file jusqu'au premier point qui compte
    renderMatch();
    show('sc-match');
  };
}

/* Bilan de fin de saison, condensé. */
function exSeasonEnd(r){
  const c = G.c, s = r.season, log = r.log || [];
  if (c && c.defi && s) return finDefi(c, s);     // un défi = une saison, point.
  if (window.Stats) Stats.voir('bilan-saison');
  if (!s) return exPlan();
  if (s.titles && s.titles.length && c.seasons.length >= 2) Pub.avis();
  const prev = c.seasons.length > 1 ? c.seasons[c.seasons.length-2] : null;
  const move = prev ? (s.rank < prev.rank
      ? `<span style="color:var(--good)">▲ ${prev.rank - s.rank} ${TR('places')}</span>`
      : s.rank > prev.rank ? `<span style="color:var(--bad)">▼ ${s.rank - prev.rank} ${TR('places')}</span>`
      : TR('— stable')) : '';
  const forts = log.filter(x => x.good).slice(-8);
  /* Le plus beau titre de la saison a droit à sa coupe. */
  const gagnes = log.filter(x => x.res === 'VAINQUEUR' && x.tier)
    .map(x => ({ x, t: Object.values(TIERS).find(k => k.short === x.tier) })).filter(o => o.t && o.t.id !== 'olympics')
    .sort((a, b) => b.t.prio - a.t.prio);
  const fete = gagnes.length ? { look: lookDe(c), nom: c.me.name, tournoi: nomTournoi(gagnes[0].x.name),
    niveau: gagnes[0].t.name + (s.titles.length > 1 ? ' · ' + TX('{n} titres cette saison', { n:s.titles.length }) : ''),
    surf: gagnes[0].x.surf, annee: s.year, cat: Graph.catDe(gagnes[0].t.id) } : null;

  let h = (fete ? Graph.feteTitre(fete) + `<button class="btn btn-ghost" id="fete-partage">📣 ${TR('PARTAGER CE TITRE')}</button>` : '')
    + `<div class="week-hero">
      <div class="week-when">${TR('SAISON')} ${s.year} · ${s.age} ${TR('ANS')}</div>
      <div class="week-what">#${s.rank} ${TR('mondial')}</div>
      <div class="week-why">${move}</div>
      ${s.headline?`<div class="week-why" style="font-style:italic;color:var(--gold);margin-top:6px">📰 ${esc(s.headline)}</div>`:''}
      ${(s.awards&&s.awards.length)?`<div class="chips">${s.awards.map(k=>
        `<span class="chip good">${AWARDS[k].icon} ${AWARDS[k].name}</span>`).join('')}</div>`:''}
    </div>
    <div class="stat-grid">
      <div class="sg"><b>${s.w}–${s.l}</b><span>${TR('BILAN')}</span></div>
      <div class="sg"><b>${s.titles.length}</b><span>${TR('TITRES')}</span></div>
      <div class="sg"><b>${s.points}</b><span>${TR('POINTS')}</span></div>
      <div class="sg"><b>${M$(s.prize)}</b><span>${TR('GAINS')}</span></div>
    </div>
    ${s.objective?`<div class="panel" style="border-left:3px solid ${s.objective.ok?'var(--good)':'var(--bad)'}">
      <div class="r-t">${s.objective.ok?'✔':'✘'} ${esc(s.objective.label)}</div>
      <div class="r-s">${s.objective.ok?TR('Objectif atteint — prime versée'):TR('Objectif manqué')}</div></div>`:''}
    ${forts.length?`<div class="sec">${TR('LES MOMENTS DE LA SAISON')}</div><div class="panel">${
      forts.map(x => `<div class="draw-line"><span class="dl-r">${x.tier||''}</span>
        <span><span class="dot ${x.surf}"></span> ${esc(nomTournoi(x.name))}</span>
        <span class="r-v ${x.res==='VAINQUEUR'?'dl-w':''}">${esc(TR(x.res))}</span></div>`).join('')}</div>`:''}
    ${s.injWeeks?`<div class="panel"><div class="r-s">🩹 ${s.injWeeks} ${TR('semaines d\'indisponibilité cette saison.')}</div></div>`:''}
    ${s.rivalNews?`<div class="panel"><div class="r-t" style="font-weight:400">⚔️ ${esc(s.rivalNews)}</div></div>`:''}
    ${Saga.bilanHtml(c, s)}
    ${feedHtml(3)}`;

  const pr = Career.retirementPressure(c), fini = Saga.finie(c);
  if (pr && !fini) h += `<div class="sec">${TR('FIN DE CARRIÈRE ?')}</div>
    <div class="panel" style="border-left:3px solid var(--warn)">
      ${pr.reasons.map(x=>`<div class="scnote">${esc(x)}</div>`).join('')}</div>`;

  h += `<button class="btn btn-primary" id="exnext">${fini ? TR('VOTRE DERNIER MATCH') : `${TR('SAISON')} ${s.year+1}`}</button>
    ${Appli.rappel('saison', s, () => exSeasonEnd(r))}
    <button class="btn btn-ghost" id="detail">📊 ${TR('VOIR MA PROGRESSION')}</button>
    <button class="btn btn-ghost" id="exshare">📣 ${TR('PARTAGER MA SAISON')}</button>
    <button class="btn btn-ghost" id="exlivre">📖 ${TR('LE LIVRE DU CIRCUIT')}</button>
    ${fini ? '' : modeSwitchBtn()}
    ${pr && !fini?`<button class="btn btn-ghost" id="stop">🎾 ${TR('RACCROCHER LA RAQUETTE')}</button>`:''}`;
  fullScreen(h);
  setSurface('');
  wireModeSwitch();

  // id distinct de celui du match : le bouton « CONTINUER » de l'écran de match reste
  // dans le DOM, et comme sc-match précède sc-full, getElementById('next') tombait sur
  // lui. Le bouton visible du bilan se retrouvait sans gestionnaire — clic sans effet.
  $('exnext').onclick = () => Pub.interstitiel('saison').then(() => { G.badgesSaison = []; Saga.finie(c) ? Saga.raccrocher() : exPlan(); });
  $('exlivre').onclick = () => Saga.livre(() => exSeasonEnd(r));
  $('detail').onclick = () => { G.exReturn = () => exSeasonEnd(r); setTab('prog'); };
  $('exshare').onclick = () => shareScreen(c, () => exSeasonEnd(r));
  if (fete){
    if (!r._fete){ r._fete = true; Son.jouer('victoire'); }
    $('fete-partage').onclick = async () => {
      if (window.Stats) Stats.evt('partage', 'titre');
      const etat = await Graph.partagerTitre(fete);
      const b = $('fete-partage'); if (!b) return;
      if (etat === 'copié') b.textContent = '✅ ' + TR('COPIÉ — collez où vous voulez');
      else if (etat === 'partagé') b.textContent = '✅ ' + TR('PARTAGÉ');
    };
  }
  if ($('stop')) $('stop').onclick = () => { if (confirm(TR('Mettre un terme à votre carrière ?'))) Saga.raccrocher(); };
}

/* ══════════════════ AVANCE RAPIDE ══════════════════ */
const FF_WEEKS = [
  { n:1,  label:TR('1 semaine') },
  { n:2,  label:TR('2 semaines') },
  { n:4,  label:TR('1 mois') },
  { n:8,  label:TR('2 mois') },
  { n:99, label:TR('Jusqu\'à la fin de la saison') }
];
const FF_MODES = [
  { id:'all',    label:TR('Tous les tournois'),        desc:TR('On s\'arrête à chaque tournoi pour que vous le jouiez vous-même.') },
  { id:'big',    label:TR('Masters 1000 et Chelems'),  desc:TR('Les petits tournois sont simulés, les grands rendez-vous vous attendent.') },
  { id:'majors', label:TR('Grands Chelems seulement'), desc:TR('Toute la saison est simulée sauf les quatre semaines qui comptent.') },
  { id:'none',   label:TR('Tout simuler'),             desc:TR('Aucun arrêt pour un tournoi. On ne s\'arrête que sur blessure ou événement.') }
];

function ffScreen(){
  const c = G.c;
  G.ui.ffMode = G.ui.ffMode || 'big';
  G.ui.ffTrain = G.ui.ffTrain || 'ground';
  let h = `<button class="btn-back" id="ffback">${TR('← Retour')}</button>
    <h2 class="pick-title">${TR('AVANCE RAPIDE')}</h2>
    <p class="pick-sub">${TR('Le circuit continue de tourner. Vous reprenez la main quand quelque chose l\'exige.')}</p>
    <div class="sec">${TR('S\'ARRÊTER POUR')}</div><div id="ffmodes"></div>
    <div class="sec">${TR('TRAVAIL DES SEMAINES LIBRES')}</div><div class="chips" id="fftr"></div>
    <div class="sec">${TR('AVANCER DE')}</div><div id="ffgo"></div>`;
  fullScreen(h);
  $('ffback').onclick = () => setTab('week');

  FF_MODES.forEach(m => {
    const b = el('button','pick-row'+(G.ui.ffMode===m.id?' sel':''),
      `<span class="r-main"><span class="pr-t">${m.label}</span><span class="pr-d">${m.desc}</span></span>`);
    b.onclick = () => { G.ui.ffMode = m.id; ffScreen(); };
    $('ffmodes').appendChild(b);
  });
  TRAININGS.filter(t => t.id !== 'exho').forEach(t => {
    const b = el('button','chip'+(G.ui.ffTrain===t.id?' good':''), t.icon+' '+t.name);
    b.style.cursor = 'pointer';
    b.onclick = () => { G.ui.ffTrain = t.id; ffScreen(); };
    $('fftr').appendChild(b);
  });
  FF_WEEKS.forEach(w => {
    const n = w.n === 99 ? (World.W - c.world.week + 1) : w.n;
    const b = el('button','btn btn-primary', w.label.toUpperCase() +
      (w.n === 99 ? ` (${n} ${TR('SEM.')})` : ''));
    b.onclick = () => runFF(n);
    $('ffgo').appendChild(b);
  });
}

function runFF(weeks){
  const c = G.c;
  fullScreen(`<div class="card" style="text-align:center;padding:34px 18px">
    <div class="week-what">${TR('SIMULATION EN COURS')}</div>
    <p class="week-why" style="margin-top:8px">${TX('Le circuit joue ses {n} semaines…', { n:weeks })}</p></div>`);
  setTimeout(() => {
    const r = Career.fastForward(c, weeks, {
      stopAt: G.ui.ffMode, training: G.ui.ffTrain, intensity: G.ui.intensity || 'normal'
    });
    autosave(true);
    ffRecap(r);
  }, 40);
}

function ffRecap(r){
  const c = G.c;
  const why = {
    tournament: r.t ? TX('Vous êtes attendu à <b>{x}</b>.', { x:esc(nomTournoi(r.t.name)) }) : '',
    injury: `<b style="color:var(--bad)">${TR('Blessure.')}</b> ${TR('Le calendrier s\'arrête là.')}`,
    event: TR('Quelque chose demande votre attention.'),
    season: `<b>${TR('Fin de saison')} ${r.season ? r.season.year : ''}.</b>`
  }[r.stop] || `${r.done} ${r.done>1?TR('semaines passées'):TR('semaine passée')}.`;

  let h = `<div class="week-hero">
    <div class="week-when">${TR('AVANCE RAPIDE')} · ${r.done} ${r.done>1?TR('SEMAINES'):TR('SEMAINE')}</div>
    <div class="week-what">${TR('Semaine')} ${c.world.week} · ${c.world.year}</div>
    <div class="week-why">${why}</div>
    <div class="chips"><span class="chip">#${c.me.rank} ${TR('mondial')}</span>
      <span class="chip">${c.me.points} pts</span>
      <span class="chip ${c.money<0?'bad':''}">${M$(c.money)}</span>
      <span class="chip">${TR('Fraîcheur')} ${Math.round(c.fitness)} %</span></div></div>`;

  const jour = r.log.filter(l => l.pts !== undefined || /—/.test(l.txt));
  if (jour.length){
    h += `<div class="sec">${TR('CE QUI S\'EST PASSÉ')}</div><div class="panel">` +
      jour.slice(-14).map(l => `<div class="row"><span class="r-main">
        <span class="r-t">${esc(l.txt)}</span>
        <span class="r-s">${TR('semaine')} ${l.week}</span></span>
        <span class="r-v" style="color:${l.good?'var(--good)':'var(--txt3)'}">${l.pts?('+'+l.pts+' pts'):''}</span></div>`).join('') +
      `</div>`;
  }
  h += `<button class="btn btn-primary" id="ok">${TR('CONTINUER')}</button>`;
  fullScreen(h);
  $('ok').onclick = () => {
    if (r.stop === 'event' && r.event) return eventScreen(r.event, () => setTab('week'));
    if (r.stop === 'season' && r.season) return seasonScreen(r.season);
    if (c.me.age > BAL.ageMax || c.retired) return Saga.raccrocher();
    setTab('week');
  };
}

/* L'objectif de la saison, toujours sous les yeux. */
function objectiveHtml(){
  const c = G.c, ob = c.objective;
  if (!ob) return '';
  const ok = Career.objectiveDone(c);
  return `<div class="sec">${TR('OBJECTIF')} ${ob.year}</div>
    <div class="panel" style="border-left:3px solid ${ok?'var(--good)':'var(--warn)'}">
      <div class="row"><span class="r-main">
        <span class="r-t">${esc(ob.label)}</span>
        <span class="r-s">${ok ? TR('Atteint pour l\'instant') : TR('Pas encore atteint')} · ${TR('prime')} ${M$(ob.reward)}</span></span>
        <span class="r-v" style="color:${ok?'var(--good)':'var(--warn)'}">${ok?'✔':'…'}</span></div></div>`;
}

/* Ce qui se passe sur le circuit pendant que vous jouez. */
function feedHtml(n){
  const f = (G.c.world.feed || []).slice(0, n);
  if (!f.length) return '';
  return `<div class="sec">${TR('SUR LE CIRCUIT')}</div><div class="panel">` +
    f.map(x => `<div class="row"><span class="r-main">
      <span class="r-t" style="font-weight:400;color:${
        x.kind==='big'?'var(--gold)':x.kind==='good'?'var(--good)':'var(--txt2)'}">${esc(x.txt)}</span>
      <span class="r-s">${TR('semaine')} ${x.week} · ${x.year}</span></span></div>`).join('') + `</div>`;
}

/* ══════════════════ ONGLET CALENDRIER ══════════════════ */
function tabCal(){
  const c = G.c, w = c.world;
  let h = `<div class="sec">${TR('LES SIX PROCHAINES SEMAINES')}</div>`;
  for (let k = 0; k < 6; k++){
    const week = w.week + k;
    if (week > World.W) break;
    const list = Career.eligibleTournaments(c, week);
    const cur = Career.entryFor(c, week);
    const def = c.me.pts52[week-1] || 0;
    h += `<div class="sec" style="margin-top:14px">${TR('SEMAINE')} ${week}${def?` · ${def} ${TR('PTS À DÉFENDRE')}`:''}</div>`;
    if (!list.length){ h += `<div class="empty">${TR('Aucun tournoi accessible avec votre classement.')}</div>`; continue; }
    list.slice(0, 6).forEach(x => {
      const tier = TIERS[x.t.tier], sel = cur === x.t.id;
      const fitTxt = { ideal:TR('À votre niveau'), ambitieux:TR('Au-dessus de vous'), facile:TR('Sous votre niveau') }[x.fit];
      h += `<button class="pick-row${sel?' sel':''}" data-w="${week}" data-t="${x.t.id}">
        <span class="r-main"><span class="pr-t">${esc(nomTournoi(x.t.name))}
          <span class="chip ${x.t.surf}" style="padding:1px 7px;font-size:10px">${SURFACES[x.t.surf].short}</span></span>
        <span class="pr-d">${tier.name} · ${tier.pts[tier.pts.length-1]} pts · ${M$(tier.prize[tier.prize.length-1])}</span></span>
        <span class="pr-r">${x.status==='direct'?'<b style="color:var(--good)">' + TR('Direct') + '</b>':'<b style="color:var(--warn)">' + TR('Qualifs') + '</b>'}<br>${fitTxt}</span>
      </button>`;
    });
  }
  body(h);
  $('tab-body').querySelectorAll('.pick-row').forEach(b => b.onclick = () => {
    const week = +b.dataset.w;
    Career.entryFor(c, week) === b.dataset.t ? Career.clearEntry(c, week) : Career.enter(c, week, b.dataset.t);
    setTab('cal');
  });
}

/* ══════════════════ ONGLET TRAVAIL ══════════════════ */
function tabTrain(){
  const c = G.c;
  if (Career.entryFor(c, c.world.week)){
    body(`<div class="empty">${TR('Vous êtes inscrit à un tournoi cette semaine.')}<br>
      ${TR('Annulez l\'inscription depuis l\'onglet Semaine pour travailler à la place.')}</div>`);
    return;
  }
  const lvlT = Math.round(World.refreshLevel(c.me)), capT = Career.effPot(c);
  const dAge = c.me.age - (c.me.peak || 26);
  const phase = dAge < -2 ? TR('Vos années de construction : chaque bloc paie.')
    : dAge <= 0 ? TR('Approche du pic : les gains ralentissent, la précision compte.')
    : dAge <= 2 ? TR('Au pic. On affine, on n\'empile plus.')
    : TR('Après le pic : l\'entraînement freine le déclin, il ne construit plus.');
  let h = `<div class="panel"><div class="r-s">${TR('Niveau')} <b>${lvlT}</b> · ${TR('plafond avec votre équipe')}
      <b style="color:var(--gold)">${capT}</b> · ${c.me.age} ${TR('ans')} — ${phase}</div></div>
    <div class="sec">${TR('LE TRAVAIL DE LA SEMAINE')}</div>`;
  TRAININGS.forEach(t => {
    const load = t.load > 1 ? TR('Charge forte') : t.load > 0.5 ? TR('Charge moyenne') : t.load > 0 ? TR('Charge légère') : TR('Récupération');
    h += `<button class="pick-row" data-tr="${t.id}">
      <span class="r-main"><span class="pr-t">${t.icon} ${t.name}</span>
      <span class="pr-d">${t.desc}</span></span>
      <span class="pr-r">${load}${t.attrs.length?'<br>'+t.attrs.map(k=>ATTRS.find(a=>a.k===k).name).join(', '):''}</span>
    </button>`;
  });
  h += `<div class="sec">${TR('INTENSITÉ')}</div><div class="chips" id="ints"></div>`;
  body(h);
  const box = $('ints');
  INTENSITIES.forEach(i => {
    const b = el('button','chip'+(G.ui.intensity===i.id||(!G.ui.intensity&&i.id==='normal')?' good':''), i.name);
    b.style.cursor='pointer';
    b.onclick = () => { G.ui.intensity = i.id; setTab('train'); };
    box.appendChild(b);
  });
  $('tab-body').querySelectorAll('[data-tr]').forEach(b => b.onclick = () => {
    const log = Career.train(c, b.dataset.tr, G.ui.intensity || 'normal');
    advanceWeek(null, log);
  });
}

/* ══════════════════ ONGLET ÉQUIPE ══════════════════ */
function tabTeam(){
  const c = G.c;
  const cost = Career.weeklyCost(c);
  let h = `<div class="sec">${TR('FINANCES')}</div>
    <div class="panel"><div class="row"><span class="r-main"><span class="r-t">${TR('Trésorerie')}</span></span>
      <span class="r-v" style="color:${c.money<0?'var(--bad)':'var(--good)'}">${M$(c.money)}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Charges hebdomadaires')}</span>
        <span class="r-s">${TR('staff, voyages, hôtels, cordages')}</span></span><span class="r-v">${M$(cost)}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Sur une saison')}</span></span>
        <span class="r-v">${M$(cost*World.W)}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Gains en carrière')}</span></span>
        <span class="r-v">${M$(c.earned)}</span></div></div>`;

  h += Saga.sponsorHtml(c);
  if (c.sponsors.length){
    h += `<div class="sec">${TR('SPONSORS')}</div><div class="panel">` +
      c.sponsors.map(s => `<div class="row"><span class="r-main"><span class="r-t">${s.icon} ${s.name}</span>
        <span class="r-s">${TR('encore')} ${s.years} ${s.years>1?TR('ans'):TR('an')}</span></span>
        <span class="r-v">${M$(s.annual)}${TR('/an')}</span></div>`).join('') + `</div>`;
  }

  h += `<div class="sec">${TR('VOTRE ÉQUIPE')}</div>
    <div class="panel"><div class="r-s">${TR('Talent brut')} <b>${c.me.pot}</b> ·
      ${TR('plafond atteignable avec cette équipe')} <b style="color:var(--gold)">${Career.effPot(c)}</b>
      <span style="color:var(--txt3)">${TR('— il faut 80 pour le top 100, 91 pour le top 10.')}</span></div></div>
    ${staffPackHtml(c)}
    ${G.ui.staffDetail ? `<div class="sec">${TR('POSTE PAR POSTE')}</div>${staffPickHtml(c)}` : ''}
    <button class="btn btn-ghost" id="team-det">${G.ui.staffDetail
      ? TR('▲ Masquer le détail') : TR('⚙️ Ajuster poste par poste')}</button>`;
  body(h);
  wireStaffPicks(c, () => setTab('team'), 'tab-body');
  $('team-det').onclick = () => { G.ui.staffDetail = !G.ui.staffDetail; setTab('team'); };
  Saga.sponsorBrancher(c, () => setTab('team'));
}

/* La liste des postes à pourvoir, partagée par l'onglet Équipe du mode complet et
   par l'écran d'équipe du mode Express. */
function staffPickHtml(c){
  let h = '';
  STAFF_ROLES.forEach(r => {
    const cur = Career.staffOf(c, r.k);
    h += `<div class="sec" style="margin:12px 0 6px">${r.icon} ${r.name.toUpperCase()}</div>`;
    STAFF[r.k].forEach(s => {
      const isCur = s.id === cur.id;
      const block = isCur ? null : Career.canHire(c, r.k, s);
      h += `<button class="pick-row${isCur?' sel':''}" data-role="${r.k}" data-id="${s.id}"
        ${block?'disabled style="opacity:.45"':''}>
        <span class="r-main"><span class="pr-t">${s.name}</span>
        <span class="pr-d">${esc(s.desc)}</span></span>
        <span class="pr-r">${s.cost?M$(s.cost)+TR('/sem.'):TR('gratuit')}<br>${isCur?'<b style="color:var(--gold)">' + TR('En poste') + '</b>':(block||TR('Recruter'))}</span>
      </button>`;
    });
  });
  return h;
}

/* ══════════════════ ONGLET CLASSEMENT ══════════════════ */
function tabRank(){
  const c = G.c, w = c.world;
  const me = c.me.rank;
  const line = p => {
    const isMe = p.isHuman, isRival = p.id === c.rival.id;
    return `<div class="draw-line${isMe?' me':' pj'}"${isMe?'':` data-pj="${p.id}"`}>
      <span class="dl-r">#${p.rank}</span>
      <span style="min-width:0"><span class="rg-nom">${p.nation.flag} ${esc(p.name)}${isRival?` <span class="seed">${TR('rival')}</span>`:c.releve && p.id === c.releve.id?' <span class="seed">🌱</span>':''}</span>
        <span class="rg-meta">${p.age} ${TR('ans')} · ${p.style.short}</span></span>
      <span class="r-v">${p.points}</span></div>`;
  };
  const around = w.ranking.slice(Math.max(0, me-4), me+4);
  body(`<button class="btn btn-ghost" id="rk-livre">📖 ${TR('LE LIVRE DU CIRCUIT')}</button>
    <div class="sec">${TR('TOP 30 MONDIAL')}</div><p class="p-meta">${TR('Touchez un nom pour ouvrir sa fiche.')}</p><div class="panel">${w.ranking.slice(0,30).map(line).join('')}</div>
    ${me > 34 ? `<div class="sec">${TR('AUTOUR DE VOUS')}</div><div class="panel">${around.map(line).join('')}</div>` : ''}
    <div class="sec">${TR('VOTRE RIVAL')}</div>${rivalHtml(c)}
    ${c.releve ? `<div class="sec">${TR('LA RELÈVE')}</div>${Saga.releveHtml(c)}` : ''}`);
  $('rk-livre').onclick = () => Saga.livre(() => setTab('rank'));
  document.querySelectorAll('#tab-body [data-pj]').forEach(b => b.onclick = () => Saga.fiche(b.dataset.pj, () => setTab('rank')));
}

/* ══════════════════ ONGLET PROGRÈS ══════════════════
   Le jeu connaissait tout ça depuis le début et n'en montrait rien. */

/* Une courbe simple, en SVG, sans aucune dépendance. */
function curve(vals, opt){
  opt = opt || {};
  const n = vals.length;
  if (n < 2) return `<div class="empty">${TR('Il faut au moins deux saisons pour tracer une courbe.')}</div>`;
  const W = 320, H = opt.h || 90, P = 6;
  const raw = vals.map(v => opt.log ? Math.log(Math.max(1, v)) : v);
  let lo = Math.min(...raw), hi = Math.max(...raw);
  if (opt.min !== undefined) lo = Math.min(lo, opt.log ? Math.log(opt.min) : opt.min);
  if (opt.max !== undefined) hi = Math.max(hi, opt.log ? Math.log(opt.max) : opt.max);
  if (hi - lo < 0.001) hi = lo + 1;
  const x = i => P + i * (W - 2*P) / (n - 1);
  const y = v => { const t = (v - lo) / (hi - lo); return P + (opt.invert ? t : 1 - t) * (H - 2*P); };
  const pts = raw.map((v,i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${P},${H-P} ${pts} ${(W-P)},${H-P}`;
  const col = opt.color || 'var(--hard)';
  const ref = opt.ref !== undefined
    ? `<line x1="${P}" y1="${y(opt.log?Math.log(opt.ref):opt.ref)}" x2="${W-P}" y2="${y(opt.log?Math.log(opt.ref):opt.ref)}"
        stroke="var(--gold)" stroke-width="1" stroke-dasharray="3 3" opacity=".6"/>` : '';
  const last = raw[n-1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <polygon points="${area}" fill="${col}" opacity=".10"/>
    ${ref}
    <polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2"
      stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(n-1)}" cy="${y(last)}" r="3.2" fill="${col}"/>
  </svg>`;
}

function recRow(label, r, col){
  const tot = r.w + r.l;
  const pct = tot ? Math.round(r.w / tot * 100) : 0;
  return `<div class="recrow">
    <span class="rec-n">${label}</span>
    <span class="rec-bar"><i style="width:${pct}%;background:${col}"></i></span>
    <span class="rec-v">${r.w}–${r.l}</span>
    <span class="rec-p">${tot?pct+' %':'—'}</span></div>`;
}

function tabProg(){
  const c = G.c, S = c.seasons;
  if (!S.length){
    body(`<div class="empty">${TR('Vos courbes apparaîtront à la fin de votre première saison.')}</div>`);
    return;
  }
  const first = S[0], last = S[S.length-1];
  const ranks  = S.map(s => s.rank);
  const levels = S.map(s => s.level || 0).filter(v => v > 0);
  const bodies = S.map(s => s.body || 0).filter(v => v > 0);
  const reps   = S.map(s => s.rep  || 0);
  const cash   = S.map(s => s.prize || 0);

  const withAttrs = S.filter(s => s.attrs);
  const a0 = withAttrs.length ? withAttrs[0].attrs : null;
  const aN = c.me.attrs;

  const surf = c.recSurf || { clay:{w:0,l:0}, hard:{w:0,l:0}, grass:{w:0,l:0} };
  const tiers = c.recTier || {};
  const ORDER = ['slam','finals','m1000','atp500','atp250','ch125','ch75','itf25','itf15','davis','olympics'];

  let h = `<div class="sec">${TR('CLASSEMENT MONDIAL')}</div>
    <div class="panel">
      ${curve(ranks, { log:true, invert:true, color:'var(--gold)', h:100 })}
      <div class="chart-x"><span>${first.year}</span>
        <span>${TR('meilleur')} #${c.me.bestRank}</span><span>${last.year}</span></div>
    </div>

    <div class="sec">${TR('NIVEAU DE JEU')}</div>
    <div class="panel">
      ${curve(levels, { color:'var(--hard)', ref:Career.effPot(c), min:40,
                        max:Math.max(Career.effPot(c)+2, ...levels) })}
      <div class="chart-x"><span>${Math.round(levels[0])}</span>
        <span style="color:var(--gold)">${TR('plafond')} ${Career.effPot(c)}</span>
        <span>${Math.round(levels[levels.length-1])}</span></div>
      <div class="p-meta">${TR('Talent brut')} ${c.me.pot}${(() => {
        const d = Career.effPot(c) - c.me.pot;
        return d === 0 ? TR(', que votre équipe ne modifie pas.')
          : d > 0 ? TX(', porté à <b>{x}</b> par votre encadrement (+{d}).', { x:Career.effPot(c), d })
                  : TX(', ramené à <b>{x}</b> faute d\'encadrement ({d}).', { x:Career.effPot(c), d });
      })()}</div>
    </div>`;

  if (a0){
    h += `<div class="sec">${TR('ATTRIBUTS — DEPUIS')} ${withAttrs[0].year}</div><div class="panel">`;
    h += ATTRS.map(a => {
      const v0 = Math.round(a0[a.k]), v1 = Math.round(aN[a.k]), d = v1 - v0;
      const col = d > 0 ? 'var(--good)' : d < 0 ? 'var(--bad)' : 'var(--txt3)';
      return `<div class="attrow">
        <span class="at-n">${a.icon} ${a.name}</span>
        <span class="at-bar">
          <i class="at-old" style="width:${v0}%"></i>
          <i class="at-new" style="width:${v1}%"></i></span>
        <span class="at-v">${v1}</span>
        <span class="at-d" style="color:${col}">${d>0?'+':''}${d}</span></div>`;
    }).join('') + `<div class="p-meta">${TX('Barre claire : votre niveau en {a}. Barre pleine : aujourd\'hui.', { a:withAttrs[0].year })}</div></div>`;
  }

  h += `<div class="sec">${TR('BILAN PAR SURFACE')}</div><div class="panel">
    ${recRow(SURFACES.clay.name,  surf.clay,  'var(--clay)')}
    ${recRow(SURFACES.hard.name,  surf.hard,  'var(--hard)')}
    ${recRow(SURFACES.grass.name, surf.grass, 'var(--grass)')}
    <div class="p-meta">${(() => {
      const best = ['clay','hard','grass']
        .map(k => ({ k, t:surf[k].w+surf[k].l, p:(surf[k].w+surf[k].l)?surf[k].w/(surf[k].w+surf[k].l):0 }))
        .filter(x => x.t >= 10).sort((a,b) => b.p - a.p)[0];
      return best ? `${TR('Votre meilleure surface en résultats :')} <b>${SURFACES[best.k].name.toLowerCase()}</b>.`
                  : TR('Pas encore assez de matchs pour conclure.'); })()}</div></div>`;

  const tRows = ORDER.filter(k => tiers[k]).map(k =>
    recRow(TIERS[k] ? TIERS[k].name : k, tiers[k], 'var(--txt2)')).join('');
  if (tRows) h += `<div class="sec">${TR('BILAN PAR CATÉGORIE')}</div><div class="panel">${tRows}</div>`;

  if (bodies.length > 1)
    h += `<div class="sec">${TR('ÉTAT DU CORPS')}</div><div class="panel">
      ${curve(bodies, { color:'var(--bad)', min:0, max:100, h:70 })}
      <div class="chart-x"><span>${bodies[0]}</span><span>${TR('usure cumulée')}</span><span>${bodies[bodies.length-1]}</span></div></div>`;

  if (reps.length > 1)
    h += `<div class="sec">${TR('NOTORIÉTÉ')}</div><div class="panel">
      ${curve(reps, { color:'var(--grass)', min:0, max:100, h:70 })}
      <div class="chart-x"><span>${reps[0]}</span><span>${TR('ce que le circuit sait de vous')}</span><span>${reps[reps.length-1]}</span></div></div>`;

  if (cash.some(v => v > 0))
    h += `<div class="sec">${TR('GAINS EN TOURNOI PAR SAISON')}</div><div class="panel">
      ${curve(cash, { color:'var(--gold)', min:0, h:70 })}
      <div class="chart-x"><span>${first.year}</span><span>total ${M$(c.careerPrize)}</span><span>${last.year}</span></div></div>`;

  h += `<div class="sec">${TR('SAISON PAR SAISON')}</div><div class="panel">` +
    S.slice().reverse().map(s => `<div class="draw-line">
      <span class="dl-r">${s.year}</span>
      <span>${TX('{w}V–{l}D', { w:s.w, l:s.l })}${s.titles.length?' · '+esc(s.titles.slice(0,2).map(x => nomTournoi(x)).join(', ')):''}
        ${s.injWeeks?`<span class="seed">🩹 ${s.injWeeks} ${TR('sem.')}</span>`:''}</span>
      <span class="r-v">#${s.rank}</span></div>`).join('') + `</div>`;

  body(h);
}

/* ══════════════════ ONGLET PROFIL ══════════════════ */
function tabMe(){
  const c = G.c, me = c.me;
  const bar = a => {
    const v = me.attrs[a.k];
    return `<div class="pbar"><b>${a.name}</b><div class="track">
      <div class="fill" style="width:${v}%;background:${v>=80?'var(--gold)':v>=65?'var(--hard)':'var(--txt3)'}"></div></div>
      <i>${Math.round(v)}</i></div>`;
  };
  const h2h = Object.values(c.h2h).sort((a,b)=>(b.w+b.l)-(a.w+a.l)).slice(0,6);

  body(`<div class="panel fiche-mini"><div class="fiche-visage">${visageSvg(lookDe(c), 64)}</div>
      <div><div class="r-t">${esc(me.name)} ${me.nation.flag}</div>
      <div class="r-s">${me.age} ${TR('ans')} · ${esc(me.style.name)}<br>${mainTexte(lookDe(c))}</div>
      <button class="btn-mini" id="apparence" type="button">🎨 ${TR('Modifier mon apparence')}</button></div></div>
    <div class="sec">${TR('VOTRE VITRINE')}</div>${Graph.vitrine(me.titles)}
    <div class="sec">${TR('VOTRE RIVAL')}</div>${rivalHtml(c)}
    <div class="sec">${TR('ATTRIBUTS')}</div><div class="panel">${ATTRS.map(bar).join('')}
    <div class="p-meta">${TR('Niveau général')} <b>${Math.round(me._lvl)}</b> ·
      ${TR('talent')} <b>${potStars(me.pot)}</b> (${me.pot}) ·
      ${TR('plafond avec votre équipe')} <b>${Career.effPot(c)}</b></div></div>

    <div class="sec">${TR('SURFACES')}</div><div class="panel"><div class="surf-row">
      ${['clay','hard','grass'].map(k=>`<div class="surf ${k}"><b>${me.surf[k]>0?'+':''}${me.surf[k]}</b>${SURFACES[k].short}</div>`).join('')}
    </div><div class="p-meta">${TR('Une affinité positive vaut environ un point de niveau par unité sur cette surface.')}</div></div>

    <div class="sec">${TR('ÉTAT DU CORPS')}</div>${bodyHtml()}

    <div class="sec">${TR('CARRIÈRE')}</div><div class="panel">
      <div class="row"><span class="r-main"><span class="r-t">${TR('Bilan')}</span></span><span class="r-v">${TX('{w}V – {l}D', { w:me.wins, l:me.losses })}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Meilleur classement')}</span></span><span class="r-v">#${me.bestRank||'—'}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Points actuels')}</span></span><span class="r-v">${me.points}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Gains en carrière')}</span>
        <span class="r-s">${M$(c.careerPrize)} ${TR('en tournoi')} · ${M$(c.careerSponsor)} ${TR('de sponsors')}</span></span>
        <span class="r-v">${M$(c.earned)}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Dépenses cumulées')}</span></span><span class="r-v">${M$(c.spent)}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Discipline')}</span></span><span class="r-v">${Math.round(c.disc)}</span></div>
      ${c.slamFinals?`<div class="row"><span class="r-main"><span class="r-t">${TR('Finales de Grand Chelem')}</span></span><span class="r-v">${c.slamFinals}</span></div>`:''}
      ${Object.keys(c.awards||{}).length?`<div class="row"><span class="r-main"><span class="r-t">${TR('Distinctions')}</span>
        <span class="r-s">${Object.keys(c.awards).map(k=>AWARDS[k].icon+' '+AWARDS[k].name+(c.awards[k]>1?' ×'+c.awards[k]:'')).join(' · ')}</span></span>
        <span class="r-v">${Object.values(c.awards).reduce((a,b)=>a+b,0)}</span></div>`:''}
    </div>

    ${me.slams.length?`<div class="sec">${TR('VOS GRANDS CHELEMS')}</div><div class="panel">
      <div class="p-meta">${me.slams.map(s=>nomTournoi(s.name)+' '+s.year).join(' · ')}</div></div>`:''}

    ${c.traits.length?`<div class="sec">${TR('TRAITS')}</div><div class="panel"><div class="traits">
      ${c.traits.map(x=>`<span class="trait">${TRAITS[x].icon} ${TRAITS[x].name}</span>`).join('')}</div></div>`:''}

    ${h2h.length?`<div class="sec">${TR('CONFRONTATIONS')}</div><div class="panel">${h2h.map(x=>
      `<div class="row"><span class="r-main"><span class="r-t">${esc(x.name)}</span></span>
       <span class="r-v" style="color:${x.w>x.l?'var(--good)':x.w<x.l?'var(--bad)':'var(--txt2)'}">${x.w}–${x.l}</span></div>`).join('')}</div>`:''}

    <div class="sec">${TR('BOÎTE DE RÉCEPTION')}</div>${inboxHtml(14)}

    <div class="sec">${TR('RYTHME DE JEU')}</div>
    <div class="panel"><div class="r-s">${TR('Vous jouez actuellement en <b>carrière complète</b> : chaque semaine, chaque match. Le mode express déroule la saison à votre place et ne vous rend la main que sur les rencontres décisives. Rien n\'est perdu en changeant.')}</div></div>
    ${modeSwitchBtn()}

    <div class="sec">${TR('PARTIE')}</div>
    <button class="btn btn-ghost" id="share">📣 ${TR('PARTAGER MA CARRIÈRE')}</button>
    <button class="btn btn-ghost" id="savenow">💾 ${TR('SAUVEGARDER MAINTENANT')}</button>
    <button class="btn btn-ghost" id="export">⬇️ ${TR('EXPORTER MA CARRIÈRE (FICHIER)')}</button>
    <div class="panel"><div class="r-s">${TR('La sauvegarde vit dans ce navigateur, sur cet appareil. Elle disparaît si vous videz l\'historique, changez de téléphone, ou naviguez en privé. Le fichier exporté est le seul moyen de l\'emporter ailleurs.')}</div></div>
    <button class="btn btn-ghost" id="quit">↩ ${TR('SAUVEGARDER ET REVENIR AU MENU')}</button>
    <div class="sec">${TR('FIN DE CARRIÈRE')}</div>
    ${Saga.derniereHtml(c)}
    <button class="btn btn-ghost" id="retire">${TR('RACCROCHER LA RAQUETTE')}</button>`);
  Saga.derniereBrancher(c, () => setTab('me'));

  wireModeSwitch();

  $('apparence').onclick = () => apparenceScreen(() => setTab('me'));
  $('share').onclick = () => shareScreen(c, () => setTab('me'));
  $('savenow').onclick = e => {
    const ok = Save.write(c);
    e.target.textContent = ok ? '✅ ' + TR('SAUVEGARDÉ') : '⚠️ ' + TR('ESPACE DISQUE INSUFFISANT');
    setTimeout(() => { e.target.textContent = '💾 ' + TR('SAUVEGARDER MAINTENANT'); }, 1800);
  };
  $('export').onclick = e => {
    const nom = Save.exportFile(c);
    e.target.textContent = '✅ ' + nom;
    setTimeout(() => { e.target.textContent = '⬇️ ' + TR('EXPORTER MA CARRIÈRE (FICHIER)'); }, 2600);
  };
  $('quit').onclick = () => { Save.write(c); home(); };

  $('retire').onclick = () => { if (confirm(TR('Mettre un terme à votre carrière maintenant ?'))) Saga.raccrocher(); };
}

/* L'atelier d'apparence, en cours de carrière. Purement esthétique : la main et le
   revers, qui changent le jeu, ne se règlent qu'à la création. */
function apparenceScreen(retour){
  const c = G.c, lk = lookDe(c);
  fullScreen(`<div class="fiche">
      <div class="week-when">${TR('VOTRE APPARENCE')}</div>
      <div class="fiche-visage" id="av">${visageSvg(lk, 116)}</div>
      <div class="week-why">${esc(c.me.name)} ${c.me.nation.flag}</div>
      <div id="aatelier">${Graph.atelierHtml(lk)}</div></div>
    <button class="btn btn-primary" id="aok">${TR('TERMINÉ')}</button>`, retour);
  Graph.brancherAtelier($('aatelier'), lk, () => { $('av').innerHTML = visageSvg(lk, 116); });
  $('aok').onclick = () => { autosave(true); retour(); };
}

function potStars(p){
  if (p>=92) return '★★★★★'; if (p>=84) return '★★★★☆';
  if (p>=75) return '★★★☆☆'; if (p>=66) return '★★☆☆☆'; return '★☆☆☆☆';
}
function bodyHtml(){
  const c = G.c;
  return `<div class="body-grid">${BODY_PARTS.map(b=>{
    const v = c.body[b.k];
    const col = v>75?'var(--good)':v>45?'var(--warn)':'var(--bad)';
    return `<div class="bp"><div class="bp-t"><span>${b.icon} ${b.name}</span>
      <b style="color:${col}">${Math.round(v)}</b></div>
      <div class="bp-bar"><div style="width:${v}%;background:${col}"></div></div></div>`;
  }).join('')}</div>`;
}
function inboxHtml(n){
  const c = G.c;
  if (!c.inbox.length) return `<div class="empty">${TR('Rien de neuf.')}</div>`;
  return c.inbox.slice(0,n).map(m => `<div class="inbox-item ${m.kind}">
    <div class="it">${esc(m.title)}</div><div class="ib">${esc(m.body)}</div>
    <div class="iw">${TR('semaine')} ${m.week} · ${m.year}</div></div>`).join('');
}

/* ══════════════════ TOURNOI ══════════════════ */
function openTournament(t, status){
  const c = G.c;
  /* Un tournoi déjà terminé de la semaine en cours ne doit PAS être relancé : depuis
     que les tournois terminés sont sauvegardés, un rechargement juste après la finale
     repasserait ici et rejouerait tout, en recréditant points et dotation. On retombe
     sur l'écran de bilan, qui sait fermer la semaine proprement. */
  const dejaJoue = c.tour && c.tour.t.id === t.id && c.tour.done;
  if (!dejaJoue && (!c.tour || c.tour.t.id !== t.id)){
    if (t.tier === 'davis') Career.startDavis(c, t);
    else Career.startTournament(c, t, status);
  }
  if (c.tour && c.tour.davis) return davisScreen();
  drawScreen();
}

/* ══════════════════ COUPE DAVIS ══════════════════ */
function davisScreen(){
  const c = G.c, st = c.tour;
  const opp = Career.davisOpponent(c);

  setSurface(st.t.surf);
  let h = `<div class="mh surf-${st.t.surf}">
    <div class="mh-court">${courtSvg(st.t.surf, { h:58 })}</div>
    <div class="mh-top">${TR('COUPE DAVIS')} · ${st.stage === 'final' ? TR('PHASE FINALE') : TR('PHASE DE GROUPES')}</div>
    <div class="week-what" style="margin-top:4px">${c.me.nation.flag} ${esc(c.me.nation.name)}
      <span style="color:var(--txt3)">${TR('contre')}</span> ${st.tie ? st.tie.opp.nation.flag + ' ' + esc(st.tie.opp.nation.name) : ''}</div>
    <div class="week-why">${TR('Trois points à jouer : deux simples et un double. Le premier à deux l\'emporte.')}</div></div>`;

  if (st.done){
    h += `<div class="week-hero"><div class="week-what">${st.out ? TR('ÉLIMINÉS') :
      (st.stage === 'final' ? TR('COUPE DAVIS REMPORTÉE') : TR('QUALIFIÉS POUR LA PHASE FINALE'))}</div>
      <div class="chips">${st.prize?`<span class="chip good">${M$(st.prize)}</span>`:''}</div></div>
      <button class="btn btn-primary" id="close">${TR('TERMINER LA SEMAINE')}</button>`;
  } else if (opp){
    const my = MatchEngine.effLevel(c.me, st.t.surf), his = MatchEngine.effLevel(opp, st.t.surf);
    const p = Math.max(1, Math.min(99, Math.round(100 / (1 + Math.pow(10, (his-my)/9)))));
    h += `<div class="week-hero">
      <div class="week-when">${TR('VOTRE SIMPLE')}</div>
      <div class="week-what">${esc(opp.name)} ${opp.nation.flag}</div>
      <div class="week-why">#${opp.rank} ${TR('mondial')} · ${opp.age} ${TR('ans')} · ${opp.style.name}</div>
      <div class="chips"><span class="chip ${p>=55?'good':p>=40?'warn':'bad'}">${p} ${TR('% estimés')}</span>
        <span class="chip">${TR('Trois sets gagnants')}</span>
        <span class="chip">${TR('Aucun point ATP en jeu')}</span></div></div>
      <div class="sec">${TR('VOTRE ÉQUIPE')}</div><div class="panel">${
        st.mine.squad.map((pl,i) => `<div class="draw-line${pl.isHuman?' me':''}">
          <span class="dl-r">${i===0?'N°1':'N°'+(i+1)}</span>
          <span>${pl.nation.flag} ${esc(pl.name)}</span><span class="r-v">#${pl.rank}</span></div>`).join('')}</div>
      <div class="cr-bas"><button class="btn btn-primary" id="play">${TR('ENTRER SUR LE COURT')}</button></div>`;
  }

  if (st.ties.length){
    h += `<div class="sec">${TR('RENCONTRES DISPUTÉES')}</div><div class="panel">` +
      st.ties.map(t => `<div class="row"><span class="r-main">
        <span class="r-t">${t.opp.flag} ${esc(t.opp.name)}</span>
        <span class="r-s">${t.lines.map(l => l.label + TR(' : ') + (l.won?TR('gagné'):TR('perdu'))).join(' · ')}</span></span>
        <span class="r-v" style="color:${t.won?'var(--good)':'var(--bad)'}">${t.score[0]}–${t.score[1]}</span></div>`).join('') +
      `</div>`;
  }
  fullScreen(h);

  if (st.done) $('close').onclick = () => { const tid = st.t.id; c.tour = null;
    Career.clearEntry(c, c.world.week); advanceWeek(tid, []); };
  else if (opp) $('play').onclick = () => startMatch(opp, true);
}

function drawScreen(){
  const c = G.c, st = c.tour, t = st.t, tier = TIERS[t.tier];
  if (window.Stats) Stats.voir('tableau');
  const opp = Career.myOpponent(c);

  setSurface(t.surf);
  let h = `<div class="mh surf-${t.surf}">
    <div class="mh-court">${courtSvg(t.surf, { h:58 })}</div>
    <div class="mh-top">${tier.name.toUpperCase()} · ${SURFACES[t.surf].name.toUpperCase()}</div>
    <div class="week-what" style="margin-top:4px">${esc(nomTournoi(t.name))}</div>
    <div class="week-why">${st.phase==='quali'
      ? TX('Qualifications — tour {a} sur {b}. Le tableau final se ferme au #{c}.', { a:st.quali.round+1, b:st.quali.total, c:st.quali.cut })
      : TX('Tableau principal de {n} joueurs.', { n:t.draw })}</div></div>`;

  if (st.done){
    const res = st.out
      ? (st.phase==='quali' ? TR('Éliminé en qualifications') : `${TR('Éliminé')} — ${Career.roundName(st, st.round-1)}`)
      : TR('VAINQUEUR DU TOURNOI');
    /* Un titre se fête : la coupe, les confettis, et de quoi le montrer. */
    const fete = !st.out && t.tier !== 'olympics' ? {
      look: lookDe(c), nom: c.me.name, tournoi: nomTournoi(t.name), niveau: tier.name,
      surf: t.surf, annee: c.world.year, cat: Graph.catDe(t.tier) } : null;
    h += fete ? Graph.feteTitre(fete) + `<div class="chips fete-chips"><span class="chip good">${st.pts} ${TR('points')}</span>
        <span class="chip good">${M$(st.prize)}</span></div>
        <button class="btn btn-primary" id="close">${TR('TERMINER LA SEMAINE')}</button>
        <button class="btn btn-ghost" id="fete-partage">📣 ${TR('PARTAGER CE TITRE')}</button>`
      : `<div class="week-hero"><div class="week-what">${res}</div>
      <div class="chips"><span class="chip good">${st.pts} ${TR('points')}</span>
      <span class="chip good">${M$(st.prize)}</span>
      ${st.winner && st.winner.id!==c.me.id ? `<span class="chip">${TR('Titre :')} ${esc(st.winner.name)}</span>`:''}</div></div>
      <button class="btn btn-primary" id="close">${TR('TERMINER LA SEMAINE')}</button>`;
    if (st.slots.length) h += pathHtml(st) + drawHtml(st);
    fullScreen(h);
    bindDraw();
    if (fete){
      if (!st._fete){ st._fete = true; Son.jouer('victoire'); vibre([40, 60, 40, 60, 120]); }
      $('fete-partage').onclick = async () => {
        if (window.Stats) Stats.evt('partage', 'titre');
        const etat = await Graph.partagerTitre(fete);
        const b = $('fete-partage'); if (!b) return;
        if (etat === 'copié') b.textContent = '✅ ' + TR('COPIÉ — collez où vous voulez');
        else if (etat === 'partagé') b.textContent = '✅ ' + TR('PARTAGÉ');
      };
    }
    $('close').onclick = () => { const tid = st.t.id, span = (st.t.span || 1) - 1;
      c.tour = null; Career.clearEntry(c, c.world.week); advanceWeek(tid, [], span); };
    return;
  }

  if (opp){
    const my = MatchEngine.effLevel(c.me, t.surf), his = MatchEngine.effLevel(opp, t.surf);
    const p = Math.max(1, Math.min(99, Math.round(100 / (1 + Math.pow(10, (his-my)/9)))));
    const rec = c.h2h[opp.id];
    const oppSeed = Career.seedOf(st, opp), mySeed = Career.seedOf(st, c.me);
    h += `<div class="week-hero">
      <div class="week-when">${st.phase==='quali' ? TR('QUALIFICATIONS') : Career.roundName(st, st.round).toUpperCase()}${
        mySeed ? ` · ${TX('VOUS ÊTES TÊTE DE SÉRIE N°{n}', { n:mySeed })}` : ''}</div>
      <div class="week-what">${esc(opp.name)} ${opp.nation.flag}${
        oppSeed ? ` <span style="color:var(--gold);font-size:15px">${TX('TS {n}', { n:oppSeed })}</span>` : ''}</div>
      <div class="week-why">#${opp.rank} ${TR('mondial')} · ${opp.age} ${TR('ans')} · ${opp.style.name} · ${opp.hand==='G'?TR('gaucher'):TR('droitier')}</div>
      <div class="chips">
        <span class="chip ${p>=55?'good':p>=40?'warn':'bad'}">${p} ${TR('% de chances estimées')}</span>
        <span class="chip">${TR('Sa forme')} ${Math.round(opp.form)}</span>
        ${rec?`<span class="chip">${TR('Face à face')} ${rec.w}–${rec.l}</span>`:''}
        ${c.fitness<50?`<span class="chip bad">${TR('Votre fraîcheur')} ${Math.round(c.fitness)} %</span>`:''}
      </div></div>
      ${scoutHtml(Career.scout(c, opp, t.surf))}
      <div class="sec">${TR('VOTRE PLAN DE JEU')}</div><div id="tacbox"></div>
      <div class="cr-bas"><button class="btn btn-primary" id="play">${TR('ENTRER SUR LE COURT')}</button></div>`;
  } else if (!st.done){
    /* Tête de série exemptée : sans ce bouton, l'écran était un cul-de-sac —
       le tableau s'affichait et plus rien ne bougeait. Le moteur sait déjà
       traiter l'exemption : le mode Express passe par le même resolveRound. */
    h += `<div class="week-hero">
      <div class="week-when">${st.phase==='quali' ? TR('QUALIFICATIONS') : Career.roundName(st, st.round).toUpperCase()}</div>
      <div class="week-what">${TR('Exempté de ce tour')}</div>
      <div class="week-why">${TR('Votre classement vous dispense de ce tour : vous entrerez directement au tour suivant, pendant que les autres se fatiguent.')}</div></div>
      <button class="btn btn-primary" id="bye">${TR('PASSER AU TOUR SUIVANT')}</button>`;
  }
  if (st.slots.length) h += pathHtml(st) + drawHtml(st);
  fullScreen(h);
  bindDraw();

  if (!opp && !st.done && $('bye')){
    $('bye').onclick = () => { Career.resolveRound(c, true); autosave(); drawScreen(); };
  }

  if (opp){
    const box = $('tacbox');
    const reco = Career.scout(c, opp, t.surf).tactic;
    if (!G.ui.tacticTouched) G.ui.tactic = reco;
    TACTICS.forEach(tc => {
      const b = el('button','pick-row'+((G.ui.tactic||'balanced')===tc.id?' sel':'')+(tc.id===reco?' reco':''),
        `<span class="r-main"><span class="pr-t">${tc.icon} ${tc.name}</span>
         <span class="pr-d">${tc.desc}</span></span>`);
      b.onclick = () => { G.ui.tactic = tc.id; G.ui.tacticTouched = true; drawScreen(); };
      box.appendChild(b);
    });
    $('play').onclick = () => startMatch(opp);
  }
}

/* Le parcours du joueur, resume. */
function pathHtml(st){
  const c = G.c;
  let h = `<div class="sec">${TR('VOTRE PARCOURS')}</div><div class="panel">`;
  let any = false;
  for (let r = 0; r < st.slots.length; r++){
    const cur = st.slots[r], nxt = st.slots[r+1];
    const i = cur.findIndex(p => p && p.id === c.me.id);
    if (i < 0) break;
    any = true;
    const opp = cur[i % 2 === 0 ? i + 1 : i - 1];
    const won = nxt ? nxt.some(p => p && p.id === c.me.id) : null;
    const sd = Career.seedOf(st, opp);
    h += `<div class="draw-line me"><span class="dl-r">${Career.roundName(st, r)}</span>
      <span>${opp ? opp.nation.flag + ' ' + esc(opp.name)
        + (sd ? ' <span class="seed" style="color:var(--gold)">' + TX('TS {n}', { n:sd }) + '</span>' : '')
        + ' <span class="seed">#' + opp.rank + '</span>' : TR('exempt')}</span>
      <span class="r-v ${won===true?'dl-w':won===false?'dl-l':''}">${
        won===true?TR('gagné'):won===false?TR('perdu'):TR('à jouer')}</span></div>`;
  }
  if (!any) h += `<div class="empty">${TR('Vous n\'êtes pas encore dans le tableau.')}</div>`;
  return h + `</div>`;
}

/* Le tableau complet, tour par tour.
   « Ma partie » : le quart de tableau dans lequel le joueur est place —
   ceux qu'il peut croiser avant les demi-finales. */
function drawHtml(st){
  const c = G.c;
  if (!st.slots.length) return '';
  const draw = st.t.draw;
  const mine = st.slots[0].findIndex(p => p && p.id === c.me.id);
  const qSize = Math.max(2, draw / 4);
  const myQ = mine >= 0 ? Math.floor(mine / qSize) : -1;
  const full = G.ui.fullDraw === true;

  const rivalIn = st.slots[0].some(p => p && p.id === c.rival.id);
  const rivalNear = rivalIn && mine >= 0 &&
    Math.floor(st.slots[0].findIndex(p => p && p.id === c.rival.id) / qSize) === myQ;

  let h = (rivalIn ? `<div class="panel" style="border-left:3px solid var(--clay)">
      <div class="r-t">⚔️ ${esc(c.rival.name)} ${TR('est dans le tableau')}${
        rivalNear ? TR(' — et dans votre partie de tableau') : ''}.</div></div>` : '') +
    `<div class="sec" style="display:flex;justify-content:space-between;align-items:center">
      <span>${TR('TABLEAU')}</span>
      <button id="drawtog" class="chip" style="cursor:pointer">${
        full ? TR('Voir ma partie de tableau') : TR('Voir tout le tableau')}</button>
    </div>`;

  for (let r = 0; r < st.slots.length; r++){
    const cur = st.slots[r];
    if (cur.filter(Boolean).length < 2 && r > 0) break;
    const blockPerQ = cur.length / 4;
    const lines = [];
    for (let i = 0; i < cur.length; i += 2){
      const a = cur[i], b = cur[i+1];
      if (!a && !b) continue;
      if (!full && myQ >= 0 && cur.length >= 8 && Math.floor(i / blockPerQ) !== myQ) continue;
      const nxt = st.slots[r+1];
      const winner = nxt ? nxt[i/2] : null;
      const nm = pl => {
        if (!pl) return '<span style="color:var(--txt3)">' + TR('exempt') + '</span>';
        const sd = Career.seedOf(st, pl);
        const isMe = pl.id === c.me.id;
        const w = winner && winner.id === pl.id;
        return `<span style="${isMe?'color:var(--gold);font-weight:600':w?'':'color:var(--txt3)'}">${
          sd?`<span class="seed">${sd}</span> `:''}${pl.nation.flag} ${esc(pl.name)}</span>`;
      };
      lines.push(`<div class="draw-line${(a&&a.id===c.me.id)||(b&&b.id===c.me.id)?' me':''}">
        <span class="dl-r">${winner ? '✓' : ''}</span>
        <span>${nm(a)}<br>${nm(b)}</span>
        <span class="r-v" style="font-size:11px;color:var(--txt3)">${
          a&&b ? '#'+a.rank+'<br>#'+b.rank : ''}</span></div>`);
    }
    if (!lines.length) continue;
    h += `<div class="panel"><div class="panel-h">${Career.roundName(st, r).toUpperCase()}${
      !full && cur.length >= 8 ? ' · ' + TR('VOTRE QUART') : ''}</div>${lines.join('')}</div>`;
  }
  return h;
}

function bindDraw(){
  const b = $('drawtog');
  if (b) b.onclick = () => { G.ui.fullDraw = !G.ui.fullDraw; drawScreen(); };
}

/* La fiche d'avant-match : tout ce que le staff a pu réunir sur l'adversaire. */
function scoutHtml(sc){
  const tac = TACTICS.find(t => t.id === sc.tactic) || TACTICS[0];
  const bars = sc.cmp.map(x => {
    const col = x.d >= 4 ? 'var(--good)' : x.d <= -4 ? 'var(--bad)' : 'var(--txt3)';
    const w1 = Math.round(x.mine), w2 = Math.round(x.his);
    return `<div class="scrow">
      <span class="sc-n">${x.icon} ${x.name}</span>
      <span class="sc-b"><i style="width:${w1}%"></i></span>
      <span class="sc-v" style="color:${col}">${w1}</span>
      <span class="sc-vs">/</span>
      <span class="sc-v" style="color:var(--txt2)">${w2}</span>
      <span class="sc-b him"><i style="width:${w2}%"></i></span></div>`;
  }).join('');

  return `<div class="sec">${TR('FICHE ADVERSAIRE')}</div>
    <div class="panel">
      <div class="chips" style="margin-bottom:9px">
        <span class="chip ${sc.edge>3?'good':sc.edge<-3?'bad':''}">${TR('Écart de niveau')} ${sc.edge>0?'+':''}${sc.edge}</span>
        <span class="chip">${TR('Sa surface')} ${sc.surfHim>0?'+':''}${sc.surfHim} · ${TR('vous')} ${sc.surfMe>0?'+':''}${sc.surfMe}</span>
        ${sc.h2h?`<span class="chip">${TR('Face à face')} ${sc.h2h.w}–${sc.h2h.l}</span>`:''}
      </div>
      <div class="scgrid"><span class="sc-head">${TR('vous')}</span><span class="sc-head him">${TR('lui')}</span></div>
      ${bars}
      ${sc.notes.length?`<div class="scnotes">${sc.notes.map(n =>
        `<div class="scnote ${n.good===true?'good':n.good===false?'bad':''}">${esc(n.txt)}</div>`).join('')}</div>`:''}
      <div class="p-meta" style="margin-top:9px">${TR('Plan recommandé par le staff :')} <b style="color:var(--gold)">${tac.icon} ${tac.name}</b></div>
    </div>`;
}

/* ══════════════════ MATCH ══════════════════ */
function startMatch(opp, isDavis){
  if (window.Stats){ Stats.premierMatch(); Stats.voir('match'); }
  const c = G.c, st = c.tour, t = st.t;
  G.davisMatch = !!isDavis;
  const seed = Career.seedOf(st, opp);
  const m = creeMatch(c.me, opp, {
    surface: t.surf,
    bo5: c.me.gender === 'w' ? false : (isDavis ? true : (!!TIERS[t.tier].bo5 && st.phase === 'main')),
    tournament: nomTournoi(t.name),
    round: isDavis ? TR('Simple de Coupe Davis')
         : st.phase==='quali' ? TR('Qualifications')
         : Career.roundName(st, st.round) + (seed ? ' · ' + TX('tête de série n°{n}', { n:seed }) : ''),
    tacticA: G.ui.tactic || 'balanced',
    tacticB: MatchEngine.idx(opp).srv > MatchEngine.idx(opp).ret + 6 ? 'serve' : 'balanced',
    fatigueA: Math.max(0, 100 - c.fitness), fatigueB: opp.fatigue || 0,
    clutchBonus: Career.clutchAgainst(c, opp)
  });
  // Le tout premier match de la carrière : plus de décisions, et dès le premier set.
  if (!isDavis && !(c.seasons || []).length && !c.me.wins && !c.me.losses){ m.premier = true; m.maxMoments = 5; }
  G.match = m;
  renderMatch();
  show('sc-match');
}

/* Vibration courte sur les téléphones qui la proposent (Android). */
function vibre(p){ try { if (navigator.vibrate) navigator.vibrate(p); } catch (e){} }

/* Le point décisif rejoué sur le court, vu de dessus : une illustration de
   l'issue déjà tirée par le moteur, pas une seconde simulation. Vous êtes à
   gauche. Un appui passe l'animation. */
function pointAnime(m, srv, fini){
  const log = m.momentLog[m.momentLog.length - 1];
  const won = !!(log && log.won);
  let dernier = null;
  for (let i = m.feed.length - 1; i >= 0 && !dernier; i--) if (/^moment-/.test(m.feed[i].t)) dernier = m.feed[i];
  const ace = !!dernier && (dernier.kind === 'ace' || /ACE\./.test(dernier.txt)), df = !!dernier && (dernier.kind === 'df' || /Double faute/.test(dernier.txt));
  const calme = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctrl = $('match-ctrl');
  if (calme || !ctrl){ vibre(won ? [30, 40, 30] : 90); return fini(); }

  const rnd = (a, b) => a + Math.random() * (b - a);
  const X = [24, 216];                               // lignes de fond : vous, l'adversaire
  const pos = [{ x:X[0], y:60 }, { x:X[1], y:60 }];
  const coups = [];                                  // {de, x, y, renvoye}
  if (df) coups.push({ de:srv, x:120 + (srv === 0 ? -3 : 3), y:rnd(48, 72), filet:true });
  else if (ace) coups.push({ de:srv, x:srv === 0 ? 232 : 8, y:rnd(34, 86), passe:true, cx:srv === 0 ? rnd(150, 172) : rnd(68, 90) });
  else {
    const gagnant = won ? 0 : 1;
    let n = 3 + Math.floor(Math.random() * 3);
    if ((srv + n - 1) % 2 !== gagnant) n++;
    for (let k = 0; k < n; k++){
      const de = (srv + k) % 2, vers = 1 - de, fin = k === n - 1;
      const y = fin ? (pos[vers].y < 60 ? rnd(80, 96) : rnd(24, 40)) : rnd(32, 88);
      coups.push({ de, x: vers === 1 ? rnd(170, 206) : rnd(34, 70), y, fin });
      if (!fin) pos[vers] = { x:X[vers], y };
    }
  }
  const svg = courtSvg(m.surface).replace('</svg>',
    `<circle id="pa-0" class="pa-j" cx="0" cy="0" r="5" fill="#F5D76E"/>
     <circle id="pa-1" class="pa-j" cx="0" cy="0" r="5" fill="#EAF2F7"/>
     <circle id="pa-b" class="pa-b" cx="0" cy="0" r="2.6" fill="#D8F04A"/></svg>`);
  ctrl.innerHTML = `<div class="card pt-anim" id="pt-anim">${svg}<div class="pa-res" id="pa-res"></div></div>`;
  const place = (id, x, y) => { const e = $(id); if (e) e.style.transform = `translate(${x}px,${y}px)`; };
  place('pa-0', X[0], 60); place('pa-1', X[1], 60); place('pa-b', X[srv], 60);
  try { $('pt-anim').scrollIntoView({ block:'nearest' }); } catch (e){}

  let clos = false; const minuteries = [];
  const finir = () => {
    if (clos) return; clos = true; minuteries.forEach(clearTimeout);
    fini();
  };
  $('pt-anim').onclick = finir;
  const DUREE = 360;
  let t = 250;
  coups.forEach(cp => {
    minuteries.push(setTimeout(() => {
      place('pa-b', cp.x, cp.y); Son.jouer('frappe');
      // le relanceur court vers la balle, sauf s'il n'a aucune chance de la toucher
      if (!cp.filet && !cp.passe && !cp.fin) place('pa-' + (1 - cp.de), X[1 - cp.de], cp.y);
      if (cp.fin) place('pa-' + (1 - cp.de), X[1 - cp.de], cp.y + (cp.y > 60 ? -16 : 16));
    }, t));
    t += DUREE;
  });
  minuteries.push(setTimeout(() => {
    const r = $('pa-res'); if (!r) return;
    r.textContent = ace ? 'ACE' : df ? TR('DOUBLE FAUTE') : won ? TR('POINT GAGNÉ') : TR('POINT PERDU');
    r.className = 'pa-res ' + (won ? 'ok' : 'ko') + ' vu';
    vibre(won ? [30, 40, 30] : 90); Son.jouer(won ? 'gagne' : 'perdu');
  }, t));
  minuteries.push(setTimeout(finir, t + 750));
}

/* Simuler n'est plus un saut : le fil du match défile jeu après jeu, en
   accéléré, jusqu'à la fin du set, au prochain point décisif ou à la fin du
   match. Un appui termine d'un coup. */
function simuleVite(m, finDuSet){
  const calme = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sets0 = m.sets.length;
  const fini = () => m.over || m.moment || (finDuSet && m.sets.length > sets0);
  let tm = null;
  const clore = () => { clearTimeout(tm); G.simu = false; G.simuPasser = null; renderMatch(); };
  const dUnCoup = () => { clearTimeout(tm); if (finDuSet) MatchEngine.playSet(m); else MatchEngine.playAll(m); clore(); };
  if (calme) return dUnCoup();
  G.simu = true; G.simuPasser = dUnCoup;
  const pas = () => {
    if (G.match !== m) { clearTimeout(tm); G.simu = false; return; }
    MatchEngine.playGame(m);
    if (fini()) return clore();
    Son.jouer('frappe');
    renderMatch();
    tm = setTimeout(pas, 130);
  };
  pas();
}

function renderMatch(){
  const m = G.match, c = G.c;
  tutoMatch();
  const a = m.p[0], b = m.p[1];
  setSurface(m.surface);
  $('match-head').innerHTML = `<div class="mh surf-${m.surface}">
    <div class="mh-court">${courtSvg(m.surface, { h:64 })}</div>
    <div class="mh-top">${esc(m.round)} · ${esc(m.tournament)} · ${SURFACES[m.surface].name}</div>
    <div class="mh-vs">
      <div class="mh-p"><i class="mh-vis">${visageSvg(lookPour(a), 40)}</i><b>${esc(a.name)}</b><span>#${a.rank} · ${a.nation.flag}</span></div>
      <div class="mh-mid">${m.bo5?TR('3 sets gagnants'):TR('2 sets gagnants')}</div>
      <div class="mh-p"><i class="mh-vis">${visageSvg(lookPour(b), 40)}</i><b>${esc(b.name)}</b><span>#${b.rank} · ${b.nation.flag}</span></div>
    </div></div>`;

  // Le court en direct (PixiJS), si le joueur l'a laissé activé.
  const zd = $('match-direct');
  if (zd && window.Direct){
    const veut = Direct.actif && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    zd.classList.toggle('hidden', !veut);
    if (veut) Direct.monter(zd, m).then(ok => { if (!ok) zd.classList.add('hidden'); else Direct.rafraichir(m); });
  }

  const row = i => {
    const sets = m.sets.map(s => `<b>${s.g[i]}</b>`).join('');
    const pad = Array(Math.max(0, 5 - m.sets.length)).fill('<b></b>').join('');
    const cur = m.over ? '' : `<b class="cur">${m.tb ? m.tb.pts[i] : m.g[i]}</b>`;
    return `<div class="bl${!m.over && m.server===i?' serving':''}">
      <span class="nm">${esc(m.p[i].name)}</span>${sets}${cur}${pad}</div>`;
  };
  $('score-board').innerHTML = `<div class="board">${row(0)}${row(1)}
    ${m.over ? '' : `<div style="text-align:right;color:var(--gold);font-family:var(--disp);font-size:15px;margin-top:5px">
      ${MatchEngine.pointLabel(m)}</div>`}</div>`;

  const feed = $('match-feed');
  feed.innerHTML = m.feed.slice(-40).map(f => {
    if (f.t === 'head') return '';
    const cls = f.t === 'break' ? 'break' : f.t === 'set' ? 'set' : f.t === 'end' ? 'end' : '';
    const notes = (f.notable && f.notable.length) ? `<span class="note">${f.notable.map(x => TR(x)).join(' ')}</span>` : '';
    return `<div class="fl ${cls}"><span>${esc(f.txt)}${notes}</span><span class="fs">${f.score||''}</span></div>`;
  }).join('');
  feed.scrollTop = feed.scrollHeight;

  const ctrl = $('match-ctrl');
  ctrl.classList.toggle('jeu', !m.moment && !m.over);    // boutons du match : toujours à l'écran

  /* Un point décisif : le match s'arrête et vous choisissez. L'écran se resserre
     (ni en-tête ni fil du match) : les quatre choix étaient sous le bas du téléphone. */
  const ecran = $('sc-match'), avant = ecran.classList.contains('decision');
  ecran.classList.toggle('decision', !!m.moment);
  if (m.moment && !avant) window.scrollTo({ top:0, behavior:'instant' });
  if (m.moment){
    const mo = m.moment;
    ctrl.innerHTML = `<div class="card moment">
      <div class="card-cat">🔥 ${esc(TR(mo.title))}</div>
      <div class="card-txt">${esc(TR(mo.sub))}
        <span style="display:block;color:var(--txt3);font-size:12.5px;margin-top:4px">${esc(mo.score)}</span></div>
      <div class="card-opts" id="mopts"></div></div>`;
    mo.options.forEach(o => {
      const b = el('button','opt',
        `<div class="opt-name">${o.hint?`<span class="opt-tag${
          /Sûr/i.test(o.hint)?' safe':' gold'}">${TR(o.hint)}</span>`:''}${esc(TR(o.label))}
          <span class="chance">${o.pct} %</span></div>`);
      b.onclick = () => {
        const srv = m.server, i0 = m.trace ? m.trace.length : 0;
        MatchEngine.resolveMoment(m, o.id);
        if (window.Direct && Direct.pret() && m.trace) return animerPuis(m, m.trace.slice(i0), 1.5);
        pointAnime(m, srv, renderMatch);
      };
      $('mopts').appendChild(b);
    });
    return;
  }

  if (m.over){
    const won = m.winner === 0;
    if (!m._vibre){ m._vibre = true; vibre(won ? [40, 60, 40, 60, 120] : 150); Son.jouer(won ? 'victoire' : 'defaite'); }
    ctrl.innerHTML = statsHtml(m) +
      `<button class="btn ${won?'btn-primary':'btn-ghost'}" id="next">
        ${won ? TR('VICTOIRE — CONTINUER') : TR('DÉFAITE — CONTINUER')}</button>` +
      (!won && !c.defi && !m.adieu && !m._rejoue && m._re && Pub.peutRecompense()
        ? `<button class="btn btn-ghost btn-bonus" id="rejouer">🎬 ${TR('Rejouer ce match')}${bonusSuffixe()}</button>` : '') +
      // Pas après le tout premier match : le joueur découvre à peine le jeu.
      (!won && !c.defi && !m.premier && !m.adieu ? Appli.rappel('defaite', m, () => { renderMatch(); show('sc-match'); }) : '');
    if ($('rejouer')) $('rejouer').onclick = () => Pub.recompense('rejouer').then(ok => {
      if (!ok) return;
      c.aides = (c.aides || 0) + 1;
      const n = creeMatch(m._re[0], m._re[1], m._re[2]);
      n._rejoue = true;                                   // une seule seconde chance par match
      if (m.maxMoments) n.maxMoments = m.maxMoments;
      if (m.premier) n.premier = true;
      G.match = n;
      if (G.exMatch) MatchEngine.playAll(n);
      renderMatch(); window.scrollTo(0, 0);
    });
    $('next').onclick = () => {
      if (m.adieu) return Saga.finAdieu(m, won);      // le dernier match ne touche ni au corps, ni au classement
      if (m.premier && window.Stats && Stats.premierResultat) Stats.premierResultat(won);
      c.fitness = Math.max(0, c.fitness - Career.matchCost(m.minutes));
      const inj = Career.matchWear(c, m.minutes, m.surface);
      // Un match clé Express passe par expressResolveKey, qui sait aiguiller entre un
      // tableau classique et une rencontre de Coupe Davis. L'appeler ici et une seule
      // fois évite à la fois la double résolution du tour et le plantage sur une
      // finale de Coupe Davis, où st.slots n'existe pas.
      if (G.exMatch) Career.expressResolveKey(c, won);
      else if (G.davisMatch) Career.resolveDavisTie(c, won);
      else Career.resolveRound(c, won);
      G.match = null;
      autosave();
      if (inj){
        // Une blessure met fin au tournoi sur-le-champ.
        // Une rencontre par équipes n'a pas de tableau à clore : le pays continue sans vous.
        if (c.tour && !c.tour.done){ c.tour.out = true; if (!c.tour.davis) Career.finishTournament(c); c.tour.done = true; }
        fullScreen(`<div class="card"><div class="card-cat">🩹 ${TR('BLESSURE')}</div>
          <div class="card-txt">${TX('{l} à {z}.', { l:esc(inj.label), z:esc(inj.name.toLowerCase()) })}
          ${TR('Indisponibilité estimée :')} <b>${inj.weeks} ${inj.weeks>1?TR('semaines'):TR('semaine')}</b>.</div>
          <div class="card-opts"><button class="btn btn-primary" id="ok">${TR('CONTINUER')}</button></div></div>`);
        $('ok').onclick = () => { const tid = c.tour ? c.tour.t.id : null; c.tour = null;
          Career.clearEntry(c, c.world.week);
          // En Express on reste en Express : sans ça, une blessure sur un match clé
          // renvoyait le joueur dans l'interface hebdomadaire du mode complet, pour de bon.
          if (G.exMatch){ G.exMatch = false; return exRun(); }
          advanceWeek(tid, []); };
        return;
      }
      if (G.exMatch){
        G.exMatch = false;
        return exRun();
      }
      if (G.davisMatch){ G.davisMatch = false; return davisScreen(); }
      drawScreen();
    };
  } else if (G.simu){
    ctrl.innerHTML = `<div class="jeu-bas"><button class="btn btn-ghost" id="gskip">⏩ ${TR('Simulation en accéléré — touchez pour passer')}</button></div>`;
    $('gskip').onclick = () => { if (G.simuPasser) G.simuPasser(); };
  } else {
    ctrl.innerHTML = `<div class="jeu-bas"><div class="ctrl-row">
      <button class="btn btn-primary" id="g1">${G.exMatch ? TR('POINT SUIVANT QUI COMPTE') : TR('JEU SUIVANT')}</button>
      <button class="btn btn-ghost" id="gs">${TR('JOUER LE SET')}</button></div>
      <button class="btn btn-ghost" id="ga">${TR('SIMULER LE RESTE DU MATCH')}</button></div>
      <div class="chips"><span class="chip">${TR('Fatigue vous')} ${Math.round(m.fatigue[0])} · ${TR('lui')} ${Math.round(m.fatigue[1])}</span>
      <span class="chip" id="tacnow">${TR('Plan :')} ${TACTICS.find(t=>t.id===m.tac[0]).name}</span>
      ${window.Direct ? `<span class="chip" id="direct-tg" style="cursor:pointer">🎥 ${TR('Direct')} ${Direct.actif ? '✓' : '✗'}</span>` : ''}</div>`;
    $('g1').onclick = () => {
      if (G.exMatch) return simuleVite(m, false);   // on file au prochain point décisif
      const i0 = m.trace ? m.trace.length : 0;
      MatchEngine.playGame(m);
      // Sur le court, seul le point qui conclut le jeu est rejoué : montrer chaque point
      // faisait durer un jeu près de 15 secondes, et un match plusieurs minutes.
      if (window.Direct && Direct.pret() && m.trace) return animerPuis(m, m.trace.slice(i0).slice(-1), 1.8);
      renderMatch();
    };
    if ($('direct-tg')) $('direct-tg').onclick = () => { Direct.basculer(); renderMatch(); };
    $('gs').onclick = () => simuleVite(m, true);
    $('ga').onclick = () => simuleVite(m, false);
    $('tacnow').style.cursor = 'pointer';
    $('tacnow').onclick = () => {
      const i = TACTICS.findIndex(t => t.id === m.tac[0]);
      m.tac[0] = TACTICS[(i+1) % TACTICS.length].id;
      m.feed.push({ t:'info', txt:`${TR('Changement de tactique :')} ${TACTICS.find(t=>t.id===m.tac[0]).name.toLowerCase()}` });
      renderMatch();
    };
  }
}

function statsHtml(m){
  const A = m.stats[0], B = m.stats[1];
  const pct = (x,y) => y ? Math.round(x/y*100)+' %' : '—';
  const line = (k, a, b) => `<div class="stat-cmp"><span class="sc-l">${a}</span>
    <span class="sc-k">${k}</span><span class="sc-r">${b}</span></div>`;
  return `<div class="panel"><div class="panel-h">${TR('STATISTIQUES')} · ${m.minutes} MIN</div>
    ${line('Aces', A.aces, B.aces)}
    ${line(TR('Doubles fautes'), A.df, B.df)}
    ${line(TR('1re balle'), pct(A.srv1, A.srv1+A.srv2), pct(B.srv1, B.srv1+B.srv2))}
    ${line(TR('Pts gagnés 1re balle'), pct(A.won1, A.srv1), pct(B.won1, B.srv1))}
    ${line(TR('Pts gagnés 2e balle'), pct(A.won2, A.srv2), pct(B.won2, B.srv2))}
    ${line(TR('Balles de break'), A.bpWon+'/'+A.bpChance, B.bpWon+'/'+B.bpChance)}
    ${line(TR('Coups gagnants'), A.winners, B.winners)}
    ${line(TR('Fautes directes'), A.ue, B.ue)}
    ${line(TR('Points gagnés'), A.pts, B.pts)}
  </div>`;
}

/* ══════════════════ AVANCER D'UNE SEMAINE ══════════════════ */
function advanceWeek(playedTid, log, extraWeeks){
  const c = G.c;
  const res = Career.endWeek(c, playedTid, extraWeeks);

  if (res.micro) log = (log || []).concat([{ note: res.micro }]);
  const after = () => {
    Saga.nouveautes(c);
    autosave(true);
    if (res.newYear) return seasonScreen(res.season);
    if (c.me.age > BAL.ageMax || c.retired) return Saga.raccrocher();
    setTab('week');
  };

  if (res.event) return eventScreen(res.event, () => (log && log.length) ? logScreen(log, after) : after());
  if (log && log.length) return logScreen(log, after);
  after();
}

function logScreen(log, next){
  fullScreen(`<div class="card"><div class="card-cat">${TR('SEMAINE ÉCOULÉE')}</div>
    <div class="fx-list">${log.filter(l => !l.note).map(l => `<span class="fx ${l.good===false?'down':'up'}">${esc(l.txt)}</span>`).join('')}</div>
    ${log.filter(l => l.note).map(l => `<div class="card-txt">${esc(Career.texteCarnet(l.note))}</div>${fxHtml(l.note.fx)}`).join('')}
    <div class="card-opts"><button class="btn btn-primary" id="ok">${TR('CONTINUER')}</button></div></div>`);
  $('ok').onclick = next;
}

function eventScreen(e, next){
  const c = G.c;
  // Retenu d'une carrière à l'autre : un événement déjà lu reviendra beaucoup plus rarement.
  if (!c.defi){ const vus = Store.get('vus', []); if (!vus.includes(e.id)) Store.set('vus', vus.concat(e.id).sort()); }
  const txt = e.text.replace('{rival}', c.rival.name).replace('{nation}', c.me.nation.name)
    .replace(/\{rang\}/g, '#' + c.me.rank).replace(/\{age\}/g, c.me.age);
  let h = `<div class="card"><div class="card-cat">${e.icon} ${e.cat.toUpperCase()}</div>
    <div class="card-txt">${esc(txt)}</div><div class="card-opts" id="opts"></div></div>`;
  fullScreen(h);
  e.options.forEach(o => {
    const b = el('button','opt',
      `<div class="opt-name">${o.hint?`<span class="opt-tag${/Prudent|Sûr|Raison|Long terme|Solide|Pro|Rationnel|Classe/i.test(o.hintFr || o.hint)?' safe':''}">${o.hint}</span>`:''}${esc(o.label)}</div>`);
    b.onclick = () => {
      c.pendingEvent = null;        // le choix est fait : l'événement n'est plus en attente
      const r = Career.resolveOption(c, o);
      fullScreen(`<div class="card"><div class="card-cat">${e.icon} ${e.cat.toUpperCase()}</div>
        <div class="card-txt">${esc(r.text)}</div>${fxHtml(r.log)}
        <div class="card-opts"><button class="btn btn-primary" id="ok">${TR('CONTINUER')}</button></div></div>`);
      $('ok').onclick = next;
    };
    $('opts').appendChild(b);
  });
}

function fxHtml(log){
  if (!log || !log.length) return '';
  return '<div class="fx-list">' + log.map(l => {
    if (l.unit === 'money') return `<span class="fx ${l.v>0?'up':'down'}">${l.v>0?'+':''}${M$(l.v)}</span>`;
    if (l.unit === 'trait') return `<span class="fx neutral">${TR('Nouveau trait :')} ${l.label}</span>`;
    if (l.unit === ' sem.') return `<span class="fx down">🩹 ${l.v} ${TR('semaines d\'arrêt')}</span>`;
    if (!l.v) return '';
    return `<span class="fx ${l.v>0?'up':'down'}">${l.v>0?'+':''}${Math.round(l.v)} ${l.label}</span>`;
  }).join('') + '</div>';
}

/* ══════════════════ BILAN DE SAISON ══════════════════ */
function seasonScreen(s){
  const c = G.c;
  if (s && s.titles && s.titles.length && c.seasons.length >= 2) Pub.avis();
  const prev = c.seasons[c.seasons.length-2];
  const move = prev ? (s.rank < prev.rank ? `<span style="color:var(--good)">▲ ${prev.rank-s.rank} ${TR('places')}</span>`
    : s.rank > prev.rank ? `<span style="color:var(--bad)">▼ ${s.rank-prev.rank} ${TR('places')}</span>` : TR('— stable')) : '';
  fullScreen(`<div class="week-hero">
    <div class="week-when">${TR('BILAN DE LA SAISON')}</div>
    <div class="week-what">${s.year}</div>
    <div class="week-why">${move}</div>
    ${s.headline?`<div class="week-why" style="font-style:italic;color:var(--gold);margin-top:6px">📰 ${esc(s.headline)}</div>`:''}
    ${(s.awards&&s.awards.length)?`<div class="chips">${s.awards.map(k=>
      `<span class="chip good">${AWARDS[k].icon} ${AWARDS[k].name}</span>`).join('')}</div>`:''}</div>
    <div class="panel">
      <div class="row"><span class="r-main"><span class="r-t">${TR('Classement final')}</span></span><span class="r-v">#${s.rank}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Points')}</span></span><span class="r-v">${s.points}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Bilan')}</span></span><span class="r-v">${TX('{w}V – {l}D', { w:s.w, l:s.l })}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Titres')}</span>
        ${s.titles.length?`<span class="r-s">${s.titles.map(x => nomTournoi(x)).join(', ')}</span>`:''}</span><span class="r-v">${s.titles.length}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Gains en tournoi')}</span></span><span class="r-v">${M$(s.prize)}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Trésorerie')}</span></span>
        <span class="r-v" style="color:${c.money<0?'var(--bad)':'var(--good)'}">${M$(c.money)}</span></div>
    </div>
    ${s.objective?`<div class="sec">${TR('OBJECTIF DE LA SAISON')}</div>
      <div class="panel" style="border-left:3px solid ${s.objective.ok?'var(--good)':'var(--bad)'}">
        <div class="row"><span class="r-main"><span class="r-t">${esc(s.objective.label)}</span>
        <span class="r-s">${s.objective.ok?TR('Objectif atteint — prime versée'):TR('Objectif manqué')}</span></span>
        <span class="r-v" style="color:${s.objective.ok?'var(--good)':'var(--bad)'}">${s.objective.ok?'✔':'✘'}</span></div></div>`:''}
    ${s.rivalNews?`<div class="sec">${TR('VOTRE RIVAL')}</div>
      <div class="panel"><div class="r-t" style="font-weight:400">${esc(s.rivalNews)}</div>
      <div class="p-meta">${esc(c.rival.name)} · #${c.rival.rank} ${TR('mondial')} · ${TR('face à face')} ${
        (c.h2h[c.rival.id]||{w:0}).w||0}–${(c.h2h[c.rival.id]||{l:0}).l||0}</div></div>`:''}
    ${Saga.bilanHtml(c, s)}
    <div class="sec">${TR('LE CIRCUIT')}</div><div class="panel">
      ${c.world.ranking.slice(0,5).map(p=>`<div class="draw-line"><span class="dl-r">#${p.rank}</span>
        <span>${p.nation.flag} ${esc(p.name)}</span><span class="r-v">${p.points}</span></div>`).join('')}</div>
    ${(() => { const pr = Career.retirementPressure(c); if (!pr || Saga.finie(c)) return '';
      return `<div class="sec">${TR('FIN DE CARRIÈRE ?')}</div>
        <div class="panel" style="border-left:3px solid var(--warn)">
          ${pr.reasons.map(r => `<div class="scnote">${esc(r)}</div>`).join('')}
          <div class="p-meta" style="margin-top:8px">${TR('Personne ne décidera à votre place.')}</div>
        </div>`; })()}
    <button class="btn btn-primary" id="ok">${Saga.finie(c) ? TR('VOTRE DERNIER MATCH') : `${TR('SAISON')} ${s.year+1}`}</button>
    ${Appli.rappel('saison', s, () => seasonScreen(s))}
    ${Career.retirementPressure(c) && !Saga.finie(c) ? `<button class="btn btn-ghost" id="stop">🎾 ${TR('RACCROCHER LA RAQUETTE')}</button>` : ''}`);
  $('ok').onclick = () => Pub.interstitiel('saison').then(() => { G.badgesSaison = []; Saga.finie(c) ? Saga.raccrocher() : setTab('week'); });
  if ($('stop')) $('stop').onclick = () => {
    if (confirm(TR('Mettre un terme à votre carrière maintenant ?'))) Saga.raccrocher();
  };
}

/* ══════════════════ FIN DE CARRIÈRE ══════════════════ */
function endCareer(){
  const c = G.c;
  c.retired = true;
  Save.clear();
  const got = Career.checkBadges(c);
  const score = Career.careerScore(c);
  if (window.Stats) Stats.finPartie(c, c.flags && c.flags.ruine ? 'ruine' : 'terminée', score);
  const tier = Career.tierFor(score);
  if (score >= 75) Pub.avis();
  const pct = Career.percentile(score);

  const neufs = got.concat(c.nouveauxBadges || []).filter((x, i, l) => l.indexOf(x) === i);
  Saga.rangerBadges(c);
  const fin = Career.finDe(c);
  const pan = Store.get('pantheon', []);
  /* Une carrière n'entre qu'une fois au palmarès, même si l'écran de fin est rouvert
     (retour depuis le partage ou le classement). */
  if (!c.auPalmares){
    c.auPalmares = true;
    pan.unshift({ id:'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), quand:Date.now(),
      name:c.me.name, flag:c.me.nation.flag, score, tier:tier.label,
      slams:c.me.titles.slam, best:c.me.bestRank, age:c.me.age, earned:c.earned,
      titres:Object.values(c.me.titles).reduce((a, b) => a + b, 0), w:c.me.wins, l:c.me.losses,
      no1:c.weeksNo1 || 0, saisons:c.seasons.length, diff:c.diff || 0, mode:c.mode || '', look:lookDe(c),
      fin:fin ? fin.id : '', g:c.me.gender });
    pan.length = Math.min(pan.length, 100); Store.set('pantheon', pan);
    if (window.Compte && Compte.connecte) Compte.synchroniser().catch(() => {});
  }

  fullScreen(`<div class="final-hero">
      <div class="final-tier">${tier.label}</div>
      <div class="final-name">${esc(c.me.name)} ${c.me.nation.flag}</div>
      <div class="final-sub">${c.me.style.name} · ${TR('retraite à')} ${c.me.age} ${TR('ans')}</div>
      <div class="final-score">${score}</div>
      <div class="final-pct">${TR('Meilleure carrière que')} <b>${pct} %</b> ${TR('des destins simulés')}</div>
    </div>
    ${Saga.finHtml(c, fin)}
    <div class="panel">
      <div class="row"><span class="r-main"><span class="r-t">${TR('Meilleur classement')}</span></span><span class="r-v">#${c.me.bestRank||'—'}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Bilan en carrière')}</span></span><span class="r-v">${TX('{w}V – {l}D', { w:c.me.wins, l:c.me.losses })}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Saisons dans le top 10')}</span></span><span class="r-v">${c.top10Seasons}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Gains en carrière')}</span></span><span class="r-v">${M$(c.earned)}</span></div>
      <div class="row"><span class="r-main"><span class="r-t">${TR('Semaines à la place de n°1')}</span></span><span class="r-v">${c.weeksNo1}</span></div>
    </div>
    <div class="sec">${TR('VOTRE VITRINE')}</div>${Graph.vitrine(c.me.titles)}
    <div class="sec">${TR('SAISON PAR SAISON')}</div><div class="panel">${c.seasons.map(s=>
      `<div class="draw-line"><span class="dl-r">${s.age} ${TR('ans')}</span>
       <span>${s.titles.length ? esc(s.titles.slice(0,2).map(x => nomTournoi(x)).join(', ')) + (s.titles.length>2?` +${s.titles.length-2}`:'') : '<span style="color:var(--txt3)">—</span>'}</span>
       <span class="r-v">#${s.rank}</span></div>`).join('')}</div>
    ${neufs.length?`<div class="sec">${TR('NOUVEAUX BADGES')}</div><div class="badge-grid">${neufs.map(id=>{
      const b = BADGES.find(x=>x.id===id);
      return `<div class="badge"><span class="bi">${b.icon}</span><div class="bn">${b.name}</div>
        <div class="bd">${b.desc}</div></div>`; }).join('')}</div>`:''}
    <button class="btn btn-primary" id="share">📣 ${TR('PARTAGER CETTE CARRIÈRE')}</button>
    <button class="btn btn-ghost" id="fin-livre">📖 ${TR('LE LIVRE DU CIRCUIT')}</button>
    <button class="btn btn-ghost" id="mondial">🌍 ${TR('CLASSEMENT DES VRAIS JOUEURS')}</button>
    <button class="btn btn-ghost hidden" id="garder">💾 ${TR('SAUVEGARDER MON PALMARÈS')}</button>
    <button class="btn btn-ghost" id="again">${TR('NOUVELLE CARRIÈRE')}</button>
    <button class="btn btn-ghost" id="hm">${TR('MENU PRINCIPAL')}</button>`);
  $('fin-livre').onclick = () => Saga.livre(endCareer);
  $('mondial').onclick = () => classementScreen(score, endCareer);
  $('share').onclick = () => shareScreen(c, endCareer);
  $('again').onclick = pickPseudo;
  $('hm').onclick = home;
  if (window.Compte && !Compte.connecte) Compte.charger().then(k => {
    if ((k.google || k.apple) && $('garder')){ $('garder').classList.remove('hidden'); $('garder').onclick = () => compteScreen(endCareer); }
  });
}

/* ══════════════════ DÉFI DE LA SEMAINE ══════════════════
   Le mécanisme de Wordle appliqué au jeu : tout le monde reçoit LE MÊME monde
   et LE MÊME joueur — la graine est la semaine ISO en cours — joue UNE saison
   Express, et compare son score. Une tentative comptabilisée par joueur et par
   semaine ; rejouer est permis mais n'améliore pas le score envoyé. */
function semaineISO(d){
  d = d || new Date();
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const jour = x.getUTCDay() || 7;
  x.setUTCDate(x.getUTCDate() + 4 - jour);
  const debut = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
  const n = Math.ceil(((x - debut) / 864e5 + 1) / 7);
  return x.getUTCFullYear() + '-S' + String(n).padStart(2, '0');
}
/* Le défi change chaque jour à minuit UTC : la même date pour tout le monde. */
function jourDefi(){ return new Date().toISOString().slice(0, 10); }
function defiScreen(){
  const sem = jourDefi();
  const deja = (() => { try { return JSON.parse(localStorage.getItem('vamonos_defi_' + sem) || 'null'); } catch (e){ return null; } })();
  if (window.Stats) Stats.voir('defi');
  fullScreen(`<div class="week-hero">
      <div class="week-when">${TR('DÉFI DU JOUR')} · ${sem}</div>
      <div class="week-what">${TR('Même joueur, même circuit, une saison')}</div>
      <div class="week-why">${TR('Tout le monde reçoit le même joueur et le même monde aujourd\'hui. Une saison express, un score, un classement. Demain, tout change.')}</div></div>
    ${deja ? `<div class="panel" style="border-left:3px solid var(--marque-clair)">
      <div class="r-t">${TR('Votre score du jour')}${TR(' : ')}<b>${deja.score}</b> ${TR('pts')}</div>
      <div class="r-s">${esc(deja.nom)} · #${deja.rang} · ${deja.titres} ${TR('titres')}</div></div>` : ''}
    <button class="btn btn-primary" id="dgo">🎯 ${deja ? TR('REJOUER LE DÉFI') : TR('RELEVER LE DÉFI')}</button>
    <div id="dcl"><div class="empty">${TR('Chargement du classement…')}</div></div>`, home);
  $('dgo').onclick = () => lancerDefi(sem);
  fetch('/api/defi?s=' + encodeURIComponent(sem) + (window.Stats ? '&joueur=' + encodeURIComponent(Stats.id) : '')).then(r => r.json()).then(d => {
    if (!$('dcl')) return;
    const rows = Moderation.filtrer((d.top || []).map((r, i) => Object.assign(r, { _i: i + 1 })));
    $('dcl').innerHTML = `<div class="sec">${TR('CLASSEMENT DU JOUR')} · ${d.total || 0} ${TR('participants')}</div>
      <div class="panel">` + (rows.length ? rows.map(r => `<div class="draw-line${r.moi ? ' me' : ''}">
        <span class="dl-r">${r._i}</span><span><b>${esc(r.pseudo || '—')}</b>
        <span style="font-size:11px;color:var(--txt2)"> · #${r.rang || '—'} · ${r.titres || 0} ${TR('titres')}</span></span>
        <span class="r-v">${r.score}${Moderation.bouton(r)}</span></div>`).join('')
        : `<div class="empty">${TR('Personne n\'a encore joué aujourd\'hui. À vous.')}</div>`) + `</div>${Moderation.note()}`;
    Moderation.brancher($('dcl'), () => defiScreen());
  }).catch(() => { $('dcl').innerHTML = ''; });
}
function lancerDefi(sem){
  Serie.marquer();
  if (window.Alea) Alea.semer('vamonos-' + sem);
  // Le joueur imposé : tiré de la graine, donc identique pour tous.
  const pick = a => a[Math.floor(Alea.R() * a.length)];
  G.draft = { nation: pick(NATIONS), gender: Alea.R() < 0.5 ? 'm' : 'w',
              style: pick(STYLES), origin: pick(ORIGINS), lifestyle: pick(LIFESTYLES),
              mode: 'express', defi: sem };
  if (window.Stats) Stats.evt('defi_lance', sem);
  fullScreen(`<div class="card" style="text-align:center;padding:40px 20px">
    <div class="week-what">${TR('CONSTRUCTION DU CIRCUIT')}</div>
    <p class="week-why" style="margin-top:10px">${TR('Le même pour tout le monde aujourd\'hui.')}</p></div>`);
  const accord = I18N.genre(G.draft.gender);
  setTimeout(() => accord.then(() => {
    G.c = Career.create(G.draft);
    G.c.mode = 'express'; G.c.defi = sem;
    if (window.Stats) Stats.nouvellePartie(G.c, G.draft);
    G.tab = 'week'; G.back = [];
    // On NE sauvegarde PAS le défi par-dessus la carrière du joueur.
    Career.expressBegin(G.c, 'points', 'faible');
    exRun();
  }), 60);
}
/* Fin d'un défi : score, envoi, retour au tableau. Appelé par exSeasonEnd. */
function finDefi(c, s){
  if (window.Alea) Alea.semer(null);          // on rend le hasard au monde normal
  const score = Math.round(Career.careerScore(c) * 10 + Math.max(0, 1000 - (s.rank || 1000)));
  const rec = { score, nom: c.me.name, rang: s.rank, titres: s.titles.length, quand: Date.now() };
  const cle = 'vamonos_defi_' + c.defi;
  let ancien = null; try { ancien = JSON.parse(localStorage.getItem(cle) || 'null'); } catch (e){}
  if (!ancien || score > ancien.score){ try { localStorage.setItem(cle, JSON.stringify(rec)); } catch (e){} }
  if (window.Stats){ Stats.evt('defi_score', c.defi + ':' + score); Stats.finPartie(c, 'défi'); }
  fetch('/api/defi', { method:'POST', headers:{ 'Content-Type':'application/json' },
    body: JSON.stringify({ joueur: window.Stats ? Stats.id : '', semaine: c.defi, score,
      nom: c.me.name, rang: s.rank, titres: s.titles.length,
      pseudo: (window.Stats && Stats.pseudo) || (localStorage.getItem('vamonos_pseudo') || '') }) }).catch(() => {});
  fullScreen(`<div class="week-hero">
      <div class="week-when">${TR('DÉFI')} · ${c.defi}</div>
      <div class="week-what">${score} ${TR('pts')}</div>
      <div class="week-why">${esc(c.me.name)} · #${s.rank} ${TR('mondial')} · ${s.titles.length} ${TR('titres')} · ${s.w}–${s.l}</div>
      ${s.headline ? `<div class="week-why" style="font-style:italic;color:var(--gold);margin-top:6px">📰 ${esc(s.headline)}</div>` : ''}</div>
    <div class="panel"><div class="r-s">${TR('Le score compte les titres, le classement final et la solidité de la saison. Rejouer est permis — seul votre meilleur score reste.')}</div></div>
    <button class="btn btn-primary" id="dfin">🏆 ${TR('VOIR LE CLASSEMENT')}</button>
    <button class="btn btn-ghost" id="dpartage">📣 ${TR('PARTAGER MON SCORE')}</button>`);
  G.c = null;
  $('dfin').onclick = defiScreen;
  $('dpartage').onclick = () => {
    const txt = `🎯 Vamonos Tennis — ${TR('Défi')} ${c.defi}\n${score} ${TR('pts')} · #${s.rank} · ${s.titles.length} ${TR('titres')}\n${TR('Même joueur, même circuit : à toi.')}\nhttps://www.vamonostennis.com/`;
    if (navigator.share) navigator.share({ text: txt }).catch(() => {});
    else { Share.copier(txt); $('dpartage').textContent = '✅ ' + TR('COPIÉ'); }
  };
}

/* ══════════════════ CLASSEMENT MONDIAL DES VRAIS JOUEURS ══════════════════
   Les meilleures carrières terminées, tous joueurs confondus. Le serveur ne
   retient que les parties dont il a suivi la progression — une sauvegarde
   bricolée n'y entre pas. Sans compte : c'est le pseudo qui apparaît. */
/* Trois façons de lire le circuit des vrais joueurs :
   - « Meilleures » : un joueur, une ligne, sa meilleure carrière ;
   - « Cumul » : tout ce qu'il a gagné, carrière après carrière — le classement de la fidélité ;
   - « Ce mois-ci » : les carrières terminées ce mois, remis à zéro chaque mois — de quoi
     laisser sa chance à un nouveau venu.
   Un joueur connecté est le même sur tous ses appareils (voir serveur.js, identite()). */
const VUES_CLASSEMENT = [
  { id:'meilleur', nom:'Meilleures', desc:'La meilleure carrière de chaque joueur. Le score récompense les titres, le classement atteint et la longévité.' },
  { id:'cumul',    nom:'Cumul',      desc:'Tous les points gagnés, carrière après carrière. Chaque nouvelle carrière vous fait monter.' },
  { id:'mois',     nom:'Ce mois-ci', desc:'Les carrières terminées ce mois-ci. Tout le monde repart de zéro le 1er du mois.' }
];
function classementScreen(monScore, retour, vue){
  vue = vue || G.vueClassement || 'meilleur';
  G.vueClassement = vue;
  const v = VUES_CLASSEMENT.find(x => x.id === vue) || VUES_CLASSEMENT[0];
  fullScreen(`<div class="week-hero">
      <div class="week-when">${TR('CLASSEMENT MONDIAL')}</div>
      <div class="week-what">${TR('Les vrais joueurs')}</div>
      <div class="week-why">${TR(v.desc)}</div></div>
    <div class="cl-vues quatre">${VUES_CLASSEMENT.map(x =>
      `<button type="button" class="cl-vue${x.id === vue ? ' actif' : ''}" data-vue="${x.id}">${TR(x.nom)}</button>`).join('')}
      <button type="button" class="cl-vue" data-vue="amis">${TR('Entre amis')}</button></div>
    <div id="cl-corps"><div class="empty">${TR('Chargement…')}</div></div>`, retour);
  document.querySelectorAll('.cl-vue').forEach(b => b.onclick = () =>
    b.dataset.vue === 'amis' ? Ligues.ecran(monScore, retour) : classementScreen(monScore, retour, b.dataset.vue));
  const qs = '?vue=' + vue + (monScore != null ? '&score=' + encodeURIComponent(monScore) : '')
           + (window.Stats ? '&joueur=' + encodeURIComponent(Stats.id) : '');
  fetch('/api/classement' + qs).then(r => r.json()).then(d => {
    if (G.vueClassement !== vue || !$('cl-corps')) return;
    const rows = Moderation.filtrer((d.top || []).map((r, i) => Object.assign(r, { _i: i + 1 })));
    const aide = r => r.aides ? ` <span class="cl-aide" title="${esc(TR('Carrière aidée par des coups de pouce'))}">🎬</span>` : '';
    let h = '';
    if (monScore != null && d.rangDe != null && vue !== 'cumul')
      h += `<div class="panel" style="border-left:3px solid var(--marque-clair)">
        <div class="r-t">${TR('Votre carrière')}${TR(' : ')}${monScore} ${TR('pts')}</div>
        <div class="r-s">${TR('Meilleure que')} <b>${d.pct}%</b> ${TR('des joueurs')}
        · ${TR('rang')} <b>#${d.rangDe}</b> ${TR('sur')} ${d.total}</div></div>`;
    if (d.moi && !(d.top || []).some(r => r.moi))
      h += `<div class="panel" style="border-left:3px solid var(--marque-clair)">
        <div class="r-t">${TR('Votre place')} : #${d.moi.rang} ${TR('sur')} ${d.total}</div>
        <div class="r-s">${d.moi.score} ${TR('pts')}</div></div>`;
    h += `<div class="panel">` + (rows.length ? rows.map(r => `
      <div class="draw-line${r.moi ? ' me' : ''}">
        <span class="dl-r">${r._i}</span>
        ${vue === 'cumul'
          ? `<span><b>${esc(r.pseudo || '—')}</b><br>
              <span style="font-size:11px;color:var(--txt2)">${r.carrieres} ${r.carrieres > 1 ? TR('carrières') : TR('carrière')} · ${r.titres || 0} ${TR('titres')}${r.chelems ? ' · ' + r.chelems + ' ' + TR('GC') : ''}${r.no1 ? ' · ' + r.no1 + ' ' + TR('sem. n°1') : ''} · #${r.best || '—'} ${TR('au mieux')}</span></span>`
          : `<span><b>${esc(r.pseudo || '—')}</b>${aide(r)}
              <span style="color:var(--txt3)"> · ${esc(r.nom || '')} ${r.code ? '<span class="natcode">' + esc(r.code) + '</span>' : ''}</span><br>
              <span style="font-size:11px;color:var(--txt2)">#${r.best || '—'} ${TR('au mieux')} · ${r.titres || 0} ${TR('titres')}${r.chelems ? ' · ' + r.chelems + ' ' + TR('GC') : ''} · ${r.saisons || 0} ${TR('saisons')}</span></span>`}
        <span class="r-v">${r.score}${Moderation.bouton(r)}</span></div>`).join('')
      : `<div class="empty">${TR(vue === 'mois' ? 'Aucune carrière terminée ce mois-ci. La première place est libre.' : 'Aucune carrière terminée pour l\'instant. Soyez le premier.')}</div>`) + `</div>
      <div class="p-meta">${TR('Seules les carrières suivies de bout en bout comptent. Mis à jour en continu.')}${
        vue !== 'cumul' ? ' ' + TR('🎬 : carrière aidée par des coups de pouce.') : ''}</div>${Moderation.note()}`;
    $('cl-corps').innerHTML = h;
    Moderation.brancher($('cl-corps'), () => classementScreen(monScore, retour, vue));
  }).catch(() => { if ($('cl-corps')) $('cl-corps').innerHTML = `<div class="empty">${TR('Classement indisponible.')}</div>`; });
}

/* ══════════════════ PARTAGE ══════════════════
   Rien ne part d'ici sans un clic explicite : le bloc est d'abord montré tel qu'il
   sera envoyé, et chaque destination ouvre son propre onglet où le joueur valide. */
function shareScreen(c, retour){
  const r = Share.resume(c);
  const txt = Share.bloc(c, Share.URL_JEU);

  fullScreen(`<div class="week-hero">
      <div class="week-when">${TR('PARTAGER')}</div>
      <div class="week-what">${esc(r.nom)}</div>
      <div class="week-why">${esc(Share.accroche(r))}</div></div>

    <div class="sec">${TR('CE QUI SERA ENVOYÉ')}</div>
    <div class="panel"><pre class="share-block" id="sh-txt">${esc(txt)}</pre></div>

    <button class="btn btn-primary" id="sh-go">📣 ${TR('PARTAGER')}</button>
    <button class="btn btn-ghost" id="sh-copy">📋 ${TR('COPIER LE TEXTE')}</button>
    <button class="btn btn-ghost" id="sh-img">🖼️ ${TR('TÉLÉCHARGER L\'IMAGE')}</button>

    <div class="sec">${TR('ENVOYER VERS')}</div>
    <div class="chips" id="sh-nets"></div>

    <div class="sec">${TR('APERÇU DE L\'IMAGE')}</div>
    <div class="panel" style="text-align:center"><div id="sh-prev"></div></div>`, retour);

  const flash = (id, msg) => {
    const b = $(id); if (!b) return;
    const old = b.textContent; b.textContent = msg;
    setTimeout(() => { if ($(id)) $(id).textContent = old; }, 1700);
  };

  $('sh-go').onclick = async () => {
    if (window.Stats) Stats.evt('partage', 'natif');
    if (Pub.natif){ Pub.appel('partager', { texte: txt }, 60e3); return; }
    const etat = await Share.partager(c);
    if (etat === 'copié') flash('sh-go', '✅ ' + TR('COPIÉ — collez où vous voulez'));
    else if (etat === 'partagé') flash('sh-go', '✅ ' + TR('PARTAGÉ'));
  };
  $('sh-copy').onclick = () => { Share.copier(txt);
    if (window.Stats) Stats.evt('partage', 'texte'); flash('sh-copy', '✅ ' + TR('COPIÉ')); };
  $('sh-img').onclick = () => { Share.telecharger(c); flash('sh-img', '✅ ' + TR('IMAGE ENREGISTRÉE')); };

  Share.RESEAUX.forEach(n => {
    const b = el('button', 'chip', `${n.icon} ${n.nom}`);
    b.style.cursor = 'pointer';
    b.onclick = () => Share.ouvrirReseau(c, n.id);
    $('sh-nets').appendChild(b);
  });

  // L'aperçu est la carte réelle, réduite : ce que le joueur voit est ce qu'il envoie.
  try {
    const cv = Share.carte(c);
    cv.style.width = '100%'; cv.style.height = 'auto';
    cv.style.borderRadius = '12px'; cv.style.display = 'block';
    $('sh-prev').appendChild(cv);
  } catch (e){
    $('sh-prev').innerHTML = `<div class="empty">${TR('Aperçu indisponible sur ce navigateur.')}</div>`;
  }
}

/* ══════════════════ ÉCRANS PLEINS ══════════════════ */
function fullScreen(html, back){
  // Les commandes du match survivaient à la sortie de l'écran de match et gardaient
  // leurs id dans le document. Comme sc-match précède sc-full, tout id partagé était
  // capté par le résidu et l'écran affiché se retrouvait avec des boutons morts.
  // Les deux entrées vers sc-match passent par renderMatch(), qui reconstruit tout.
  const mc = $('match-ctrl'); if (mc) mc.innerHTML = '';
  if (window.Direct) Direct.demonter();             // le court en direct ne tourne pas hors du match
  $('full-body').innerHTML = (back ? `<button class="btn-back" id="fb">${TR('← Retour')}</button>` : '') + html;
  show('sc-full');
  // Sans ça, on arrive au milieu d'un écran long en gardant le défilement du précédent,
  // et le bouton d'action peut se retrouver hors de vue : le jeu paraît bloqué.
  window.scrollTo(0, 0);
  const sc = $('sc-full'); if (sc) sc.scrollTop = 0;
  if (back) $('fb').onclick = back;
  if (G.bonusPlan){ G.bonusPlan = false; bonusInjecte($('full-body'), 'plan'); }
}
function badgesHtml(){
  const owned = Store.get('badges', []);
  return `<h2 class="pick-title">${TR('BADGES')} · ${owned.length}/${BADGES.length}</h2>` +
    BADGE_CATS.map(cat => {
      const list = BADGES.filter(b => b.cat === cat.id);
      if (!list.length) return '';
      return `<div class="sec">${cat.icon} ${cat.name.toUpperCase()}</div><div class="badge-grid">` +
        list.map(b => { const has = owned.includes(b.id);
          return `<div class="badge${has?'':' locked'}"><span class="bi">${has?b.icon:'🔒'}</span>
            <div class="bn">${has?b.name:'???'}</div><div class="bd">${b.desc}</div></div>`; }).join('') + `</div>`;
    }).join('');
}
/* ══════════════════ PALMARÈS ══════════════════
   Ce qui reste d'une carrière à l'autre : toutes les carrières terminées, et les
   records qu'elles ont laissés. Gardé dans le navigateur, et en ligne si le
   joueur s'est connecté. */
function palmaresHtml(){
  const list = Store.get('pantheon', []);
  if (!list.length)
    return `<div class="week-hero"><div class="week-when">${TR('PALMARÈS')}</div>
      <div class="week-what">${TR('Tout reste à écrire')}</div>
      <div class="week-why">${TR('Chaque carrière menée jusqu\'à la retraite s\'inscrit ici, avec ses titres et son score. Vos records se construisent d\'une carrière à l\'autre.')}</div></div>`;
  const max = f => Math.max(...list.map(f)), som = f => list.reduce((a, p) => a + (f(p) || 0), 0);
  const rangs = list.map(p => p.best).filter(Boolean);
  const meilleure = list.reduce((a, p) => p.score > a.score ? p : a, list[0]);
  const se = Serie.lire();
  const rec = [
    [TR('Carrières terminées'), list.length],
    [TR('Meilleur score'), max(p => p.score || 0)],
    [TR('Meilleur classement'), rangs.length ? '#' + Math.min(...rangs) : '—'],
    [TR('Grands Chelems'), som(p => p.slams)],
    [TR('Titres'), som(p => p.titres != null ? p.titres : p.slams)],
    [TR('Semaines n°1'), som(p => p.no1)],
    [TR('Gains cumulés'), M$(som(p => p.earned))],
    [TR('Jours joués'), se.total]
  ];
  const diffs = Career.DIFFS || [];
  return `<div class="week-hero"><div class="week-when">${TR('PALMARÈS')}</div>
      <div class="week-what">${list.length} ${list.length > 1 ? TR('carrières') : TR('carrière')}</div>
      <div class="week-why">${TR('Votre meilleure')}${TR(' : ')}<b>${esc(meilleure.name)}</b> ${meilleure.flag || ''} — ${meilleure.score} ${TR('pts')}</div></div>
    <div class="sec">${TR('VOS RECORDS')}</div>
    <div class="prec-grille">${rec.map(r => `<div class="prec"><div class="prec-v">${r[1]}</div><div class="prec-l">${r[0]}</div></div>`).join('')}</div>
    ${Saga.finsHtml(list)}
    <div class="sec">${TR('VOS CARRIÈRES')}</div>` +
    list.map(p => `<div class="panel pal${p === meilleure ? ' pal-top' : ''}">
        ${p.look ? `<span class="pal-ava">${visageSvg(p.look, 46)}</span>` : `<span class="pal-ava pal-vide"></span>`}
        <span class="pal-corps"><span class="pal-nom">${esc(p.name)} ${p.flag || ''}</span>
          <span class="pal-tier">${esc(p.tier || '')}${p.diff ? ' · ' + TR('niveau') + ' ' + TR((diffs[p.diff] || {}).name || '') : ''}${p.mode === 'express' ? ' · ' + TR('Express') : ''}</span>
          ${p.fin ? (() => { const f = FINS.find(x => x.id === p.fin); return f ? `<span class="pal-fin">${f.icon} ${esc(TR(p.g === 'w' && f.nomF || f.nom))}</span>` : ''; })() : ''}
          <span class="pal-meta">#${p.best || '—'} ${TR('au mieux')} · ${p.titres != null ? p.titres + ' ' + TR('titres') + ' · ' : ''}${p.slams} ${TR('GC')}${p.no1 ? ' · ' + p.no1 + ' ' + TR('sem. n°1') : ''} · ${TR('retraite à')} ${p.age} ${TR('ans')}</span></span>
        <span class="r-v">${p.score}</span></div>`).join('');
}

/* ══════════════════ COMPTE ══════════════════
   Facultatif : on joue sans. Il ne sert qu'à garder la progression en ligne. */
/* L'application programme les rappels. Le jeu lui dit où en est le joueur et fournit les
   textes, déjà dans sa langue. Un titre vide : l'application ne programme pas ce rappel.
   Plus de « série en danger » : on ne menace pas quelqu'un qui a passé une bonne soirée
   ailleurs. À trois et sept jours, on parle de sa carrière, avec ses vrais chiffres. */
function rappels(se, defiFait){
  if (!Pub.natif) return;
  const sv = Save.peek();
  Pub.appel('rappels', { serie: se.total ? 1 : 0, faitAujourdhui: !!se.faitAujourdhui, defiFait,
    textes: {
      defiTitre: TR('Le défi du jour vous attend'),
      defiCorps: TR('Une saison, le même joueur pour tout le monde. Où finirez-vous au classement ?'),
      serieTitre: '', serieCorps: '',
      retourTitre: sv ? TX('{x}, #{r} mondial', { x: sv.name, r: sv.rank }) : TR('Une carrière à écrire'),
      retourCorps: sv ? TX('{a} ans, semaine {s} de la saison {y}. La suite se joue quand vous voulez.', { a: sv.age, s: sv.week, y: sv.year })
                      : TR('Un nom, un visage, et le circuit démarre. La première saison tient en quelques minutes.')
    } }, 5e3);
}
function compteAccueil(){
  const z = $('home-compte'); if (!z || !window.Compte) return;
  const dessine = k => {
    if (!Compte.connecte && !(k.google || k.apple)){ z.innerHTML = ''; return; }
    z.innerHTML = Compte.connecte
      ? `<button class="btn btn-ghost btn-compte ok" id="btn-compte">💾 ${TR('Progression sauvegardée en ligne')}</button>`
      : `<button class="btn btn-ghost btn-compte" id="btn-compte">💾 ${TR('Sauvegarder ma progression')}</button>`;
    $('btn-compte').onclick = () => compteScreen(home);
  };
  Compte.charger().then(k => {
    dessine(k);
    // À l'accueil, aucune carrière n'est chargée en mémoire : c'est le bon moment pour
    // récupérer ce qui a été joué ailleurs.
    if (Compte.connecte && Date.now() - Compte.derniereSynchro > 60e3)
      // home() ne relance pas de synchronisation : la dernière a moins d'une minute.
      Compte.synchroniser(choixCarriere).then(() => { if ($('sc-home').classList.contains('active') || $('cc-ici')) home(); }).catch(() => {});
  });
}

/* Deux carrières en cours, une ici et une sur le compte : le joueur choisit. */
function choixCarriere(ici, laBas){
  return new Promise(ok => {
    const carte = (p, id, titre) => `<div class="sec">${titre}</div><div class="panel">
        <div class="r-t">${esc(p ? p.name : '—')} ${p ? p.nation : ''}</div>
        <div class="r-s">${p ? `${p.age} ${TR('ans')} · #${p.rank} ${TR('mondial')} · ${TR('semaine')} ${p.week} · ${p.year}` : ''}</div></div>
      <button class="btn btn-ghost" id="${id}">${TR('GARDER CELLE-CI')}</button>`;
    fullScreen(`<div class="week-hero"><div class="week-when">${TR('COMPTE')}</div>
        <div class="week-what">${TR('Deux carrières en cours')}</div>
        <div class="week-why">${TR('Une carrière est en cours sur cet appareil, une autre sur votre compte. Une seule peut être gardée ; l\'autre sera remplacée.')}</div></div>
      ${carte(ici, 'cc-ici', TR('SUR CET APPAREIL'))}${carte(laBas, 'cc-la', TR('SUR VOTRE COMPTE'))}`);
    $('cc-ici').onclick = () => ok('local');
    $('cc-la').onclick = () => ok('serveur');
  });
}

const LOGO_APPLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.6 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.9-.8-3.1-.8-1.6 0-3.1.9-3.9 2.4-1.7 2.9-.4 7.200 1.200 9.500.8 1.100 1.700 2.400 3 2.400 1.200 0 1.700-.8 3.100-.8 1.500 0 1.900.8 3.100.8 1.300 0 2.100-1.200 2.900-2.300.900-1.300 1.300-2.600 1.300-2.700-.100 0-2.700-1-2.700-4.100zM14.300 5.800c.6-.8 1.100-1.900 1-3-.900 0-2.100.6-2.800 1.400-.6.7-1.100 1.800-1 2.900 1.100.1 2.100-.5 2.800-1.300z"/></svg>';
function compteScreen(retour){
  retour = retour || home;
  if (Compte.connecte){
    const f = Compte.fournisseur === 'apple' ? 'Apple' : 'Google';
    fullScreen(`<div class="week-hero"><div class="week-when">${TR('COMPTE')}</div>
        <div class="week-what">${TR('Progression sauvegardée')}</div>
        <div class="week-why">${TR('Connecté avec')} ${f}. ${TR('Votre palmarès, vos badges, votre série et votre carrière en cours sont gardés en ligne et vous suivent sur vos autres appareils.')}</div></div>
      <div class="panel"><div class="row"><span class="r-main"><span class="r-t">${TR('État')}</span></span>
        <span class="r-v" id="cp-etat">…</span></div></div>
      <button class="btn btn-primary" id="cp-sync">🔄 ${TR('SYNCHRONISER MAINTENANT')}</button>
      <button class="btn btn-ghost" id="cp-out">🚪 ${TR('SE DÉCONNECTER')}</button>
      <button class="btn btn-ghost btn-danger" id="cp-del">${TR('SUPPRIMER MON COMPTE')}</button>
      <div class="p-meta">${TR('Se déconnecter laisse votre progression sur cet appareil et sur le compte. Supprimer le compte efface ce qui est gardé en ligne ; ce qui est sur cet appareil y reste.')}</div>`, retour);
    const etat = t => { if ($('cp-etat')) $('cp-etat').textContent = t; };
    const sync = () => { etat(TR('Synchronisation…'));
      Compte.synchroniser(choixCarriere).then(() => { if (!Compte.connecte) return compteScreen(retour);
        if ($('cp-etat')) etat(TR('À jour')); else compteScreen(retour); })
        .catch(() => etat(Compte.connecte ? TR('Hors ligne') : TR('Session expirée'))); };
    $('cp-sync').onclick = sync;
    $('cp-out').onclick = () => Compte.deconnecter().then(() => compteScreen(retour));
    $('cp-del').onclick = () => {
      if (!confirm(TR('Supprimer définitivement votre compte et la progression gardée en ligne ? Cette action ne peut pas être annulée.'))) return;
      Compte.supprimer().then(() => compteScreen(retour)).catch(() => alert(TR('Suppression impossible pour le moment. Réessayez plus tard.')));
    };
    sync();
    return;
  }
  fullScreen(`<div class="week-hero"><div class="week-when">${TR('COMPTE')}</div>
      <div class="week-what">${TR('Gardez votre progression')}</div>
      <div class="week-why">${TR('Palmarès, badges, série et carrière en cours : retrouvez tout sur un autre téléphone, ou si votre navigateur efface ses données.')}</div></div>
    <div class="cp-boutons">
      <div id="cp-google" class="cp-google"></div>
      <button class="cp-apple hidden" id="cp-apple" type="button">${LOGO_APPLE}<span>${TR('Continuer avec Apple')}</span></button>
    </div>
    <div id="cp-msg" class="p-meta"></div>
    <div class="p-meta">${TR('Deux clics, aucun mot de passe. Nous ne conservons ni votre adresse e-mail, ni votre nom : seulement de quoi reconnaître votre compte. Vous pouvez le supprimer à tout moment depuis cet écran.')}
      <a href="${(window.I18N && I18N.langue && I18N.langue !== 'fr') ? 'legal-' + I18N.langue + '.html' : 'legal.html'}">${TR('En savoir plus')}</a></div>`, retour);
  const msg = t => { if ($('cp-msg')) $('cp-msg').textContent = t; };
  const fini = () => { msg(TR('Connexion réussie. Synchronisation…'));
    Compte.synchroniser(choixCarriere).catch(() => {}).then(() => compteScreen(retour)); };
  const rate = () => msg(TR('La connexion n\'a pas abouti. Réessayez.'));
  // Les deux en parallèle : un service lent ou bloqué ne retarde pas l'autre.
  const pa = Compte.boutonApple($('cp-apple'), fini, rate).catch(() => false)
    .then(a => { if (a && $('cp-apple')) $('cp-apple').classList.remove('hidden'); return a; });
  const pg = Compte.boutonGoogle($('cp-google'), fini, rate).catch(() => false);
  Promise.all([pg, pa]).then(r => { if (!r[0] && !r[1]) msg(TR('Connexion indisponible pour le moment.')); });
}

home();
Pub.interstitiel('ouverture');
