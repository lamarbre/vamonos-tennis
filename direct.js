/* ═══════════════════════ LE MATCH EN DIRECT (PixiJS) ═══════════════════════
   Le court vu comme à la télévision, en perspective, et les points joués sous
   vos yeux. Rien n'est inventé : chaque point rejoue ce que le moteur (match.js)
   a déjà tiré — qui sert, de quel côté, la longueur de l'échange, et comment il
   se termine (ace, double faute, coup gagnant, faute directe ou provoquée).

   PixiJS (vendor/pixi.min.js, licence MIT) n'est chargé qu'à l'entrée sur un
   court, pour ne rien coûter au démarrage. S'il ne se charge pas, ou si le
   téléphone demande moins d'animations, le jeu garde l'affichage d'avant. */
const Direct = (() => {

let chargement = null, app = null, hote = null, scene = null, matchCourant = null;
let file = [], enCours = null, finFile = null, vitesse = 1;
let actif = true;
try { actif = localStorage.getItem('vamonos_direct') !== '0'; } catch (e){}
const calme = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

/* ───────────── Chargement de PixiJS ───────────── */
function charger(){
  if (window.PIXI) return Promise.resolve(true);
  if (chargement) return chargement;
  chargement = new Promise(res => {
    const s = document.createElement('script');
    s.src = 'vendor/pixi.min.js?v=1';
    s.onload = () => res(!!window.PIXI);
    s.onerror = () => res(false);
    document.head.appendChild(s);
  });
  return chargement;
}
const pret = () => !!(actif && !calme() && app && scene);

/* ───────────── Géométrie du court (en mètres) ─────────────
   X : en travers, 0 au centre. Y : en longueur, 0 sur la ligne de fond proche,
   23,77 sur la ligne de fond lointaine. Z : la hauteur. */
const LONG = 23.77, FILET = LONG / 2, DOUBLE = 5.485, SIMPLE = 4.115, SERVICE = 6.40;
let W = 360, H = 230, F = 1, HY = 0;
const CAM_RECUL = 13, CAM_HAUT = 10;
function cadrer(w){
  W = w; H = Math.round(Math.min(320, Math.max(190, w * 0.64)));
  F = 0.80 * W * CAM_RECUL / (2 * DOUBLE + 1.2);           // la largeur du court remplit l'écran au premier plan
  HY = 0.93 * H - CAM_HAUT * F / CAM_RECUL;                 // la ligne de fond proche tout en bas
}
function P(X, Y, Z){
  const z = Y + CAM_RECUL;
  return { x: W / 2 + X * F / z, y: HY + (CAM_HAUT - (Z || 0)) * F / z, s: F / z };
}

const COUL = {
  clay:  { court:0xC8653B, autour:0xA9532F, lignes:0xF4EDE4 },
  hard:  { court:0x2F6DC4, autour:0x2E7E55, lignes:0xF2F6FA },
  grass: { court:0x4E9A4F, autour:0x3F8544, lignes:0xF4F8F2 }
};
const hex = s => parseInt(String(s || '#EAF2F7').slice(1), 16);

/* ───────────── Le décor ───────────── */
function dessinerCourt(surf){
  const c = COUL[surf] || COUL.hard;
  const g = new PIXI.Graphics();
  // Gradins et foule, au fond : quelques centaines de points de couleur.
  g.rect(0, 0, W, H).fill(0x0D1922);
  const fond = P(0, LONG + 7).y;
  g.rect(0, 0, W, fond).fill(0x132532);
  const pal = [0xE8433A, 0xF5D76E, 0xEAF2F7, 0x2E7BE6, 0x43A65A, 0xA855F7, 0x1F2937, 0xF97316];
  let graine = 7;
  const alea = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
  for (let r = 0; r < 5; r++){
    const y = fond - 6 - r * 7;
    for (let x = 4 + (r % 2) * 4; x < W; x += 8) g.circle(x + alea() * 2, y, 2.2).fill({ color: pal[Math.floor(alea() * pal.length)], alpha: 0.55 });
  }
  // L'aire de jeu, puis le court.
  const quad = (x1, y1, x2, y2, col) => {
    const a = P(x1, y1), b = P(x2, y1), d = P(x2, y2), e = P(x1, y2);
    g.poly([a.x, a.y, b.x, b.y, d.x, d.y, e.x, e.y]).fill(col);
  };
  quad(-DOUBLE - 4, -5.5, DOUBLE + 4, LONG + 6, c.autour);
  quad(-DOUBLE, 0, DOUBLE, LONG, c.court);
  const ligne = (x1, y1, x2, y2) => { const a = P(x1, y1), b = P(x2, y2);
    g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: Math.max(1, 0.06 * (a.s + b.s) / 2), color: c.lignes, alpha: 0.95 }); };
  ligne(-DOUBLE, 0, DOUBLE, 0); ligne(-DOUBLE, LONG, DOUBLE, LONG);
  ligne(-DOUBLE, 0, -DOUBLE, LONG); ligne(DOUBLE, 0, DOUBLE, LONG);
  ligne(-SIMPLE, 0, -SIMPLE, LONG); ligne(SIMPLE, 0, SIMPLE, LONG);
  ligne(-SIMPLE, FILET - SERVICE, SIMPLE, FILET - SERVICE); ligne(-SIMPLE, FILET + SERVICE, SIMPLE, FILET + SERVICE);
  ligne(0, FILET - SERVICE, 0, FILET + SERVICE);
  ligne(0, 0, 0, 0.25); ligne(0, LONG, 0, LONG - 0.25);
  return g;
}
function dessinerFilet(){
  const g = new PIXI.Graphics();
  const a = P(-DOUBLE - 0.9, FILET), b = P(DOUBLE + 0.9, FILET);
  const ah = P(-DOUBLE - 0.9, FILET, 1.07), bh = P(DOUBLE + 0.9, FILET, 1.07), mh = P(0, FILET, 0.914);
  g.poly([a.x, a.y, b.x, b.y, bh.x, bh.y, mh.x, mh.y, ah.x, ah.y]).fill({ color: 0x0B0F12, alpha: 0.55 });
  g.moveTo(ah.x, ah.y).lineTo(mh.x, mh.y).lineTo(bh.x, bh.y).stroke({ width: 2, color: 0xFFFFFF });
  g.moveTo(a.x, a.y).lineTo(ah.x, ah.y).stroke({ width: 2.5, color: 0x9AA5B1 });
  g.moveTo(b.x, b.y).lineTo(bh.x, bh.y).stroke({ width: 2.5, color: 0x9AA5B1 });
  return g;
}

