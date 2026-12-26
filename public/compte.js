/* ═══════════════════════ COMPTE ═══════════════════════
   Facultatif. On joue sans, et tout reste alors dans le navigateur comme avant.
   Avec, la progression — palmarès, badges, série, carrière en cours — est gardée
   en ligne et suit le joueur d'un appareil à l'autre.

   Connexion par Google ou Apple uniquement : deux clics, aucun mot de passe.
   Leurs scripts ne sont chargés qu'au moment où le joueur ouvre l'écran de
   connexion, jamais à l'arrivée sur le site.

   Même règle que la télémétrie : ce module ne doit jamais empêcher de jouer.
   Hors ligne ou serveur en panne, tout échoue en silence et le jeu continue. */
const Compte = (() => {

const CLE = 'vamonos_session', CLE_F = 'vamonos_compte_f', CLE_ID = 'vamonos_compte_id';
const CLE_SAVE = 'matchpoint_save_v1', CLE_MAJ = 'vamonos_save_maj', CLE_ENV = 'vamonos_save_env';
const ACTIF = location.protocol === 'http:' || location.protocol === 'https:';

const lire = k => { try { return localStorage.getItem(k); } catch (e){ return null; } };
const ecrire = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e){ return false; } };
const oter = k => { try { localStorage.removeItem(k); } catch (e){} };
const objet = (k, d) => { try { return JSON.parse(lire(k) || 'null') || d; } catch (e){ return d; } };

let session = lire(CLE) || '';
let config = null, attenteConfig = null;
let dernierEnvoi = 0, enCours = null, derniereSynchro = 0, dernierProfil = '';

function poste(route, corps){
  return fetch(route, { method:'POST', headers:{ 'Content-Type':'application/json' },
                        body: JSON.stringify(Object.assign({ session }, corps || {})) })
    .then(r => r.json().then(j => { if (r.status === 401 && route !== '/api/connexion') oublier(); if (!r.ok) throw new Error(j.detail || j.erreur || 'erreur'); return j; }));
}
function oublier(){ session = ''; oter(CLE); oter(CLE_F); oter(CLE_ID); oter(CLE_ENV); }

/* Quels boutons proposer : le serveur le dit, selon ce qui est configuré. */
function charger(){
  if (config) return Promise.resolve(config);
  if (!ACTIF) return Promise.resolve(config = { google:'', apple:'' });
  if (!attenteConfig)
    attenteConfig = fetch('/api/config').then(r => r.json())
      .then(c => (config = { google: c.google || '', apple: c.apple || '' }))
      .catch(() => { attenteConfig = null; return { google:'', apple:'' }; });
  return attenteConfig;
}
const script = src => new Promise((ok, ko) => {
  const s = document.createElement('script');
  s.src = src; s.async = true; s.onload = ok; s.onerror = () => ko(new Error('script'));
  document.head.appendChild(s);
});

/* ───────────── Connexion ───────────── */
function connecter(fournisseur, jeton){
  return poste('/api/connexion', { fournisseur, jeton, joueur: (window.Stats && Stats.id) || '' }).then(r => {
    // Passer d'un compte à un autre (Apple vers Google, pour l'application Android) : l'état commun
    // retenu était celui de l'ancien. Le garder ferait remplacer la carrière d'ici par celle, vide, du nouveau.
    if (lire(CLE_ID) && r.compte && lire(CLE_ID) !== r.compte) oter(CLE_ENV);
    session = r.session; ecrire(CLE, session); ecrire(CLE_F, r.fournisseur); if (r.compte) ecrire(CLE_ID, r.compte);
    if (window.Stats) Stats.evt('compte', (r.nouveau ? 'creation:' : 'connexion:') + r.fournisseur);
    return r;
  });
}
/* Dans l'application, la connexion passe par le téléphone lui-même (Google refuse
   de s'afficher dans une page embarquée) : l'application rend le jeton signé. */
