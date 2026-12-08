/* ═══════════════════════ LIGUES ENTRE AMIS ═══════════════════════
   Un classement privé : on crée une ligue, on partage son code (ou le lien
   ?ligue=CODE), et chacun voit où il se place parmi ses amis — meilleure carrière,
   carrières du mois, défi du jour. Pas de nom de ligue à taper ; les pseudos se
   signalent et se bloquent comme ailleurs (moderation.js).
   S'appuie sur game.js (fullScreen, TR, esc, Compte, Stats) au moment de l'appel. */
const Ligues = (() => {

const idJoueur = () => (window.Stats && Stats.id) || '';
const api = (route, corps) => corps
  ? fetch(route, { method:'POST', headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify(Object.assign({ joueur: idJoueur() }, corps)) }).then(r => r.json())
  : fetch(route + (route.includes('?') ? '&' : '?') + 'joueur=' + encodeURIComponent(idJoueur())).then(r => r.json());

/* Les onglets du classement, l'onglet « Entre amis » en plus. */
function onglets(actif, monScore, retour){
  const v = (typeof VUES_CLASSEMENT !== 'undefined' ? VUES_CLASSEMENT : []);
  return `<div class="cl-vues quatre">${v.map(x =>
      `<button type="button" class="cl-vue" data-vue="${x.id}">${TR(x.nom)}</button>`).join('')}
    <button type="button" class="cl-vue${actif ? ' actif' : ''}" data-vue="amis">${TR('Entre amis')}</button></div>`;
}
function brancherOnglets(monScore, retour){
  document.querySelectorAll('.cl-vue').forEach(b => b.onclick = () =>
    b.dataset.vue === 'amis' ? ecran(monScore, retour) : classementScreen(monScore, retour, b.dataset.vue));
}

const ERREURS = {
  code: 'Ce code ne correspond à aucune ligue.',
  pleine: 'Cette ligue est complète (50 joueurs).',
  limite: 'Vous avez atteint le nombre maximum de ligues.',
  joueur: 'Lancez d\'abord une partie pour avoir un profil de joueur.'
};
const erreurTxt = e => TR(ERREURS[e] || 'Action impossible pour le moment. Réessayez plus tard.');

/* ───────────── Mes ligues ───────────── */
function ecran(monScore, retour, codeInvite){
  if (window.Stats) Stats.voir('ligues');
  fullScreen(`<div class="week-hero">
      <div class="week-when">${TR('CLASSEMENT MONDIAL')}</div>
      <div class="week-what">${TR('Entre amis')}</div>
      <div class="week-why">${TR('Créez une ligue, envoyez son code à vos amis, et comparez vos carrières entre vous.')}</div></div>
    ${onglets(true, monScore, retour)}
    <div class="sec">${TR('REJOINDRE UNE LIGUE')}</div>
    <div class="lg-rejoindre"><input id="lg-code" class="champ" type="text" maxlength="6" autocomplete="off"
        placeholder="${TR('CODE')}" value="${esc(codeInvite || '')}">
      <button class="btn btn-primary" id="lg-go">${TR('REJOINDRE')}</button></div>
    <div id="lg-msg"></div>
    <button class="btn btn-ghost" id="lg-creer">+ ${TR('CRÉER UNE LIGUE')}</button>
    <div class="sec">${TR('VOS LIGUES')}</div>
    <div id="lg-liste"><div class="empty">${TR('Chargement…')}</div></div>`, retour);
  brancherOnglets(monScore, retour);
  const msg = t => { $('lg-msg').innerHTML = t ? `<div class="panel"><div class="r-s">${t}</div></div>` : ''; };
  $('lg-go').onclick = () => {
    const code = ($('lg-code').value || '').trim().toUpperCase();
    if (code.length !== 6) return msg(TR('Le code fait six caractères.'));
    api('/api/ligue/rejoindre', { code }).then(r => {
      if (r && r.ok){ if (window.Stats) Stats.evt('ligue', 'rejoindre'); ligue(code, monScore, retour); }
      else msg(erreurTxt(r && r.erreur));
    }).catch(() => msg(erreurTxt()));
  };
  $('lg-creer').onclick = () => api('/api/ligue/creer', {}).then(r => {
    if (r && r.code){ if (window.Stats) Stats.evt('ligue', 'creer'); ligue(r.code, monScore, retour, true); }
    else msg(erreurTxt(r && r.erreur));
  }).catch(() => msg(erreurTxt()));
  api('/api/ligues').then(d => {
    if (!$('lg-liste')) return;
    const l = d.ligues || [];
    $('lg-liste').innerHTML = l.length ? l.map(x => `<button type="button" class="lg-ligne" data-code="${esc(x.code)}">
        <span class="r-main"><span class="lg-code">${esc(x.code)}</span><br>
        <span class="r-s">${x.membres} ${x.membres > 1 ? TR('membres') : TR('membre')}${x.createur && !x.moiCreateur ? ' · ' + TR('créée par') + ' ' + esc(x.createur) : x.moiCreateur ? ' · ' + TR('votre ligue') : ''}</span></span>
        <span class="r-v">›</span></button>`).join('')
      : `<div class="empty">${TR('Aucune ligue pour l\'instant. Créez-en une ou rejoignez celle d\'un ami.')}</div>`;
    document.querySelectorAll('.lg-ligne').forEach(b => b.onclick = () => ligue(b.dataset.code, monScore, retour));
  }).catch(() => { if ($('lg-liste')) $('lg-liste').innerHTML = `<div class="empty">${TR('Classement indisponible.')}</div>`; });
}

/* ───────────── Une ligue ───────────── */
const VUES = [
  { id:'meilleur', nom:'Meilleures' },
  { id:'mois',     nom:'Ce mois-ci' },
  { id:'defi',     nom:'Défi du jour' }
];
function lienInvitation(code){
  const base = (typeof Share !== 'undefined' && Share.URL_JEU) || 'https://www.vamonostennis.com/';
  return base + (base.includes('?') ? '&' : '?') + 'ligue=' + code;
}
function inviter(code, bouton){
  const txt = TX('🎾 Rejoins ma ligue sur Vamonos Tennis ! Code : {c}', { c: code }) + '\n' + lienInvitation(code);
  if (window.Stats) Stats.evt('partage', 'ligue');
  if (window.Pub && Pub.natif){ Pub.appel('partager', { texte: txt }, 60e3); return; }
  if (navigator.share){ navigator.share({ text: txt }).catch(() => {}); return; }
  if (typeof Share !== 'undefined') Share.copier(txt);
  if (bouton) bouton.textContent = '✅ ' + TR('COPIÉ — collez où vous voulez');
}
function ligue(code, monScore, retour, nouvelle, vue){
  vue = vue || 'meilleur';
  const revenir = () => ecran(monScore, retour);
  fullScreen(`<div class="week-hero">
      <div class="week-when">${TR('LIGUE ENTRE AMIS')}</div>
      <div class="lg-code" style="font-size:30px">${esc(code)}</div>
      <div class="week-why" id="lg-info">${nouvelle ? TR('Votre ligue est créée. Envoyez le code à vos amis : ils le saisissent dans « Entre amis », ou ouvrent simplement le lien.') : ''}</div></div>
    <button class="btn btn-primary" id="lg-inviter">📣 ${TR('INVITER DES AMIS')}</button>
    <div class="cl-vues">${VUES.map(x => `<button type="button" class="cl-vue lg-vue${x.id === vue ? ' actif' : ''}" data-vue="${x.id}">${TR(x.nom)}</button>`).join('')}</div>
    <div id="lg-corps"><div class="empty">${TR('Chargement…')}</div></div>
    <button class="btn btn-ghost" id="lg-quitter">${TR('QUITTER LA LIGUE')}</button>`, revenir);
  $('lg-inviter').onclick = e => inviter(code, e.currentTarget);
  document.querySelectorAll('.lg-vue').forEach(b => b.onclick = () => ligue(code, monScore, retour, false, b.dataset.vue));
  $('lg-quitter').onclick = () => {
    if (!confirm(TR('Quitter cette ligue ? Vous pourrez la rejoindre à nouveau avec son code.'))) return;
    api('/api/ligue/quitter', { code }).then(revenir).catch(revenir);
  };
  const jour = new Date().toISOString().slice(0, 10);
  api('/api/ligue?code=' + encodeURIComponent(code) + '&vue=' + vue + '&jour=' + jour).then(d => {
    if (!$('lg-corps')) return;
    if (d.erreur){ $('lg-corps').innerHTML = `<div class="empty">${erreurTxt(d.erreur)}</div>`; return; }
    if (!nouvelle && $('lg-info')) $('lg-info').textContent = `${d.membres} ${d.membres > 1 ? TR('membres') : TR('membre')}`;
    let rang = 0;
    $('lg-corps').innerHTML = `<div class="panel">${Moderation.filtrer(d.top).map(r => {
      const a = r.score != null; if (a) rang++;
      const detail = !a
        ? (vue === 'defi' ? TR('pas encore joué aujourd\'hui') : vue === 'mois' ? TR('aucune carrière terminée ce mois-ci') : TR('aucune carrière terminée'))
        : vue === 'defi' ? `${esc(r.nom || '')} · #${r.best || '—'} · ${r.titres || 0} ${TR('titres')}`
        : `${esc(r.nom || '')} · #${r.best || '—'} ${TR('au mieux')} · ${r.titres || 0} ${TR('titres')}${r.chelems ? ' · ' + r.chelems + ' ' + TR('GC') : ''}`;
      return `<div class="draw-line${r.moi ? ' me' : ''}">
        <span class="dl-r">${a ? rang : '—'}</span>
        <span><b>${esc(r.pseudo || '—')}</b><br><span style="font-size:11px;color:var(--txt2)">${detail}</span></span>
        <span class="r-v">${a ? r.score : ''}${Moderation.bouton(r)}</span></div>`;
    }).join('')}</div>${Moderation.note()}
    ${vue === 'defi' ? `<button class="btn btn-ghost" id="lg-defi">🎯 ${TR('RELEVER LE DÉFI DU JOUR')}</button>` : ''}`;
    if ($('lg-defi')) $('lg-defi').onclick = () => defiScreen();
    Moderation.brancher($('lg-corps'), () => ligue(code, monScore, retour, false, vue));
  }).catch(() => { if ($('lg-corps')) $('lg-corps').innerHTML = `<div class="empty">${TR('Classement indisponible.')}</div>`; });
}

/* Un lien d'invitation (?ligue=CODE) ouvre directement l'écran pour rejoindre. */
function invitationEnAttente(){
  const m = /[?&]ligue=([A-Za-z0-9]{6})/.exec(location.search);
  if (!m || sessionStorage.getItem('vamonos_ligue_vue') === m[1]) return null;
  sessionStorage.setItem('vamonos_ligue_vue', m[1]);
  return m[1].toUpperCase();
}

return { ecran, ligue, onglets, brancherOnglets, invitationEnAttente };
})();
window.Ligues = Ligues;