/* ───────────── Les joueurs ─────────────
   Dessinés une fois à une taille de référence (1 unité = 1 cm environ), puis mis
   à l'échelle selon leur distance. On voit le dos du joueur proche, le visage du
   joueur lointain. Mêmes peau, cheveux et tenue que sur leur portrait. */
function fabriquerJoueur(look, deDos, gaucher){
  const ct = new PIXI.Container();
  const peau = hex(PEAUX[look.p] || PEAUX[0]), ch = hex(CHEVEUX[look.t] || CHEVEUX[0]);
  const tenue = hex(TENUES[look.m] || TENUES[0]);
  // Les pieds sont en y = 0 ; 185 unités = 1,85 m.
  const corps = new PIXI.Graphics();
  corps.roundRect(-13, -96, 10, 92, 4).fill(peau); corps.roundRect(3, -96, 10, 92, 4).fill(peau);    // jambes
  corps.rect(-13, -22, 10, 14).fill(0xF2F2F2); corps.rect(3, -22, 10, 14).fill(0xF2F2F2);              // chaussettes
  corps.roundRect(-16, -7, 14, 7, 3).fill(0xFFFFFF); corps.roundRect(2, -7, 14, 7, 3).fill(0xFFFFFF);  // chaussures
  corps.roundRect(-16, -114, 32, 28, 6).fill(0x1E293B);                                                 // short
  corps.roundRect(-18, -152, 36, 44, 10).fill(tenue);                                                   // maillot
  corps.roundRect(-26, -148, 9, 36, 4).fill(peau); corps.roundRect(17, -148, 9, 36, 4).fill(peau);    // bras
  corps.roundRect(-5, -158, 10, 8, 3).fill(peau);                                                       // cou
  corps.circle(0, -168, 13).fill(peau);                                                                 // tête
  if (deDos) corps.circle(0, -170, 13.5).fill(ch);
  else {
    corps.ellipse(0, -177, 13.5, 7.5).fill(ch);
    corps.circle(-4.5, -168, 1.8).fill(0x1B1B1B); corps.circle(4.5, -168, 1.8).fill(0x1B1B1B);
  }
  if (look.b >= 0) corps.rect(-13, -178, 26, 4).fill(hex(BANDEAUX[look.b]));
  ct.addChild(corps);
  const raq = new PIXI.Container();
  const rg = new PIXI.Graphics();
  rg.moveTo(0, 0).lineTo(0, -26).stroke({ width: 4, color: 0x222222 });
  rg.ellipse(0, -42, 11, 15).stroke({ width: 3.5, color: 0xE8E8E8 });
  raq.addChild(rg);
  const main = (gaucher ? -1 : 1) * (deDos ? 1 : -1);    // la main de frappe, vue de la caméra
  raq.position.set(21 * main, -116);
  raq.rotation = 0.5 * main;
  raq._repos = raq.rotation; raq._main = main;
  ct.addChild(raq);
  ct._raq = raq;
  const ombre = new PIXI.Graphics();
  ombre.ellipse(0, 0, 26, 7).fill({ color: 0x000000, alpha: 0.28 });
  return { ct, ombre, raq, X: 0, Y: 0, el: 0 };
}
function placerJoueur(j){
  const p = P(j.X, j.Y);
  const s = p.s / 100 * 1.45;                   // 1,85 m, grossi pour rester lisible sur un téléphone
  j.ct.position.set(p.x, p.y - (j.saut || 0) * p.s);
  j.ct.scale.set(s);
  j.ombre.position.set(p.x, p.y); j.ombre.scale.set(s);
  j.ct.zIndex = Math.round(1000 - j.Y * 10);
}