const natif = () => !!(window.ReactNativeWebView && window.Pub && Pub.natif);
const parAppli = (nom, fini, rate) => Pub.appel('connexion', { fournisseur: nom }, 300e3)
  .then(r => (r && r.ok && r.jeton) ? connecter(nom, r.jeton).then(fini, rate) : ((r && r.annule) ? null : rate()));
const LOGO_G = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.600-.2-2.300H12v4.500h6.500c-.3 1.500-1.100 2.700-2.400 3.600v3h3.900c2.200-2.100 3.500-5.200 3.500-8.800z"/><path fill="#34A853" d="M12 24c3.200 0 6-1.100 8-2.900l-3.900-3c-1.100.7-2.500 1.200-4.100 1.200-3.100 0-5.800-2.100-6.700-5H1.300v3.100C3.300 21.300 7.300 24 12 24z"/><path fill="#FBBC05" d="M5.300 14.300c-.2-.7-.4-1.500-.4-2.300s.1-1.600.4-2.300V6.600H1.300C.5 8.200 0 10 0 12s.5 3.800 1.300 5.400l4-3.100z"/><path fill="#EA4335" d="M12 4.800c1.800 0 3.300.6 4.600 1.800l3.400-3.400C17.900 1.200 15.200 0 12 0 7.300 0 3.300 2.700 1.300 6.600l4 3.100c.9-2.900 3.600-4.900 6.700-4.900z"/></svg>';

/* Sur le site, le bouton Google est dessiné par Google lui-même : c'est la règle de leur service. */
function boutonGoogle(el, fini, rate){
  return charger().then(c => {
    if (!c.google) return false;
    if (natif()){
      if ((window.__NATIF || {}).google === false) return false;
      el.innerHTML = '<button type="button" class="cp-apple cp-g">' + LOGO_G + '<span>' + (window.TR ? TR('Continuer avec Google') : 'Continuer avec Google') + '</span></button>';
      el.firstChild.onclick = () => parAppli('google', fini, rate);
      return true;
    }
    return script('https://accounts.google.com/gsi/client').then(() => {
      google.accounts.id.initialize({ client_id: c.google, auto_select: false, ux_mode: 'popup',
        callback: r => connecter('google', r.credential).then(fini, rate) });
      google.accounts.id.renderButton(el, { theme:'filled_black', size:'large', shape:'pill', text:'continue_with',
        logo_alignment:'left', width: Math.min(340, el.clientWidth || 320), locale: window.__LANGUE || 'fr' });
      return true;
    });
  });
}
function boutonApple(el, fini, rate){
  return charger().then(c => {
    if (!c.apple) return false;
    if (natif()){
      // « Se connecter avec Apple » n'existe en natif que sur iPhone.
      if ((window.__NATIF || {}).plateforme !== 'ios' || (window.__NATIF || {}).apple === false) return false;
      el.onclick = () => parAppli('apple', fini, rate);
      return true;
    }
    const reg = { fr:'fr_FR', es:'es_ES', en:'en_US' }[window.__LANGUE] || 'fr_FR';
    return script('https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/' + reg + '/appleid.auth.js').then(() => {
      // Aucune information demandée (ni nom, ni e-mail) : seulement l'identité.
      AppleID.auth.init({ clientId: c.apple, scope: '', redirectURI: location.origin + '/', usePopup: true });
      el.onclick = () => AppleID.auth.signIn()
        .then(r => connecter('apple', r.authorization.id_token)).then(fini, e => { if (!e || e.error !== 'popup_closed_by_user') rate(e); });
      return true;
    });
  });
}
function deconnecter(){
  const p = session ? poste('/api/compte/deconnexion').catch(() => {}) : Promise.resolve();
  return p.then(oublier);
}
function supprimer(){ return poste('/api/compte/supprimer').then(oublier); }

/* ───────────── Profil : palmarès, badges, série ─────────────
   Fusion, jamais écrasement : ce qui a été gagné sur un appareil s'ajoute à ce
   qui l'a été sur l'autre. */
