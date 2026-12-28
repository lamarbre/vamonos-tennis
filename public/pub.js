/* ═══════════════════════ PUBLICITÉ ET ACHAT ═══════════════════════
   Le jeu ne sait pas afficher une publicité : c'est l'application (iOS, Android)
   qui le fait, avec Unity LevelPlay. Ce module décide QUAND en demander une et attend la
   réponse. Sur le site web, rien ne s'affiche : pas de pub, pas de bonus, pas
   d'achat — le jeu reste exactement ce qu'il était.

   Trois choses :
   - l'interstitiel, obligatoire : demandé à l'ouverture, au lancement d'une partie et à
     la fin d'une saison. L'application a le dernier mot (LIEUX, dans son src/pubs.ts) :
     depuis la 1.1.0, rien à l'ouverture, et sur Android seulement en fin de saison. Jamais pendant un match, jamais deux à moins de deux
     minutes d'écart, et aucun tant que le joueur n'a pas lancé sa première partie ;
   - la vidéo récompensée, facultative : le joueur la demande en échange d'un
     coup de pouce, six fois par jour au plus ;
   - l'achat « sans pub » : plus d'interstitiel, et les coups de pouce sans vidéo.

   Dialogue avec l'application : le jeu envoie { type, id, … } par
   ReactNativeWebView.postMessage ; l'application répond en appelant
   VamonosNatif.retour(id, { ok }). Pour essayer sans application :
   ajouter ?pubtest=1 à l'adresse (fausses publicités de quelques secondes). */