/* ───────────── La balle ───────────── */
function fabriquerBalle(){
  const b = new PIXI.Graphics(); b.circle(0, 0, 6).fill(0xDDF24A); b.circle(-1.5, -1.5, 2).fill({ color: 0xFFFFFF, alpha: 0.6 });
  const o = new PIXI.Graphics(); o.ellipse(0, 0, 6, 2.5).fill({ color: 0x000000, alpha: 0.35 });
  return { g: b, ombre: o, X: 0, Y: 0, Z: 1, vis: false };
}
function placerBalle(b){
  const p = P(b.X, b.Y, b.Z), q = P(b.X, b.Y, 0);
  const s = Math.max(0.42, p.s * 0.018);          // une balle réelle serait invisible : on la grossit un peu
  b.g.position.set(p.x, p.y); b.g.scale.set(s); b.g.visible = b.vis;
  b.ombre.position.set(q.x, q.y); b.ombre.scale.set(s); b.ombre.visible = b.vis && b.Z < 6;
  b.g.zIndex = Math.round(1000 - b.Y * 10) + 1;
}

/* ───────────── Mise en place ───────────── */
function monter(conteneur, m){
  if (!actif || calme()) return Promise.resolve(false);
  return charger().then(async ok => {
    if (!ok || !conteneur.isConnected) return false;
    if (app && hote === conteneur && matchCourant === m) return true;
    demonter();
    hote = conteneur; matchCourant = m;
    cadrer(Math.max(280, Math.min(640, conteneur.clientWidth || 360)));
    const a = new PIXI.Application();
    try {
      await a.init({ width: W, height: H, antialias: true, backgroundAlpha: 0,
                     resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true });
    } catch (e){ return false; }
    if (hote !== conteneur){ a.destroy(true); return false; }
    app = a;
    conteneur.querySelectorAll('canvas').forEach(c => c.remove());
    conteneur.prepend(app.canvas);
    app.canvas.style.width = '100%'; app.canvas.style.height = 'auto'; app.canvas.style.display = 'block';
    // Le court ne se touche pas : le doigt doit pouvoir faire défiler la page par-dessus.
    app.stage.eventMode = 'none';
    try { app.renderer.events.autoPreventDefault = false; } catch (e){}
    app.canvas.style.touchAction = 'pan-y';
    const racine = new PIXI.Container();
    const sol = new PIXI.Container(), ombres = new PIXI.Container(), monde = new PIXI.Container();
    monde.sortableChildren = true;
    racine.addChild(sol, ombres, monde);
    sol.addChild(dessinerCourt(m.surface));
    const filet = dessinerFilet(); filet.zIndex = Math.round(1000 - FILET * 10); monde.addChild(filet);
    const j = [0, 1].map(i => {
      const lk = typeof lookPour === 'function' ? lookPour(m.p[i]) : { p:0, c:0, t:0, b:-1, m:0 };
      const gaucher = i === 0 ? lk.main === 'G' : m.p[i].hand === 'G';
      const o = fabriquerJoueur(lk, i === 0, gaucher);
      ombres.addChild(o.ombre); monde.addChild(o.ct);
      return o;
    });
    const balle = fabriquerBalle(); ombres.addChild(balle.ombre); monde.addChild(balle.g);
    app.stage.addChild(racine);
    scene = { j, balle, monde, t: 0 };
    positionsRepos(m.server, ptsCote(m));
    app.ticker.add(tic);
    majScore(m);
    return true;
  });
}
function demonter(){
  file = []; enCours = null;
  const f = finFile; finFile = null;
  if (app){ try { app.ticker.remove(tic); app.destroy(true, { children: true }); } catch (e){} }
  app = null; scene = null; hote = null; matchCourant = null;
  if (f) f();
}
const ptsCote = m => m.tb ? (m.tb.pts[0] + m.tb.pts[1]) % 2 : (m.pt[0] + m.pt[1]) % 2;