const cleCarriere = p => p.id || [p.name, p.score, p.age, p.best].join('|');
function fusion(a, b){
  a = a || {}; b = b || {};
  const badges = (a.badges || []).slice();
  (b.badges || []).forEach(x => { if (!badges.includes(x)) badges.push(x); });
  const vus = new Set(), pantheon = [];
  (a.pantheon || []).concat(b.pantheon || []).forEach(p => {
    if (!p) return; const k = cleCarriere(p);
    if (!vus.has(k)){ vus.add(k); pantheon.push(p); }
  });
  pantheon.sort((x, y) => (y.quand || 0) - (x.quand || 0));
  pantheon.length = Math.min(pantheon.length, 100);
  const sa = a.serie || {}, sb = b.serie || {};
  const s = String(sa.dernier || '') > String(sb.dernier || '') ? sa
          : String(sb.dernier || '') > String(sa.dernier || '') ? sb
          : ((sa.n || 0) >= (sb.n || 0) ? sa : sb);
  const serie = { dernier: s.dernier || '', n: s.n || 0, record: Math.max(sa.record || 0, sb.record || 0, s.n || 0),
                  total: Math.max(sa.total || 0, sb.total || 0, sa.record || 0, sb.record || 0) };
  // Les événements déjà lus, triés : les deux appareils arrivent à la même liste.
  const lus = [...new Set((a.vus || []).concat(b.vus || []))].sort();
  return { v: 1, badges, pantheon, serie, vus: lus, pseudo: a.pseudo || b.pseudo || '' };
}
function profilLocal(){
  const o = objet('matchpoint_v2', {});
  return { v: 1, badges: o.badges || [], pantheon: o.pantheon || [], vus: o.vus || [],
           serie: objet('vamonos_serie', {}), pseudo: lire('vamonos_pseudo') || '' };
}
function poserProfil(p){
  const o = objet('matchpoint_v2', {});
  o.badges = p.badges; o.pantheon = p.pantheon; if (p.vus) o.vus = p.vus;
  ecrire('matchpoint_v2', JSON.stringify(o));
  if (p.serie && p.serie.dernier) ecrire('vamonos_serie', JSON.stringify(p.serie));
  if (p.pseudo && !lire('vamonos_pseudo')){ ecrire('vamonos_pseudo', p.pseudo); if (window.Stats) Stats.bonjour(p.pseudo); }
}

/* ───────────── Carrière en cours ─────────────
   Trop lourde pour voyager telle quelle (jusqu'à 800 ko) : elle part compressée.
   La plus récente des deux gagne ; si les deux côtés ont avancé chacun de leur
   côté, on demande au joueur laquelle garder. */
