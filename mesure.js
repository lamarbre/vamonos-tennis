/* ═══════════════════ AUCUN COOKIE DE MESURE ═══════════════════
   Le site n'utilise plus Google Analytics (26 décembre 2026). Il dépose des cookies : il lui
   faut l'accord du visiteur, donc un bandeau, et ce bandeau ne doit plus s'afficher. Sans
   bandeau, pas d'Analytics : ne jamais le remettre sans la question (CNIL).
   L'ancienne version est dans l'historique : git show f193e19:mesure.js

   Les visites et les parties restent comptées par suivi.js, sans cookie (page /admin).

   Ici, on efface seulement ce qui restait chez ceux qui avaient accepté. */
(() => {
try { localStorage.removeItem('vamonos_mesure'); } catch (e){}
const domaine = location.hostname.split('.').slice(-2).join('.');
for (const c of document.cookie.split(';')){
  const nom = c.split('=')[0].trim();
  if (!/^_ga(_|$)/.test(nom)) continue;
  for (const d of ['', '; domain=.' + domaine])
    document.cookie = nom + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
}
})();
