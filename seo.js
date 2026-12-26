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
const LIEN_APPSTORE = 'https://apps.apple.com/app/id6844173767';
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
    sameAs:[LIEN_PLAY, LIEN_APPSTORE]
  }).replace(/</g, '\\u003c');
}

/* ───────────── Pages de contenu : atterrissage par expression, guides, FAQ ─────────────
   contenu/<langue>.json : { ui, pages: { id: { slug, title, description, h1, nav, intro, sections, faq } } }.
   Les mêmes ids d'une langue à l'autre relient les traductions (hreflang). */
const ORDRE = ['manager', 'simulateur', 'gratuit', 'numero1', 'style', 'corps', 'rythme', 'faq'];
const GUIDES = ['numero1', 'style', 'corps', 'rythme'];
let contenus = null;
function contenu(dir){
  if (contenus) return contenus;
  contenus = {};
  for (const l of LANGUES){
    try { contenus[l] = JSON.parse(fs.readFileSync(path.join(dir, 'contenu', l + '.json'), 'utf8')); } catch (e){}
  }
  return contenus;
}
const urlPage = (l, p) => SITE + '/' + l + '/' + p.slug + '/';
const txt = h => String(h || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

function pageContenu(dir, l, id){
  const C = contenu(dir), c = C[l], p = c && c.pages[id];
  if (!p) return null;
  const ui = c.ui || {};
  const autres = LANGUES.filter(k => C[k] && C[k].pages[id]);
  const accueil = urlDe(l);
  const ld = [{
    '@context':'https://schema.org', '@type': GUIDES.includes(id) ? 'Article' : 'WebPage',
    headline: p.h1, name: p.title, description: p.description, inLanguage: l, url: urlPage(l, p),
    image: SITE + '/og.jpg', publisher:{ '@type':'Organization', name:'DB CORP.', url:SITE },
    about:{ '@type':'VideoGame', name:'Vamonos Tennis', url: accueil }
  }, {
    '@context':'https://schema.org', '@type':'BreadcrumbList', itemListElement:[
      { '@type':'ListItem', position:1, name: ui.breadcrumb_home || 'Vamonos Tennis', item: accueil },
      { '@type':'ListItem', position:2, name: p.nav || p.h1, item: urlPage(l, p) }]
  }];
  if (p.faq && p.faq.length) ld.push({ '@context':'https://schema.org', '@type':'FAQPage',
    mainEntity: p.faq.map(f => ({ '@type':'Question', name: txt(f.q), acceptedAnswer:{ '@type':'Answer', text: txt(f.a) } })) });
  const liens = ORDRE.filter(k => k !== id && c.pages[k])
    .map(k => `<li><a href="/${l}/${c.pages[k].slug}/">${esc(c.pages[k].nav || c.pages[k].h1)}</a></li>`).join('');
  const cta = `<p class="cta"><a href="/${l === 'fr' ? '' : l + '/'}">▶ ${esc(ui.play_now || 'Jouer')}</a></p>`;
  return `<!DOCTYPE html>
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<link rel="canonical" href="${urlPage(l, p)}">
${autres.map(k => `<link rel="alternate" hreflang="${k}" href="${urlPage(k, C[k].pages[id])}">`).join('\n')}
${C.en && C.en.pages[id] ? `<link rel="alternate" hreflang="x-default" href="${urlPage('en', C.en.pages[id])}">` : ''}
<link rel="icon" type="image/png" href="/icone.png">
<meta name="theme-color" content="#0E2A1E">
<meta name="apple-itunes-app" content="app-id=6844173767">
<meta property="og:type" content="${GUIDES.includes(id) ? 'article' : 'website'}">
<meta property="og:site_name" content="Vamonos Tennis">
<meta property="og:locale" content="${TEXTES[l].locale}">
<meta property="og:url" content="${urlPage(l, p)}">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:image" content="${SITE}/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<style>
*{box-sizing:border-box}body{margin:0;background:#0B1A13;color:#E3ECE7;font:17px/1.65 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:#5BD68A}header{max-width:760px;margin:0 auto;padding:18px 20px 0;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header img{width:170px;height:auto;display:block}.langues a{display:inline-block;margin-left:8px;font-size:13px;text-decoration:none;color:#8FB3A0}.langues a.actif{color:#fff;font-weight:700}
main{max-width:760px;margin:0 auto;padding:10px 20px 40px}.fil{font-size:13px;color:#8FB3A0}.fil a{color:#8FB3A0}
h1{font-size:clamp(26px,5vw,38px);line-height:1.2;margin:14px 0 8px;color:#fff}h2{font-size:22px;margin:34px 0 8px;color:#fff}
.badge{display:inline-block;font-size:13px;color:#0B1A13;background:#5BD68A;border-radius:99px;padding:3px 12px;font-weight:600}
.cta{margin:22px 0}.cta a{display:inline-block;background:linear-gradient(#5BD68A,#2E9B5C);color:#06130C;font-weight:800;text-decoration:none;padding:14px 26px;border-radius:12px;font-size:18px}
ul{padding-left:22px}li{margin:4px 0}details{background:#122A1E;border:1px solid #1E4433;border-radius:10px;padding:10px 14px;margin:8px 0}summary{cursor:pointer;font-weight:600;color:#fff}
.autres{background:#122A1E;border-radius:12px;padding:6px 18px 12px;margin-top:30px}footer{max-width:760px;margin:0 auto;padding:20px;font-size:13px;color:#8FB3A0;border-top:1px solid #1E4433}footer a{color:#8FB3A0;margin-right:14px}
</style>
${ld.map(o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
<header><a href="/${l === 'fr' ? '' : l + '/'}"><img src="/logo.png" alt="Vamonos Tennis" width="170" height="60"></a>
<nav class="langues">${autres.map(k => `<a href="/${k}/${C[k].pages[id].slug}/" hreflang="${k}"${k === l ? ' class="actif"' : ''}>${k.toUpperCase()}</a>`).join('')}</nav></header>
<main>
<nav class="fil"><a href="/${l === 'fr' ? '' : l + '/'}">${esc(ui.breadcrumb_home || 'Vamonos Tennis')}</a> › ${esc(p.nav || p.h1)}</nav>
<h1>${esc(p.h1)}</h1>
<p class="badge">${esc(ui.free_badge || '')}</p>
${p.intro || ''}
${cta}
${(p.sections || []).map(x => `<h2>${esc(x.h2)}</h2>\n${x.html}`).join('\n')}
${p.faq && p.faq.length ? `<h2>${esc(ui.faq_title || 'FAQ')}</h2>\n${p.faq.map(f => `<details><summary>${esc(txt(f.q))}</summary>${/^\s*</.test(f.a) ? f.a : '<p>' + f.a + '</p>'}</details>`).join('\n')}` : ''}
${cta}
<div class="autres"><h2>${esc(ui.read_also || '')}</h2><ul>${liens}</ul></div>
</main>
<footer><a href="/${l === 'fr' ? '' : l + '/'}">${esc(ui.home_label || 'Vamonos Tennis')}</a><a href="${LIEN_PLAY}">Google Play</a><a href="${LIEN_APPSTORE}">App Store</a><a href="/${l === 'fr' ? 'legal.html' : 'legal-' + l + '.html'}">Legal</a> © DB CORP.</footer>
</body>
</html>`;
}

/* Les liens vers les pages de contenu, posés sur l'accueil de chaque langue. */
function blocGuides(dir, l){
  const c = contenu(dir)[l];
  if (!c) return '';
  return `<nav class="panel home-guides"><div class="panel-h">${esc(c.ui.guides_title || '')}</div><div class="panel-b">`
    + ORDRE.filter(k => c.pages[k]).map(k => `<a href="/${l}/${c.pages[k].slug}/">${esc(c.pages[k].nav || c.pages[k].h1)}</a>`).join(' · ')
    + '</div></nav>';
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
  for (const [cle, fin] of [['home.tag', '</p>'], ['neuf.phrase', '</p>'], ['home.deux', '</div>'], ['home.seo.t', '</h2>'], ['home.seo', '</div>']]){
    if (!D[cle]) continue;
    const debut = `data-tr="${cle}">`, i = h.indexOf(debut);
    if (i < 0) continue;
    const j = h.indexOf(fin, i + debut.length);
    h = h.slice(0, i + debut.length) + D[cle] + h.slice(j);
  }
  h = h.replace('    <p class="home-meta"></p>', () => '    ' + blocGuides(dir, l) + '\n    <p class="home-meta"></p>');
  cache.set(l, h);
  return h;
}

function sitemap(dir){
  const alt = LANGUES.map(k => `    <xhtml:link rel="alternate" hreflang="${k}" href="${urlDe(k)}"/>`).join('\n')
    + `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${urlDe('en')}"/>`;
  const legal = l => SITE + '/' + (l === 'fr' ? 'legal.html' : 'legal-' + l + '.html');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${LANGUES.map(l => `  <url>\n    <loc>${urlDe(l)}</loc>\n${alt}\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>`).join('\n')}
${pagesSitemap(dir)}
${LANGUES.map(l => `  <url>\n    <loc>${legal(l)}</loc>\n    <changefreq>yearly</changefreq>\n    <priority>0.2</priority>\n  </url>`).join('\n')}
</urlset>
`;
}

function pagesSitemap(dir){
  const C = contenu(dir), out = [];
  for (const id of ORDRE){
    const ls = LANGUES.filter(k => C[k] && C[k].pages[id]);
    const alt = ls.map(k => `    <xhtml:link rel="alternate" hreflang="${k}" href="${urlPage(k, C[k].pages[id])}"/>`).join('\n');
    for (const l of ls) out.push(`  <url>\n    <loc>${urlPage(l, C[l].pages[id])}</loc>\n${alt}\n    <changefreq>monthly</changefreq>\n    <priority>${GUIDES.includes(id) || id === 'faq' ? '0.6' : '0.8'}</priority>\n  </url>`);
  }
  return out.join('\n');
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
    res.end(sitemap(dir)); return true;
  }
  const mc = /^\/(fr|en|es|de|it|pt)\/([a-z0-9-]+)\/?$/.exec(url);
  if (mc){
    const c = contenu(dir)[mc[1]];
    const id = c && Object.keys(c.pages).find(k => c.pages[k].slug === mc[2]);
    if (id){
      if (!url.endsWith('/')){ res.writeHead(301, { Location: url + '/' }); res.end(); return true; }
      const html = pageContenu(dir, mc[1], id);
      if (html){
        res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'public, max-age=600', 'Content-Language': mc[1] });
        res.end(html); return true;
      }
    }
  }
  if (url === '/fr' || url === '/fr/'){ res.writeHead(301, { Location: '/' }); res.end(); return true; }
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

module.exports = { servir, page, sitemap, pageContenu, LANGUES };