const majLocale = () => Number(lire(CLE_MAJ)) || 0;
const sale = () => !!session && String(majLocale()) !== (lire(CLE_ENV) || '');
const compresse = txt => new Response(new Blob([txt]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
const peutCompresser = typeof CompressionStream === 'function';

function pousser(){
  if (!session || !peutCompresser) return Promise.resolve(false);
  const maj = majLocale() || Date.now(), txt = lire(CLE_SAVE);
  if (!majLocale()) ecrire(CLE_MAJ, String(maj));
  dernierEnvoi = Date.now();
  return (txt ? compresse(txt) : Promise.resolve(new Blob([])))
    .then(b => fetch('/api/compte/sauvegarde?maj=' + maj, { method:'POST', body: b,
      headers:{ 'Content-Type':'application/octet-stream', 'Authorization':'Bearer ' + session } }))
    .then(r => { if (r.status === 401) oublier(); if (!r.ok) throw new Error('envoi'); ecrire(CLE_ENV, String(maj)); return true; });
}
function telecharger(){
  return fetch('/api/compte/sauvegarde', { headers:{ 'Authorization':'Bearer ' + session }, cache:'no-store' })
    .then(r => { if (!r.ok) throw new Error('lecture'); return r.text(); })
    .then(txt => { const d = JSON.parse(txt); return d && d.vide ? null : txt; });
}
function tirer(txt, maj){
  if (txt){
    let d = null; try { d = JSON.parse(txt); } catch (e){}
    // Une sauvegarde d'une autre version du jeu ne remplace pas celle qui marche ici.
    if (!d || d.v !== Save.VERSION) return false;
    if (!ecrire(CLE_SAVE, txt)) return false;
  } else oter(CLE_SAVE);
  ecrire(CLE_MAJ, String(maj)); ecrire(CLE_ENV, String(maj));
  return true;
}

/* La synchronisation complète. `choisir(locale, distante)` n'est appelée qu'en
   cas de vrai conflit et rend une promesse de 'local' ou 'serveur'. */
function synchroniser(choisir){
  if (!session || !ACTIF) return Promise.resolve(null);
  if (enCours) return enCours;
  enCours = poste('/api/compte').then(d => {
    if (d.compte) ecrire(CLE_ID, d.compte);
    // 1. le profil
    const local = profilLocal(), uni = fusion(local, d.profil);
    const txt = JSON.stringify(uni);
    if (txt !== JSON.stringify(local)) poserProfil(uni);
    dernierProfil = JSON.stringify(profilLocal());
    const p1 = txt !== JSON.stringify(d.profil) ? poste('/api/compte/profil', { profil: uni }) : Promise.resolve();
    // 2. la carrière en cours
    //    `env` est le dernier état commun aux deux côtés : qui s'en est écarté depuis ?
    const sMaj = d.sauvegardeMaj || 0, lMaj = majLocale(), env = Number(lire(CLE_ENV)) || 0;
    const ici = !!lire(CLE_SAVE), laBas = !!d.sauvegardeIci;
    const bougeIci = lMaj !== env, bougeLaBas = sMaj !== env;
    const prendre = () => telecharger().then(dist => tirer(dist, sMaj));
    let p2 = Promise.resolve();
    if (!peutCompresser || sMaj === lMaj){ if (sMaj === lMaj && sMaj) ecrire(CLE_ENV, String(sMaj)); }
    else if (bougeIci && !bougeLaBas) p2 = pousser();
    else if (bougeLaBas && !bougeIci) p2 = prendre();
    else if (ici && laBas){
      // Deux carrières différentes : le joueur tranche. Sans écran pour demander, on attend.
      if (choisir) p2 = telecharger().then(dist => choisir(Save.peek(), Save.peek(dist)).then(c =>
        c === 'local' ? (ecrire(CLE_MAJ, String(Date.now())), pousser()) : tirer(dist, sMaj)));
    }
    else p2 = (ici || lMaj > sMaj) ? pousser() : prendre();
    return Promise.all([p1, p2]).then(() => { derniereSynchro = Date.now(); return { fournisseur: d.fournisseur }; });
  }).finally(() => { enCours = null; });
  return enCours;
}

/* En cours de partie : on envoie la carrière de temps en temps, et quand le
   joueur quitte l'onglet. Jamais plus d'une fois toutes les 90 secondes. */
function veille(force){
  if (!session || !ACTIF || enCours) return;
  if (sale() && (force || Date.now() - dernierEnvoi > 90e3)) pousser().catch(() => {});
  if (dernierProfil && JSON.stringify(profilLocal()) !== dernierProfil){
    dernierProfil = JSON.stringify(profilLocal());
    poste('/api/compte/profil', { profil: profilLocal() }).catch(() => {});
  }
}
if (ACTIF){
  setInterval(veille, 20e3);
  document.addEventListener('visibilitychange', () => { if (document.hidden) veille(true); });
}

return {
  charger, connecter, boutonGoogle, boutonApple, deconnecter, supprimer, synchroniser, veille, fusion,
  get connecte(){ return !!session; },
  get fournisseur(){ return lire(CLE_F) || ''; },
  /* Dans un classement, « moi » : l'appareil, ou le compte s'il y en a un. */
  estMoi(j){ return !!j && (j === ((window.Stats && Stats.id) || '') || (!!session && j === lire(CLE_ID))); },
  get derniereSynchro(){ return derniereSynchro; },
  get enAttente(){ return sale(); }
};
})();
window.Compte = Compte;
