/* ═══════════════════════ DU SITE VERS L'APPLICATION ═══════════════════════
   Sur téléphone, on joue dans l'application : le grand bouton vert de l'accueil mène à la
   boutique, et il n'y a pas de bouton pour jouer dans le navigateur. Seul celui qui a déjà une
   carrière dans son navigateur garde « Reprendre » : il la perdrait. Sur tablette, où
   l'application n'est pas faite pour l'écran, le navigateur reste proposé juste en dessous.

   Quatre choses, sur le site seulement :
   - le bouton principal de l'accueil, vers la boutique du téléphone ;
   - un rappel après une défaite ou en fin de saison : une fois par jour au plus, et
     le fermer suffit à ne plus le voir de la journée ;
   - « emporter sa carrière » : la sauvegarder sur un compte avant d'aller à la boutique ;
   - le comptage : combien voient ces boutons, combien les touchent (type « appli »).
   Et une dans l'application : retrouver la carrière commencée sur le site. */
const Appli = (() => {

const PLAY = 'https://play.google.com/store/apps/details?id=com.vamonostennis.app';
const APPLE = 'https://apps.apple.com/app/id6844173767';

const ua = navigator.userAgent || '';
const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = !ios && /Android/i.test(ua);
const os = ios ? 'ios' : android ? 'android' : 'autre';
const tablette = ios ? !/iPhone|iPod/.test(ua) : android && !/Mobile/i.test(ua);
const boutique = ios ? 'App Store' : 'Google Play';
/* Sur le site, avec un téléphone ou une tablette. Le mode test des publicités se fait
   passer pour l'application : on n'y propose donc rien. */
const proposer = () => !Pub.actif && (ios || android);
/* Au téléphone, « Commencer » et « Jouer dans le navigateur » disparaissent (classe « tel »,
   posée dès l'en-tête de la page pour que le bouton n'apparaisse pas un instant). */
const telephone = () => proposer() && !tablette;

/* Google Play garde la trace du bouton d'où vient l'installation (Play Console,
   « Acquisition ») : le lien ne porte que le nom de l'écran, rien sur le joueur. */
function lien(lieu, versApple){
  if (versApple === undefined ? ios : versApple) return APPLE;
  return PLAY + '&referrer=' + encodeURIComponent('utm_source=site&utm_medium=bouton&utm_campaign=' + lieu);
}

const lire = k => { try { return localStorage.getItem(k); } catch (e){ return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); } catch (e){} };
const jour = () => new Date().toLocaleDateString('sv');

/* ───────────── Comptage ─────────────
   vu : une fois par écran et par visite ; clic : bouton touché ; boutique : parti vers la
   boutique ; navigateur : a préféré jouer sur le site. */
const dejaVu = {};
function note(quoi, lieu){ try { if (window.Stats) Stats.evt('appli', quoi + ':' + lieu + ':' + os, quoi !== 'vu'); } catch (e){} }
function vu(lieu){ if (!dejaVu[lieu]){ dejaVu[lieu] = 1; note('vu', lieu); } }

/* ───────────── Emporter sa carrière ───────────── */
let config = null;
Compte.charger().then(c => { config = c; if (Pub.natif) accueil(); }).catch(() => {});
/* L'application Android ne connaît que Google : « Se connecter avec Apple » n'y existe pas. */
const appleIci = () => !android;
const fournisseurs = () => !!config && !!(config.google || (config.apple && appleIci()));
const compteUtile = () => Compte.connecte && (appleIci() || Compte.fournisseur !== 'apple');
function aEmporter(){
  if (Save.peek()) return true;
  try { return ((JSON.parse(lire('matchpoint_v2') || '{}').pantheon) || []).length > 0; } catch (e){ return false; }
}

/* Avant la boutique : la carrière part sur le compte du joueur, et on lui dit comment
   la retrouver dans l'application. Il peut toujours s'en passer. */
function emporter(lieu, retour){
  autosave(true);
  const page = (I18N.langue !== 'fr') ? 'legal-' + I18N.langue + '.html' : 'legal.html';
  const fermer = () => (retour || home)();
  if (!compteUtile()){
    fullScreen(`<div class="week-hero"><div class="week-when">${TR("L'APPLI")}</div>
        <div class="week-what">${TR('Emportez votre carrière')}</div>
        <div class="week-why">${TR("Sauvegardez-la ici, puis retrouvez-la dans l'appli avec le même compte.")}</div></div>
      <div class="cp-boutons">
        <div id="ap-google" class="cp-google"></div>
        <button class="cp-apple hidden" id="ap-apple" type="button">${LOGO_APPLE}<span>${TR('Continuer avec Apple')}</span></button>
      </div>
      <div id="ap-msg" class="p-meta"></div>
      <div class="p-meta">${TR('Deux clics, aucun mot de passe. Nous ne conservons ni votre adresse e-mail, ni votre nom.')}
        <a href="${page}">${TR('En savoir plus')}</a></div>
      <a class="btn btn-ghost store-lien" style="margin-top:18px" href="${lien(lieu)}" data-boutique="${lieu}" id="ap-sans">${TR('Continuer sans ma carrière')}</a>`, fermer);
    const msg = t => { if ($('ap-msg')) $('ap-msg').textContent = t; };
    const fini = () => { note('sauve', lieu); synchro(retour).then(r => emporter(lieu, r.retour)); };
    const rate = () => msg(TR('La connexion n\'a pas abouti. Réessayez.'));
    const pa = appleIci()
      ? Compte.boutonApple($('ap-apple'), fini, rate).catch(() => false)
          .then(ok => { if (ok && $('ap-apple')) $('ap-apple').classList.remove('hidden'); return ok; })
      : Promise.resolve(false);
    const pg = Compte.boutonGoogle($('ap-google'), fini, rate).catch(() => false);
    Promise.all([pg, pa]).then(r => { if (!r[0] && !r[1]) msg(TR('Connexion indisponible pour le moment.')); });
    return;
  }
  const f = Compte.fournisseur === 'apple' ? 'Apple' : 'Google';
  fullScreen(`<div class="week-hero"><div class="week-when">${TR("L'APPLI")}</div>
      <div class="week-what">${TR('Votre carrière est prête')}</div>
      <div class="week-why">${TX('Dans l\'appli, touchez « Retrouver ma carrière » et connectez-vous avec {f}.', { f })}</div></div>
    <div class="panel"><div class="row"><span class="r-main"><span class="r-t">${TR('État')}</span></span>
      <span class="r-v" id="ap-etat">…</span></div></div>
    <a class="btn btn-primary store-lien" href="${lien(lieu)}" data-boutique="${lieu}" id="ap-go">${TR("TÉLÉCHARGER L'APPLI")}</a>`, fermer);
  const etat = t => { if ($('ap-etat')) $('ap-etat').textContent = t; };
  etat(TR('Synchronisation…'));
  synchro(retour).then(r => {
    if (!Compte.connecte || $('cc-ici')) return emporter(lieu, r.retour);   // session expirée, ou choix entre deux carrières
    if (!$('ap-etat')) return;                                              // le joueur est déjà parti ailleurs
    if (r.retour !== retour) $('fb').onclick = home;
    etat(r.ok ? TR('À jour') : TR('Hors ligne'));
  });
}
/* Synchronise, et rend l'écran où revenir : si la carrière d'un autre appareil a pris la
   place de celle-ci, la partie en mémoire est périmée et ne doit plus rien enregistrer. */
function synchro(retour){
  autosave(true);
  const avant = lire('matchpoint_save_v1');
  return Compte.synchroniser(choixCarriere).then(() => true, () => false).then(ok => {
    ok = ok && !(Save.peek() && Compte.enAttente);
    if (lire('matchpoint_save_v1') === avant) return { ok, retour };
    G.c = null; G.match = null;
    return { ok, retour: home };
  });
}

/* ───────────── Le rappel, et le bouton de l'accueil ───────────── */
function carte(lieu, titre, detail){
  return `<a class="appli-carte" href="${lien(lieu)}" data-appli="${lieu}">
      <img src="icone.png" alt="" width="44" height="44">
      <span class="appli-t"><b>${titre}</b><span>${detail}</span></span>
      <span class="appli-b">${TR('Télécharger')} · ${boutique}</span></a>`;
}
function accueil(){
  const z = $('home-appli'); if (!z) return;
  document.documentElement.classList.toggle('tel', telephone());
  document.documentElement.classList.toggle('neuf', nouveau());
  $('btn-deja').onclick = dejaJoue;
  if (Pub.actif){ z.innerHTML = dansAppli(); brancherAppli(); return; }
  if (!proposer()){ z.innerHTML = ''; return; }
  const suite = aEmporter(), bs = $('btn-start');
  z.innerHTML = `<a class="btn btn-primary store-lien appli-jouer" href="${lien('accueil')}" data-appli="accueil">
      <span class="store-ico" aria-hidden="true">📱</span>
      <span>${suite ? TR("Continuez dans l'appli") : tablette ? TR("Jouez dans l'appli") : TR('JOUER SUR LE TÉLÉPHONE')}
        <small>${TR('Télécharger gratuitement')} · ${boutique}</small></span></a>
    <p class="appli-sous">${suite
      ? TR('Votre carrière vous suit, avec des coups de pouce en plus : rejouer une défaite, doubler une séance.')
      : TR('Avec des coups de pouce en plus : rejouer une défaite, doubler une séance.')}</p>`;
  /* L'appli d'abord, puis la partie en cours, puis le jeu dans le navigateur. */
  bs.parentNode.insertBefore(z, bs); bs.parentNode.insertBefore($('btn-continue'), bs);
  bs.classList.remove('btn-primary'); bs.classList.add('btn-ghost');
  bs.dataset.tr = Save.peek() ? 'COMMENCER UNE CARRIÈRE' : 'JOUER DANS LE NAVIGATEUR';
  bs.textContent = TR(bs.dataset.tr);
  vu('accueil');
}

/* ───────────── Une première visite ─────────────
   Celui qui n'a encore rien joué ne voit que l'essentiel : une phrase, le bouton pour jouer et
   « J'ai déjà une carrière ». Les badges, le palmarès ou le défi du jour ne lui servent à rien
   encore. Qui est nouveau se décide dans l'en-tête de la page (window.__NOUVEAU). */
const nouveau = () => !Pub.actif && !!window.__NOUVEAU && window.__NOUVEAU();
function dejaJoue(){
  fullScreen(`<div class="week-hero"><div class="week-when">${TR('Retrouver ma carrière')}</div>
      <div class="week-why" style="margin-top:8px">${TR('Vous avez déjà joué sur un autre téléphone ou un autre navigateur ?')}</div></div>
    <button class="btn btn-ghost hidden" id="rt-compte" style="margin-top:14px">💾 ${TR('AVEC MON COMPTE')}</button>
    <button class="btn btn-ghost" id="rt-fichier" style="margin-top:14px">📂 ${TR('REPRENDRE DEPUIS UN FICHIER')}</button>`, home);
  $('rt-compte').onclick = () => compteScreen(dejaJoue);
  $('rt-fichier').onclick = importerCarriere;
  Compte.charger().then(k => { if ($('rt-compte') && (k.google || k.apple)){
    $('rt-compte').classList.remove('hidden'); $('rt-fichier').style.marginTop = '0'; } }).catch(() => {});
}

/* Dans l'application : retrouver la carrière commencée sur le site. */
function dansAppli(){
  const n = window.__NATIF || {};
  const connexion = !!config && ((config.google && n.google !== false)
    || (config.apple && n.plateforme === 'ios' && n.apple !== false));
  return Pub.natif && connexion && !Compte.connecte && !aEmporter()
      ? `<button class="btn btn-ghost btn-compte" id="btn-retrouver">📱 ${TR('Retrouver ma carrière')}</button>` : '';
}
function brancherAppli(){
  const b = $('btn-retrouver');
  if (b) b.onclick = () => { note('retrouver', 'appli'); compteScreen(home); };
}

/* ───────────── Le rappel en cours de partie ─────────────
   Une fois par jour, tous écrans confondus. `ref` est l'objet qui l'a déclenché (le match
   ou la saison) : l'écran peut être redessiné sans que le rappel disparaisse. */
const CLE = 'vamonos_appli_rappel';
let ref = null, retourRappel = null;
const TEXTES = {
  defaite: () => [TR("Dans l'appli, une défaite peut se rejouer"), TR('Et d\'autres coups de pouce vous y attendent.')],
  saison:  () => [TR("Continuez votre carrière dans l'appli"), TR('Elle vous suit, avec des coups de pouce en plus.')]
};
function rappel(lieu, objet, retour){
  if (!proposer() || !objet) return '';
  if (ref !== objet){
    if (lire(CLE) === jour()) return '';
    ecrire(CLE, jour()); ref = objet;
  }
  retourRappel = retour;
  vu(lieu);
  const [titre, detail] = TEXTES[lieu]();
  return `<div class="appli-rappel">${carte(lieu, titre, detail)}
    <button type="button" class="appli-x" data-appli-fermer="${lieu}" aria-label="${TR('Fermer')}">×</button></div>`;
}

/* ───────────── Les gestes ─────────────
   Un seul écouteur : ces boutons sont redessinés sans arrêt. */
document.addEventListener('click', e => {
  const x = e.target.closest && e.target.closest('[data-appli-fermer]');
  if (x){ note('ferme', x.dataset.appliFermer); ref = null; x.closest('.appli-rappel').remove(); return; }
  const b = e.target.closest && e.target.closest('[data-boutique]');
  if (b){
    note('boutique', b.dataset.boutique);
    // La carrière continue dans l'application : cet onglet ne doit plus l'enregistrer par-dessus.
    if (b.id === 'ap-go'){ autosave(true); G.c = null; G.match = null; if ($('fb')) $('fb').onclick = home; }
    return;
  }
  if (proposer() && e.target.closest && e.target.closest('#btn-start, #btn-continue')) note('navigateur', 'accueil');
  const a = e.target.closest && e.target.closest('[data-appli]');
  if (!a) return;
  const lieu = a.dataset.appli;
  note('clic', lieu);
  if (aEmporter() && (compteUtile() || fournisseurs())){
    e.preventDefault();
    emporter(lieu, a.closest('.appli-rappel') ? retourRappel : home);
  } else note('boutique', lieu);
});

return { accueil, rappel, lien, vu, get mobile(){ return ios || android; }, get ios(){ return ios; }, get config(){ return config; } };
})();
window.Appli = Appli;
