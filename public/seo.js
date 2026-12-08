/* ═══════════════════════ RÉFÉRENCEMENT ═══════════════════════
   Une page d'accueil par langue (/, /en/, /es/, /de/, /it/, /pt/), servie depuis
   index.html, qui reste le seul gabarit : le serveur y pose la langue, le titre, la
   description, les balises hreflang, les données structurées « jeu vidéo » et les
   textes d'accueil déjà traduits. Sans cela, Google ne voyait que la version
   française, la langue n'étant choisie qu'en JavaScript.
   Utilisé par serveur.js ; aucune dépendance. */
const fs = require('fs'), path = require('path'), vm = require('vm');

const SITE = 'https://www.vamonostennis.com';
const LIEN_PLAY = 'https://play.google.com/store/apps/details?id=com.vamonostennis.app';
const LANGUES = ['fr', 'en', 'es', 'de', 'it', 'pt'];
const urlDe = l => SITE + (l === 'fr' ? '/' : '/' + l + '/');

const TEXTES = {
  fr: { locale:'fr_FR',
    titre:'Vamonos Tennis — Jeu de tennis gratuit : simulateur de carrière',
    desc:'Jeu de tennis gratuit en ligne : vivez une carrière de joueur pro, de 16 ans à la retraite. 1 150 joueurs, classement mondial, matchs joués jeu par jeu, Grands Chelems. Navigateur, Android et iPhone.',
    alt:'Vamonos Tennis — jeu de tennis gratuit et simulateur de carrière' },
  en: { locale:'en_US',
    titre:'Vamonos Tennis — Free Tennis Game: Pro Career Simulator',
    desc:'Free online tennis game: live a pro player\'s career from age 16 to retirement. 1,150 players, a living world ranking, matches played game by game, Grand Slams. Browser, Android and iPhone.',
    alt:'Vamonos Tennis — free tennis game and career simulator' },
  es: { locale:'es_ES',
    titre:'Vamonos Tennis — Juego de tenis gratis: simulador de carrera',
    desc:'Juego de tenis gratis online: vive la carrera de un tenista profesional, de los 16 años a la retirada. 1150 jugadores, ranking mundial, partidos juego a juego, Grand Slams. Navegador, Android y iPhone.',
    alt:'Vamonos Tennis — juego de tenis gratis y simulador de carrera' },
  de: { locale:'de_DE',
    titre:'Vamonos Tennis — Kostenloses Tennisspiel: Karriere-Simulator',
    desc:'Kostenloses Tennisspiel online: Erlebe die Karriere eines Tennisprofis, von 16 bis zum Rücktritt. 1.150 Spieler, Weltrangliste, Matches Spiel für Spiel, Grand Slams. Browser, Android und iPhone.',
    alt:'Vamonos Tennis — kostenloses Tennisspiel und Karriere-Simulator' },
  it: { locale:'it_IT',
    titre:'Vamonos Tennis — Gioco di tennis gratis: simulatore di carriera',
    desc:'Gioco di tennis gratis online: vivi la carriera di un tennista professionista, dai 16 anni al ritiro. 1.150 giocatori, classifica mondiale, partite game per game, Slam. Browser, Android e iPhone.',
    alt:'Vamonos Tennis — gioco di tennis gratis e simulatore di carriera' },
  pt: { locale:'pt_BR',
    titre:'Vamonos Tennis — Jogo de tênis grátis: simulador de carreira',
    desc:'Jogo de tênis grátis online: viva a carreira de um tenista profissional, dos 16 anos à aposentadoria. 1.150 jogadores, ranking mundial, partidas game a game, Grand Slams. Navegador, Android e iPhone.',
    alt:'Vamonos Tennis — jogo de tênis grátis e simulador de carreira' }
};