/* Le serveur se place à droite de la marque centrale au premier point (côté
   égalité), à gauche au suivant. « Sa » droite : celle du joueur, pas de la caméra. */
const baseY = i => i === 0 ? -0.6 : LONG + 0.6;
const sensX = i => i === 0 ? 1 : -1;
function positionsRepos(srv, cote){
  if (!scene) return;
  const [a, b] = scene.j;
  const xs = (cote === 0 ? 1 : -1) * 0.8 * sensX(srv);
  const s = scene.j[srv], r = scene.j[1 - srv];
  s.X = xs; s.Y = baseY(srv);
  r.X = -xs * 3.2; r.Y = srv === 0 ? LONG + 0.9 : -0.9;
  a.saut = b.saut = 0;
  scene.balle.vis = true; scene.balle.X = s.X + 0.35 * sensX(srv); scene.balle.Y = s.Y; scene.balle.Z = 1;
  [a, b].forEach(placerJoueur); placerBalle(scene.balle);
}

/* ───────────── Le moteur d'animation ─────────────
   Une file d'actions { d (secondes), maj(t), debut(), fin() } jouées l'une après
   l'autre, à la vitesse demandée. */
function tic(tk){
  if (!scene) return;
  scene.t += tk.deltaMS / 1000;
  let dt = tk.deltaMS / 1000 * vitesse;
  while (dt > 0 && (enCours || file.length)){
    if (!enCours){ enCours = file.shift(); enCours.t = 0; if (enCours.debut) enCours.debut(); }
    const reste = enCours.d - enCours.t, pas = Math.min(reste, dt);
    enCours.t += pas; dt -= pas;
    if (enCours.maj) enCours.maj(enCours.d ? Math.min(1, enCours.t / enCours.d) : 1);
    if (enCours.t >= enCours.d - 1e-6){ const a = enCours; enCours = null; if (a.fin) a.fin(); }
  }
  if (!enCours && !file.length && finFile){ const f = finFile; finFile = null; f(); }
  // Au repos, la raquette revient doucement et les joueurs respirent.
  scene.j.forEach((j, i) => {
    j.raq.rotation += (j.raq._repos - j.raq.rotation) * 0.12;
    j.ct.skew.x = Math.sin(scene.t * 2.2 + i) * 0.015;
  });
}
const lisse = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const hasard = (a, b) => a + Math.random() * (b - a);