const Pub = (() => {

const lire = k => { try { return localStorage.getItem(k); } catch (e){ return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch (e){} };
const dit = fr => (window.TR ? TR(fr) : fr);

const natif = !!(window.ReactNativeWebView && window.ReactNativeWebView.postMessage);
if (/[?&]pubtest=1/.test(location.search)) ecrire('vamonos_pub_test', '1');
if (/[?&]pubtest=0/.test(location.search)) ecrire('vamonos_pub_test', '0');
const test = !natif && lire('vamonos_pub_test') === '1';
const actif = natif || test;

const PLAFOND = 6, ECART = 120e3, PRIX = '5,99 €';
// L'application connaît l'achat avant même le chargement de la page (window.__NATIF).
let sansPub = lire('vamonos_sanspub') === '1' || !!(window.__NATIF && window.__NATIF.sansPub);
let prix = PRIX, dernier = 0, enCours = false;

/* ───────────── Dialogue avec l'application ───────────── */
const attente = new Map(); let suite = 0;
function appel(type, donnees, delai){
  return new Promise(ok => {
    const id = 'p' + (++suite) + Date.now().toString(36);
    // Une application qui ne répond pas ne doit jamais figer le jeu.
    const garde = setTimeout(() => { attente.delete(id); ok({ ok:false, muet:true }); }, delai || 120e3);
    attente.set(id, r => { clearTimeout(garde); ok(r || { ok:false }); });
    try { window.ReactNativeWebView.postMessage(JSON.stringify(Object.assign({ type, id }, donnees || {}))); }
    catch (e){ clearTimeout(garde); attente.delete(id); ok({ ok:false }); }
  });
}
window.VamonosNatif = {
  retour(id, r){ const f = attente.get(id); if (f){ attente.delete(id); f(r); } },
  sansPub(v){ sansPub = !!v; ecrire('vamonos_sanspub', v ? '1' : '0'); if (sansPub) banniere(''); },
  prix(p){ if (p) prix = String(p); }
};

/* ───────────── Fausse publicité (mode test) ───────────── */
function fausse(titre, secondes, recompense){
  return new Promise(ok => {
    const d = document.createElement('div'); d.className = 'pub-test'; d.setAttribute('data-brut', '');
    let n = secondes;
    const dessine = () => { d.innerHTML = `<div class="pub-test-b"><div class="pub-test-t">${titre}</div>
        <div class="pub-test-n">${n > 0 ? n : '✓'}</div>
        <div class="pub-test-s">Mode test — dans l'application, une vraie publicité s'affiche ici.</div>
        <button type="button" class="btn ${n > 0 ? 'btn-ghost' : 'btn-primary'}" id="pub-x">${n > 0 && recompense ? 'Fermer (pas de bonus)' : n > 0 ? '…' : 'Fermer'}</button></div>`;
      const x = d.querySelector('#pub-x');
      x.disabled = n > 0 && !recompense;
      x.onclick = () => { clearInterval(h); d.remove(); ok({ ok: n <= 0 }); }; };
    const h = setInterval(() => { n--; dessine(); if (n <= 0) clearInterval(h); }, 1000);
    dessine(); document.body.appendChild(d);
  });
}
const note = (quoi, lieu) => { try { if (window.Stats) Stats.evt('pub', quoi + ':' + lieu); } catch (e){} };

/* ───────────── Interstitiel (obligatoire) ─────────────
   Rend toujours la main : une publicité absente ou en panne ne bloque rien. */
function interstitiel(lieu){
  if (!actif || sansPub || enCours) return Promise.resolve(false);
  // Rien avant la première partie lancée : la première impression du jeu est sans pub.
  if (lire('vamonos_pub_pret') !== '1'){
    if (lieu === 'partie') ecrire('vamonos_pub_pret', '1');
    return Promise.resolve(false);
  }
  if (Date.now() - dernier < ECART) return Promise.resolve(false);
  enCours = true;
  const p = natif ? appel('pub', { format:'interstitiel', lieu }, 90e3) : fausse('PUBLICITÉ', 3, false);
  return p.then(r => {
    enCours = false;
    /* Seule une publicité vraiment montrée (ou sans nouvelles : dans le doute) fait attendre la
       suivante. La demande refusée à l'ouverture bloquait celle de la partie, juste après. */
    if (r && (r.ok || r.muet)) dernier = Date.now();
    if (!r || !r.ok) return false;
    note('interstitiel', lieu);
    return true;
  });
}

/* ───────────── Vidéo récompensée (facultative) ───────────── */
const jour = () => new Date().toLocaleDateString('sv');
function compteur(){
  let o = null; try { o = JSON.parse(lire('vamonos_bonus') || 'null'); } catch (e){}
  return o && o.jour === jour() ? o : { jour: jour(), n: 0 };
}
const restant = () => Math.max(0, PLAFOND - compteur().n);
const peutRecompense = () => actif && !enCours && restant() > 0;
/* Un mot en bas de l'écran : sans lui, un bouton sans vidéo à montrer semblait en panne. */
let motH = null;
function mot(texte, detail, duree){
  let d = document.getElementById('pub-mot');
  if (!texte){ clearTimeout(motH); if (d) d.classList.remove('vu'); return; }
  if (!d){ d = document.createElement('div'); d.id = 'pub-mot'; d.setAttribute('role', 'status'); document.body.appendChild(d); }
  clearTimeout(motH);
  d.textContent = texte;
  if (detail){ const s = document.createElement('small'); s.textContent = detail; d.appendChild(s); }
  void d.offsetWidth; d.classList.add('vu');
  if (duree) motH = setTimeout(() => d.classList.remove('vu'), duree);
}
/* Rend true si le joueur a gagné son bonus. */
function recompense(lieu){
  if (!peutRecompense()) return Promise.resolve(false);
  const gagne = () => { const o = compteur(); o.n++; ecrire('vamonos_bonus', JSON.stringify(o)); note('bonus', lieu); return true; };
  if (sansPub) return Promise.resolve(gagne());
  enCours = true;
  const p = natif ? appel('pub', { format:'recompense', lieu }, 180e3) : fausse('VIDÉO BONUS', 5, true);
  const debut = Date.now();
  // Pas tout de suite : une vidéo déjà prête s'ouvre sans que ce mot ait le temps d'apparaître.
  const patience = natif ? setTimeout(() => mot(dit("Recherche d'une vidéo…"), '', 12e3), 600) : null;
  return p.then(r => {
    enCours = false; clearTimeout(patience); mot('');
    // Une vidéo vue repousse d'autant le prochain interstitiel.
    if (r && r.ok){ dernier = Date.now(); return gagne(); }
    /* L'application dit pourquoi depuis la 1.1.0 (« fermee » : quittée avant la fin). Les versions
       précédentes ne disent rien : une réponse rapide veut dire qu'aucune vidéo ne s'est ouverte. */
    const raison = r && r.raison;
    if (raison ? raison !== 'fermee' : natif && Date.now() - debut < 9e3){
      mot(dit('Aucune vidéo disponible pour le moment. Réessayez dans quelques minutes.'), raison || '', 5e3);
      note('sans-video', raison || 'inconnu');
    }
    return false;
  });
}

/* ───────────── Bannière (discrète) ─────────────
   Un bandeau en haut de l'écran, seulement sur l'accueil et les onglets de la carrière :
   jamais pendant un match, un tournoi, un événement ou la création du joueur, et pas
   avant la première partie. L'application l'affiche au-dessus du jeu, loin des boutons. */
const ECRANS_BANNIERE = ['sc-home', 'sc-career'];
let banniereEtat = null;
function banniere(ecran){
  const v = actif && !sansPub && lire('vamonos_pub_pret') === '1' && ECRANS_BANNIERE.includes(ecran);
  if (v === banniereEtat) return;
  banniereEtat = v;
  if (natif){ appel('banniere', { visible: v }, 3e3); return; }
  // Mode test : un faux bandeau, pour juger de la place qu'il prend.
  let b = document.getElementById('pub-banniere-test');
  if (v && !b){
    b = document.createElement('div'); b.id = 'pub-banniere-test'; b.setAttribute('data-brut', '');
    b.textContent = 'PUBLICITÉ — bannière (mode test)';
    document.body.appendChild(b);
  }
  if (b) b.style.display = v ? '' : 'none';
  document.body.classList.toggle('avec-banniere', v);
}

/* ───────────── Demande d'avis sur la boutique ─────────────
   Seulement dans l'application, à un moment heureux (dès le premier titre, devant la coupe ;
   une belle carrière), au plus trois fois et jamais deux fois en 45 jours. Apple et Google
   limitent eux-mêmes l'affichage ; on évite simplement de gaspiller ces occasions sur un
   mauvais moment : une demande qui tomberait pendant une publicité n'est ni faite ni comptée. */
let avisPrevu = false;
function avis(){
  if (!natif || avisPrevu) return;
  let o = null; try { o = JSON.parse(lire('vamonos_avis') || 'null'); } catch (e){}
  o = o || { n: 0, t: 0 };
  if (o.n >= 3 || Date.now() - o.t < 45 * 864e5) return;
  avisPrevu = true;
  setTimeout(() => {                                // après l'animation de l'écran
    avisPrevu = false;
    if (enCours) return;
    ecrire('vamonos_avis', JSON.stringify({ n: o.n + 1, t: Date.now() }));
    appel('avis', {}, 5e3);
  }, 1500);
}

/* ───────────── Achat « sans pub » ───────────── */
function acheter(){
  if (!actif || sansPub) return Promise.resolve(sansPub);
  const p = natif ? appel('achat', { produit:'sans_pub' }, 600e3)
                  : Promise.resolve({ ok: confirm('Mode test : simuler l\'achat « sans pub » ?') });
  return p.then(r => { if (r && r.ok){ window.VamonosNatif.sansPub(true); note('achat', 'sans_pub'); } return sansPub; });
}
function restaurer(){
  if (!natif) return Promise.resolve(sansPub);
  return appel('restaurer', {}, 60e3).then(r => { if (r && r.ok) window.VamonosNatif.sansPub(true); return sansPub; });
}
if (natif) appel('pret', {}, 5e3);   // l'application répond en appelant sansPub() et prix()

/* Revenir sur son choix de consentement publicitaire (exigé par le RGPD et par Google). */
function confidentialite(){ return natif ? appel('confidentialite', {}, 300e3) : Promise.resolve({ ok:false }); }

return { appel, avis, banniere, confidentialite, interstitiel, recompense, peutRecompense, acheter, restaurer,
  get actif(){ return actif; }, get test(){ return test; }, get natif(){ return natif; },
  get sansPub(){ return sansPub; }, get restant(){ return restant(); }, get prix(){ return prix; }, PLAFOND };
})();
window.Pub = Pub;