/* Les textes d'accueil traduits viennent des dictionnaires du jeu (mêmes clés). */
function dico(dir, l){
  if (l === 'fr') return {};
  try {
    const ctx = { window:{} };
    vm.runInNewContext(fs.readFileSync(path.join(dir, 'traductions.' + l + '.js'), 'utf8'), ctx, { timeout: 2000 });
    return ctx.window.__DICO || {};
  } catch (e){ return {}; }
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function donneesStructurees(l){
  const x = TEXTES[l];
  return JSON.stringify({
    '@context':'https://schema.org', '@type':'VideoGame',
    name:'Vamonos Tennis', url:urlDe(l), description:x.desc, inLanguage:l,
    image: SITE + '/og.jpg',
    genre:['Sports', 'Simulation', 'Tennis'],
    gamePlatform:['Web browser', 'Android', 'iOS'],
    applicationCategory:'Game', operatingSystem:'Web, Android, iOS',
    playMode:'SinglePlayer',
    offers:{ '@type':'Offer', price:'0', priceCurrency:'EUR', availability:'https://schema.org/InStock' },
    publisher:{ '@type':'Organization', name:'DB CORP.', url:SITE },
    sameAs:[LIEN_PLAY]
  }).replace(/</g, '\\u003c');
}

const cache = new Map();
function page(dir, l){
  if (cache.has(l)) return cache.get(l);
  const x = TEXTES[l], D = dico(dir, l);
  let h = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const rem = (re, s) => { h = h.replace(re, () => s); };
  rem(/<html lang="[a-z]+">/, `<html lang="${l}">`);
  /* La base garde les chemins relatifs (scripts, styles, worker) valables sous /en/. Sur
     l'accueil français, les robots reçoivent le français quelle que soit leur langue. */
  rem('<head>', `<head>\n<base href="/">\n<script>window.__PAGE_LANGUE=${l === 'fr'
    ? `/bot|crawl|spider|slurp|lighthouse|facebookexternalhit/i.test(navigator.userAgent)?'fr':''` : `'${l}'`};</script>`);
  rem(/<title>[^<]*<\/title>/, `<title>${esc(x.titre)}</title>`);
  rem(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(x.desc)}">`);
  rem(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${urlDe(l)}">\n`
    + LANGUES.map(k => `<link rel="alternate" hreflang="${k}" href="${urlDe(k)}">`).join('\n')
    + `\n<link rel="alternate" hreflang="x-default" href="${urlDe('en')}">`);
  rem(/<meta property="og:locale" content="[^"]*">/, `<meta property="og:locale" content="${x.locale}">`);
  rem(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${urlDe(l)}">`);
  rem(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(x.titre)}">`);
  rem(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(x.desc)}">`);
  rem(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${esc(x.titre)}">`);
  rem(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${esc(x.desc)}">`);
  rem('</head>', `<script type="application/ld+json">${donneesStructurees(l)}</script>\n</head>`);
  h = h.replace(/(<h1 class="home-mark"><img [^>]*alt=")[^"]*"/, (t, a) => a + esc(x.alt) + '"');
  // Les textes de l'accueil, déjà dans la langue de la page (le jeu les traduirait de toute façon).
  for (const [cle, fin] of [['home.tag', '</p>'], ['home.deux', '</div>'], ['home.seo.t', '</h2>'], ['home.seo', '</div>']]){
    if (!D[cle]) continue;
    const debut = `data-tr="${cle}">`, i = h.indexOf(debut);
    if (i < 0) continue;
    const j = h.indexOf(fin, i + debut.length);
    h = h.slice(0, i + debut.length) + D[cle] + h.slice(j);
  }
  cache.set(l, h);
  return h;
}

function sitemap(){
  const alt = LANGUES.map(k => `    <xhtml:link rel="alternate" hreflang="${k}" href="${urlDe(k)}"/>`).join('\n')
    + `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${urlDe('en')}"/>`;
  const legal = l => SITE + '/' + (l === 'fr' ? 'legal.html' : 'legal-' + l + '.html');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${LANGUES.map(l => `  <url>\n    <loc>${urlDe(l)}</loc>\n${alt}\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>`).join('\n')}
${LANGUES.map(l => `  <url>\n    <loc>${legal(l)}</loc>\n    <changefreq>yearly</changefreq>\n    <priority>0.2</priority>\n  </url>`).join('\n')}
</urlset>
`;
}

const ROBOTS = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/

Sitemap: ${SITE}/sitemap.xml
`;

/* Renvoie true si la requête a été servie. */
function servir(req, res, url, dir){
  if (url === '/robots.txt'){
    res.writeHead(200, { 'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':'public, max-age=3600' });
    res.end(ROBOTS); return true;
  }
  if (url === '/sitemap.xml'){
    res.writeHead(200, { 'Content-Type':'application/xml; charset=utf-8', 'Cache-Control':'public, max-age=3600' });
    res.end(sitemap()); return true;
  }
  const m = /^\/(en|es|de|it|pt)(\/|\/index\.html)?$/.exec(url);
  if (m && !m[2]){ res.writeHead(301, { Location: '/' + m[1] + '/' }); res.end(); return true; }
  const l = m ? m[1] : (url === '/' || url === '' || url === '/index.html') ? 'fr' : null;
  if (!l) return false;
  let html;
  try { html = page(dir, l); } catch (e){ return false; }
  res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-cache', 'Content-Language': l });
  res.end(html);
  return true;
}

module.exports = { servir, page, sitemap, LANGUES };