/* Un déplacement. La cible peut être une fonction : elle est alors calculée au
   moment où le déplacement commence, depuis la position réelle du joueur. */
function deplacer(j, X, Y){
  let x0, y0, x1, y1;
  return { debut(){ x0 = j.X; y0 = j.Y; x1 = typeof X === 'function' ? X() : X; y1 = typeof Y === 'function' ? Y() : Y; },
           maj(t){ const k = lisse(t); j.X = lerp(x0, x1, k); j.Y = lerp(y0, y1, k); placerJoueur(j); } };
}
function frappe(j){
  j.raq.rotation = j.raq._repos - 1.9 * j.raq._main;
  if (typeof Son !== 'undefined') Son.jouer('frappe');
}
/* Un vol de balle : de A à B, avec un sommet. Les déplacements simultanés des
   joueurs sont passés dans `aussi`. */
function vol(A, B, d, sommet, aussi){
  const b = scene.balle;
  let ini = null;
  return { d,
    debut(){ ini = (aussi || []).map(x => { if (x.debut) x.debut(); return x; }); b.vis = true; },
    maj(t){
      b.X = lerp(A.X, B.X, t); b.Y = lerp(A.Y, B.Y, t);
      b.Z = lerp(A.Z, B.Z, t) + 4 * (sommet - Math.max(A.Z, B.Z) * 0.5) * t * (1 - t);
      placerBalle(b);
      ini.forEach(x => x.maj && x.maj(t));
    }
  };
}
const attendre = (d, f) => ({ d, fin: f });

/* ───────────── Un point ───────────── */
const LIB = {
  ace: 'ACE', df: 'DOUBLE FAUTE', winner: 'COUP GAGNANT', ue: 'FAUTE DIRECTE', forced: 'FAUTE PROVOQUÉE', rally: 'POINT'
};
function annonce(texte, bon){
  if (!hote) return;
  let el = hote.querySelector('.dr-pop');
  if (!el){ el = document.createElement('div'); el.className = 'dr-pop'; hote.appendChild(el); }
  el.textContent = texte; el.className = 'dr-pop ' + (bon ? 'ok' : 'ko');
  void el.offsetWidth; el.classList.add('vu');
}
function cible(vers, profond){
  // Une zone de rebond chez `vers` : profonde en fond de court, plus courte sinon.
  const y = vers === 0 ? hasard(0.8, profond ? 4.2 : 7) : LONG - hasard(0.8, profond ? 4.2 : 7);
  return { X: hasard(-3.6, 3.6), Y: y, Z: 0 };
}
function contact(vers, rebond){
  // Là où le joueur reprend la balle après le rebond, un peu plus loin.
  const dy = vers === 0 ? -2.2 : 2.2;
  return { X: rebond.X * 1.12, Y: Math.max(-2.5, Math.min(LONG + 2.5, rebond.Y + dy)), Z: 0.95 };
}
function construirePoint(e, m){
  const A = [];
  const J = scene.j;
  const srv = e.srv, rcv = 1 - srv;
  A.push({ d: 0.01, debut(){ positionsRepos(srv, e.cote); } });
  // La place du serveur ne dépend que du côté : on la connaît d'avance.
  const xs = ((e.cote === 0 ? 1 : -1) * 0.8 + 0.25) * sensX(srv), ys = baseY(srv);
  const lancer = () => vol({ X: xs, Y: ys, Z: 1 }, { X: xs, Y: ys, Z: 2.9 }, 0.42, 3.1);
  const haut = { X: xs, Y: ys, Z: 2.9 };
  const boite = () => {
    // Le carré de service en diagonale, chez le relanceur.
    const sgn = (e.cote === 0 ? -1 : 1) * sensX(srv);
    const y = srv === 0 ? hasard(FILET + 3.6, FILET + SERVICE - 0.3) : hasard(FILET - SERVICE + 0.3, FILET - 3.6);
    return { X: sgn * hasard(0.5, SIMPLE - 0.4), Y: y, Z: 0 };
  };
  const auFond = (v, X) => ({ X, Y: v === 0 ? -4.5 : LONG + 4.5, Z: 0.8 });
  const tape = j => ({ d: 0.01, debut(){ frappe(j); } });
  A.push(lancer());

  if (e.kind === 'df'){
    for (let k = 0; k < 2; k++){
      const N = { X: hasard(-1, 1), Y: FILET + (srv === 0 ? -0.15 : 0.15), Z: hasard(0.25, 0.7) };
      A.push(tape(J[srv]), vol(haut, N, 0.36, 2.9), vol(N, { X: N.X, Y: N.Y, Z: 0 }, 0.18, N.Z));
      if (k === 0) A.push(attendre(0.45), lancer());
    }
  } else if (e.kind === 'ace'){
    const B = boite(), r = J[rcv];
    A.push(tape(J[srv]), vol(haut, B, 0.46, 2.9, [deplacer(r, () => lerp(r.X, B.X * 1.3, 0.45), () => r.Y)]));
    A.push(vol(B, auFond(rcv, B.X * 1.6), 0.45, 1.3));
  } else {
    // Échange. Le dernier coup est le coup gagnant du vainqueur, ou la faute du perdant.
    const dernier = e.fin === 'winner' ? e.w : 1 - e.w;
    let n = Math.max(1, Math.min(e.len || 3, e.big ? 9 : 6));
    const frappeur = k => (k % 2 === 1) ? srv : rcv;        // coup k (1 = service)
    if (frappeur(n) !== dernier) n++;
    let pos = haut;
    for (let k = 1; k <= n; k++){
      const h = frappeur(k), v = 1 - h, jh = J[h], jv = J[v];
      const final = k === n;
      A.push(tape(jh));
      if (final && e.fin !== 'winner'){
        // La faute : dans le filet, ou dehors (long ou large).
        const r = Math.random();
        const C = r < 0.5 ? { X: pos.X * 0.6, Y: FILET + (h === 0 ? -0.1 : 0.1), Z: hasard(0.3, 0.8) }
                : r < 0.8 ? { X: hasard(-3, 3), Y: v === 0 ? hasard(-1.6, -0.4) : LONG + hasard(0.4, 1.6), Z: 0 }
                : { X: (Math.random() < 0.5 ? -1 : 1) * hasard(SIMPLE + 0.4, DOUBLE + 0.8), Y: v === 0 ? hasard(2, 8) : LONG - hasard(2, 8), Z: 0 };
        A.push(vol(pos, C, k === 1 ? 0.4 : 0.55, r < 0.5 ? Math.max(1.2, pos.Z) : 2.3));
        if (r < 0.5) A.push(vol(C, { X: C.X, Y: C.Y, Z: 0 }, 0.16, C.Z));
        break;
      }
      const B = k === 1 ? boite() : cible(v, true);
      const C = contact(v, B);
      const atteint = !(final && e.fin === 'winner');
      const dvol = k === 1 ? 0.5 : (final ? 0.48 : hasard(0.62, 0.8));
      const bouge = [deplacer(jv,
        atteint ? C.X - 0.45 * jv.raq._main * sensX(v) : () => lerp(jv.X, C.X, 0.45),
        atteint ? C.Y : () => jv.Y)];
      if (k > 1) bouge.push(deplacer(jh, () => jh.X * 0.35, baseY(h)));
      A.push(vol(pos, B, dvol, k === 1 ? 2.9 : hasard(1.7, 2.4), bouge));
      pos = atteint ? C : auFond(v, B.X * 1.4);
      A.push(vol(B, pos, atteint ? 0.3 : 0.42, 1.2));
    }
  }
  // Fin du point : l'annonce, le vainqueur lève la raquette, le score.
  const gagnant = J[e.w];
  A.push({ d: 0.55,
    debut(){ annonce(TR(LIB[e.kind === 'rally' ? e.fin : e.kind] || 'POINT'), e.w === 0);
             if (e.w === 0 && e.big && typeof Son !== 'undefined') Son.jouer('gagne');
             if (e.w === 1 && e.big && typeof Son !== 'undefined') Son.jouer('perdu'); },
    maj(t){ gagnant.saut = Math.sin(t * Math.PI) * 0.35; placerJoueur(gagnant); },
    fin(){ gagnant.saut = 0; placerJoueur(gagnant); if (e.score) majScoreDe(e.score, m); } });
  A.push(attendre(e.big ? 0.6 : 0.3));
  return A;
}

/* ───────────── Le score incrusté ───────────── */
function majScoreDe(sc, m){
  if (!hote) return;
  let el = hote.querySelector('.dr-score');
  if (!el){ el = document.createElement('div'); el.className = 'dr-score'; hote.appendChild(el); }
  const nom = p => esc(String(p.name).split(' ').slice(-1)[0]).slice(0, 12);
  const ligne = i => `<div class="dr-l"><span class="dr-n">${nom(m.p[i])}</span>${
    sc.sets.map(s => `<b>${s[i]}</b>`).join('')}${sc.over ? '' : `<b class="dr-g">${sc.g[i]}</b>`}</div>`;
  el.innerHTML = ligne(1) + ligne(0) + (sc.pts ? `<div class="dr-p">${esc(sc.pts)}</div>` : '');
}
function majScore(m){
  majScoreDe({ sets: m.sets.map(s => s.g), g: m.g, pts: m.over ? '' : MatchEngine.pointLabel(m), over: m.over }, m);
}

/* ───────────── Jouer une suite de points ─────────────
   `fini` est appelé à la fin, ou tout de suite si l'on passe. */
function jouer(points, m, opt, fini){
  opt = opt || {};
  if (!pret() || !points.length){ if (scene) majScore(m); fini && fini(); return; }
  vitesse = opt.vitesse || 1;
  file = []; enCours = null;
  points.forEach(e => { file.push(...construirePoint(e, m)); });
  finFile = () => { majScore(m); fini && fini(); };
}
function passer(){
  if (!scene) return;
  file = []; enCours = null;
  if (matchCourant) positionsRepos(matchCourant.server, ptsCote(matchCourant));
  const f = finFile; finFile = null; if (f) f();
}
function rafraichir(m){
  if (!pret() || matchCourant !== m || enCours || file.length) return;
  positionsRepos(m.server, ptsCote(m)); majScore(m);
}
function basculer(){
  actif = !actif;
  try { localStorage.setItem('vamonos_direct', actif ? '1' : '0'); } catch (e){}
  if (!actif) demonter();
  return actif;
}

return { charger, monter, demonter, jouer, passer, rafraichir, basculer, pret,
         get actif(){ return actif; }, get anime(){ return !!(enCours || file.length); } };
})();
window.Direct = Direct;
