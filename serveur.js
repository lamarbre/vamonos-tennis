/* ═══════════════════════════════════════════════════════════════════════════
   VAMONOS TENNIS — serveur
   Sert le jeu, encaisse la télémétrie, et expose un tableau de bord.
   Aucune dépendance : SQLite est intégré à Node 22+ (node:sqlite).

   Lancer :  node serveur.js [port]
   Admin  :  http://localhost:8124/admin   (mot de passe : voir ADMIN_MDP)
   ═══════════════════════════════════════════════════════════════════════════ */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { DatabaseSync } = require('node:sqlite');
const SEO = require('./seo');

const DIR   = __dirname;
const PORT  = Number(process.argv[2] || process.env.PORT) || 8124;
/* Le mot de passe d'administration vient de l'environnement. S'il manque en
   production, on NE refuse PAS de démarrer — le jeu n'a pas à tomber parce qu'un
   tableau de bord n'est pas configuré. On désactive seulement /admin, et on le dit
   dans les logs. Un mot de passe par défaut sur un dépôt public n'en est pas un :
   pas de repli silencieux, pas de porte ouverte. */
const PROD = !!(process.env.PORT || process.env.NODE_ENV === 'production');
const ADMIN_MDP = process.env.ADMIN_MDP || (PROD ? null : 'vamonos2026');
if (!ADMIN_MDP){
  console.warn('\n  ADMIN_MDP absent : le tableau de bord /admin est DÉSACTIVÉ.');
  console.warn('  Le jeu, lui, fonctionne normalement et la télémétrie est collectée.');
  console.warn('  Pour activer /admin : ajoutez la variable ADMIN_MDP puis redéployez.\n');
}
const DB_PATH   = process.env.DB_PATH || path.join(DIR, 'vamonos.db');

/* ───────────── Base ─────────────
   Un joueur = un pseudo + un identifiant tiré au hasard côté navigateur.
   Aucun compte, aucun mot de passe, aucune adresse e-mail : le minimum pour
   distinguer deux personnes et suivre leurs parties. */
/* Le chemin de la base peut pointer vers un volume qui n'existe pas encore
   (Railway, Render : le disque se monte séparément). Plutôt que de mourir au
   démarrage — et de renvoyer un 502 au visiteur — on crée le dossier, et si
   c'est impossible on se rabat sur le disque local. Le jeu passe avant la
   télémétrie : mieux vaut des statistiques éphémères qu'un site en panne. */
function ouvrirBase(chemin){
  try {
    fs.mkdirSync(path.dirname(chemin), { recursive: true });
    return new DatabaseSync(chemin);
  } catch (e){
    const secours = path.join(DIR, 'vamonos.db');
    console.warn('Base indisponible sur ' + chemin + ' (' + e.message + ')');
    console.warn('→ repli sur ' + secours + '. Montez un volume pour conserver les données.');
    try { return new DatabaseSync(secours); }
    catch (e2){
      console.warn('→ base en mémoire : les statistiques ne seront pas conservées.');
      return new DatabaseSync(':memory:');
    }
  }
}
const db = ouvrirBase(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS joueurs (
    id TEXT PRIMARY KEY, pseudo TEXT, cree_le INTEGER, vu_le INTEGER,
    appareil TEXT, langue TEXT, pays TEXT, visites INTEGER DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS parties (
    id TEXT PRIMARY KEY, joueur_id TEXT, debut INTEGER, maj INTEGER, fin INTEGER,
    mode TEXT, nation TEXT, style TEXT, origine TEXT, hygiene TEXT, potentiel INTEGER,
    statut TEXT DEFAULT 'en cours',
    saisons INTEGER DEFAULT 0, semaines INTEGER DEFAULT 0,
    meilleur_rang INTEGER, dernier_rang INTEGER, titres INTEGER DEFAULT 0,
    chelems INTEGER DEFAULT 0, age_fin INTEGER, gains REAL DEFAULT 0,
    secondes INTEGER DEFAULT 0, actions INTEGER DEFAULT 0,
    abandon_an INTEGER, abandon_sem INTEGER,
    ecran TEXT, match_joue INTEGER DEFAULT 0,
    score INTEGER, joueur_nom TEXT, nation_code TEXT
  );
  CREATE TABLE IF NOT EXISTS evenements (
    id INTEGER PRIMARY KEY AUTOINCREMENT, joueur_id TEXT, partie_id TEXT,
    type TEXT, valeur TEXT, quand INTEGER
  );
  CREATE TABLE IF NOT EXISTS defis (
    joueur_id TEXT, semaine TEXT, score INTEGER, nom TEXT, rang INTEGER, titres INTEGER,
    pseudo TEXT, quand INTEGER, PRIMARY KEY (joueur_id, semaine)
  );
  CREATE TABLE IF NOT EXISTS comptes (
    id TEXT PRIMARY KEY, cle TEXT UNIQUE, fournisseur TEXT, cree_le INTEGER, vu_le INTEGER,
    joueur_id TEXT, profil TEXT, profil_maj INTEGER DEFAULT 0,
    sauvegarde BLOB, sauvegarde_maj INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS sessions (
    jeton TEXT PRIMARY KEY, compte_id TEXT, cree_le INTEGER, vu_le INTEGER
  );
  CREATE INDEX IF NOT EXISTS i_sessions_compte ON sessions(compte_id);
  CREATE TABLE IF NOT EXISTS appareils (joueur_id TEXT PRIMARY KEY, compte_id TEXT);
  CREATE INDEX IF NOT EXISTS i_appareils_compte ON appareils(compte_id);
  CREATE TABLE IF NOT EXISTS ligues (code TEXT PRIMARY KEY, createur TEXT, cree_le INTEGER);
  CREATE TABLE IF NOT EXISTS ligue_membres (code TEXT, ident TEXT, rejoint_le INTEGER, PRIMARY KEY (code, ident));
  CREATE INDEX IF NOT EXISTS i_ligue_membres_ident ON ligue_membres(ident);
  CREATE TABLE IF NOT EXISTS signalements (
    id INTEGER PRIMARY KEY AUTOINCREMENT, h TEXT, pseudo TEXT, motif TEXT, par TEXT, quand INTEGER,
    traite INTEGER DEFAULT 0, UNIQUE (h, par)
  );
  CREATE TABLE IF NOT EXISTS masques (h TEXT PRIMARY KEY, quand INTEGER, auto INTEGER DEFAULT 0);
  CREATE INDEX IF NOT EXISTS i_parties_joueur ON parties(joueur_id);
  CREATE INDEX IF NOT EXISTS i_parties_debut  ON parties(debut);
  CREATE INDEX IF NOT EXISTS i_parties_score  ON parties(score);
  CREATE INDEX IF NOT EXISTS i_evt_type       ON evenements(type, quand);
`);

/* Migration douce : les colonnes ajoutees apres la mise en ligne. */
for (const col of ['ecran TEXT', 'match_joue INTEGER DEFAULT 0', 'score INTEGER', 'joueur_nom TEXT', 'nation_code TEXT',
                   'aides INTEGER DEFAULT 0', 'no1 INTEGER DEFAULT 0']){
  try { db.exec('ALTER TABLE parties ADD COLUMN ' + col); } catch (e){ /* deja la */ }
}
const q = (sql, ...a) => db.prepare(sql).all(...a);
const un = (sql, ...a) => db.prepare(sql).get(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
const now = () => Date.now();

/* Purge des fausses parties : en novembre 2026, un script a injecté ~1 million de
   lignes portant une signature que le jeu n'envoie jamais (mode « carriere »).
   Sans effet une fois la base propre. */
try {
  const faux = run(`DELETE FROM parties WHERE mode='carriere' AND style='offensif'
                    AND origine='centre' AND nation='FRA'`).changes;
  if (faux){ console.log('purge : ' + faux + ' fausses parties supprimées'); db.exec('VACUUM'); }
} catch (e){ console.warn('purge impossible : ' + e.message); }

/* Garde-fou : un plafond d'envois par adresse, en mémoire. Largement au-dessus
   d'un joueur réel (même un qui relance vingt parties pour tirer un talent). */
const debit = new Map();
function tropVite(ip, cle, max, fenetreMs){
  const k = cle + '|' + ip, t = Date.now();
  let e = debit.get(k);
  if (!e || t - e.t0 > fenetreMs){ e = { t0: t, n: 0 }; debit.set(k, e); }
  return ++e.n > max;
}
setInterval(() => { const t = Date.now(); for (const [k, e] of debit) if (t - e.t0 > 3600e3) debit.delete(k); }, 600e3).unref();
const MODES = ['express', 'full', 'defi', ''];
const jour = t => new Date(t).toISOString().slice(0, 10);

/* ───────────── Comptes ─────────────
   Connexion par Google ou Apple, et rien d'autre : pas de mot de passe à garder,
   pas de formulaire. Le navigateur reçoit du fournisseur un jeton signé ; on en
   vérifie la signature avec les clés publiques du fournisseur, puis on n'en retient
   qu'une empreinte de l'identifiant. Ni adresse e-mail, ni nom, ni photo : le
   compte ne sert qu'à retrouver sa progression d'un appareil à l'autre.

   Sans GOOGLE_CLIENT_ID ni APPLE_CLIENT_ID, tout ceci reste éteint et le jeu ne
   propose aucun bouton de connexion. Plusieurs identifiants peuvent être donnés,
   séparés par des virgules (site web, application iOS, application Android). */
const liste = v => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
const FOURN = {
  google: { aud: liste(process.env.GOOGLE_CLIENT_ID), cles: 'https://www.googleapis.com/oauth2/v3/certs',
            emetteurs: ['https://accounts.google.com', 'accounts.google.com'] },
  apple:  { aud: liste(process.env.APPLE_CLIENT_ID), cles: 'https://appleid.apple.com/auth/keys',
            emetteurs: ['https://appleid.apple.com'] }
};
// Hors production seulement : des clés de test, pour vérifier le parcours sans compte Google.
if (!PROD && process.env.TEST_JWKS) FOURN.google.cles = process.env.TEST_JWKS;

const clesCache = new Map();
async function chercherCles(adresse, force){
  const c = clesCache.get(adresse);
  if (c && !force && Date.now() - c.t < 3600e3) return c.cles;
  const r = await fetch(adresse, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('clés indisponibles');
  const cles = (await r.json()).keys || [];
  clesCache.set(adresse, { t: Date.now(), cles });
  return cles;
}
/* Renvoie l'identifiant stable du joueur chez le fournisseur, ou lève une erreur. */
async function verifierJeton(nom, jeton){
  const f = FOURN[nom];
  if (!f || !f.aud.length) throw new Error('fournisseur');
  const p = String(jeton || '').split('.');
  if (p.length !== 3) throw new Error('jeton');
  const lire = x => JSON.parse(Buffer.from(x, 'base64url').toString('utf8'));
  const tete = lire(p[0]), corps = lire(p[1]);
  if (tete.alg !== 'RS256' || !tete.kid) throw new Error('algorithme');
  let cle = (await chercherCles(f.cles)).find(k => k.kid === tete.kid);
  // Les fournisseurs renouvellent leurs clés : une clé inconnue mérite une relecture.
  if (!cle) cle = (await chercherCles(f.cles, true)).find(k => k.kid === tete.kid);
  if (!cle) throw new Error('clé inconnue');
  const ok = crypto.verify('RSA-SHA256', Buffer.from(p[0] + '.' + p[1]),
                           crypto.createPublicKey({ key: cle, format: 'jwk' }), Buffer.from(p[2], 'base64url'));
  if (!ok) throw new Error('signature');
  const t = Date.now() / 1000;
  if (!f.emetteurs.includes(corps.iss)) throw new Error('émetteur');
  if (![].concat(corps.aud).some(a => f.aud.includes(a))) throw new Error('destinataire');
  if (!(Number(corps.exp) > t - 30)) throw new Error('jeton expiré');
  if (Number(corps.iat) > t + 300) throw new Error('jeton futur');
  if (!corps.sub) throw new Error('sujet');
  return String(corps.sub);
}
const empreinte = x => crypto.createHash('sha256').update(String(x)).digest('hex');
const SESSION_VIE = 180 * 864e5;
function compteDe(jeton){
  if (!jeton || typeof jeton !== 'string' || jeton.length > 100) return null;
  const s = un('SELECT compte_id, vu_le FROM sessions WHERE jeton=?', empreinte(jeton));
  if (!s) return null;
  if (now() - s.vu_le > SESSION_VIE){ run('DELETE FROM sessions WHERE jeton=?', empreinte(jeton)); return null; }
  if (now() - s.vu_le > 3600e3){
    run('UPDATE sessions SET vu_le=? WHERE jeton=?', now(), empreinte(jeton));
    run('UPDATE comptes SET vu_le=? WHERE id=?', now(), s.compte_id);
  }
  return un('SELECT * FROM comptes WHERE id=?', s.compte_id) || null;
}
/* Un joueur connecté est le même joueur sur tous ses appareils : chaque appareil
   où il se connecte est rattaché à son compte, et les classements raisonnent sur
   le compte quand il existe, sur l'appareil sinon. */
function identite(joueur){
  const a = joueur ? un('SELECT compte_id FROM appareils WHERE joueur_id=?', joueur) : null;
  return a ? a.compte_id : joueur;
}
function rattacher(joueur, compte){
  if (!joueur) return;
  run(`INSERT INTO appareils (joueur_id,compte_id) VALUES (?,?)
       ON CONFLICT(joueur_id) DO UPDATE SET compte_id=excluded.compte_id`, joueur, compte);
  // Les défis déjà joués depuis cet appareil rejoignent le compte ; le meilleur score reste.
  run(`INSERT INTO defis (joueur_id,semaine,score,nom,rang,titres,pseudo,quand)
         SELECT ?,semaine,score,nom,rang,titres,pseudo,quand FROM defis WHERE joueur_id=?
       ON CONFLICT(joueur_id,semaine) DO UPDATE SET
         nom=CASE WHEN excluded.score > score THEN excluded.nom ELSE nom END,
         rang=CASE WHEN excluded.score > score THEN excluded.rang ELSE rang END,
         titres=CASE WHEN excluded.score > score THEN excluded.titres ELSE titres END,
         score=MAX(score, excluded.score)`, compte, joueur);
  run('DELETE FROM defis WHERE joueur_id=?', joueur);
  // Les ligues suivent aussi : l'appareil devient le compte.
  run('UPDATE OR IGNORE ligue_membres SET ident=? WHERE ident=?', compte, joueur);
  run('DELETE FROM ligue_membres WHERE ident=?', joueur);
  run('UPDATE ligues SET createur=? WHERE createur=?', compte, joueur);
}
const porteur = req => { const h = req.headers.authorization || ''; return h.startsWith('Bearer ') ? h.slice(7) : ''; };
const PROFIL_MAX = 150000, SAUVEGARDE_MAX = 700000;
/* Ce que dit la page légale, appliqué : un compte inutilisé depuis 24 mois disparaît. */
function menage(){
  try {
    const limite = now() - 730 * 864e5;
    run('DELETE FROM sessions WHERE vu_le < ?', now() - SESSION_VIE);
    run('DELETE FROM comptes WHERE vu_le < ?', limite);
    run('DELETE FROM appareils WHERE compte_id NOT IN (SELECT id FROM comptes)');
    run('DELETE FROM sessions WHERE compte_id NOT IN (SELECT id FROM comptes)');
    // Statistiques de jeu : 24 mois sans mise à jour, puis effacées (voir legal.html).
    run('DELETE FROM parties WHERE COALESCE(maj, debut) < ?', limite);
    run('DELETE FROM evenements WHERE quand < ?', limite);
    run('DELETE FROM defis WHERE quand < ?', limite);
    run('DELETE FROM ligue_membres WHERE rejoint_le < ? AND ident NOT IN (SELECT id FROM comptes) AND ident NOT IN (SELECT id FROM joueurs)', limite);
    run('DELETE FROM ligues WHERE code NOT IN (SELECT code FROM ligue_membres)');
    run(`DELETE FROM joueurs WHERE vu_le < ? AND id NOT IN (SELECT joueur_id FROM parties)
                                 AND id NOT IN (SELECT joueur_id FROM appareils)`, limite);
  } catch (e){ console.warn('ménage impossible : ' + e.message); }
}
menage(); setInterval(menage, 24 * 3600e3).unref();

/* ───────────── Sauvegardes de la base ─────────────
   L'hébergeur ne sauvegarde pas le volume dans la formule actuelle. Deux filets :
   - chaque jour, une copie cohérente (VACUUM INTO) à côté de la base, sept jours gardés :
     protège d'une fausse manœuvre ou d'une corruption, pas de la perte du volume ;
   - /admin/sauvegarde (mot de passe d'administration) télécharge une copie fraîche, à
     garder ailleurs : c'est elle qui protège de la perte du volume. */
const DOSSIER_SAUV = path.join(path.dirname(DB_PATH), 'sauvegardes');
function copieBase(fichier){
  try { fs.unlinkSync(fichier); } catch (e){}
  db.exec(`VACUUM INTO '${fichier.replace(/'/g, "''")}'`);
  return fichier;
}
function sauvegardeDuJour(){
  try {
    fs.mkdirSync(DOSSIER_SAUV, { recursive: true });
    copieBase(path.join(DOSSIER_SAUV, 'vamonos-' + jour(now()) + '.db'));
    fs.readdirSync(DOSSIER_SAUV).filter(f => /^vamonos-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().reverse()
      .slice(7).forEach(f => { try { fs.unlinkSync(path.join(DOSSIER_SAUV, f)); } catch (e){} });
  } catch (e){ console.warn('sauvegarde impossible : ' + e.message); }
}
if (DB_PATH !== ':memory:'){ setTimeout(sauvegardeDuJour, 60e3).unref(); setInterval(sauvegardeDuJour, 24 * 3600e3).unref(); }

async function connexion(d){
  const nom = String(d.fournisseur || '');
  const sujet = await verifierJeton(nom, d.jeton);
  const cle = empreinte(nom + ':' + sujet);
  let c = un('SELECT id FROM comptes WHERE cle=?', cle);
  const nouveau = !c;
  if (!c){
    c = { id: 'c' + crypto.randomBytes(12).toString('hex') };
    run('INSERT INTO comptes (id,cle,fournisseur,cree_le,vu_le,joueur_id) VALUES (?,?,?,?,?,?)',
        c.id, cle, nom, now(), now(), String(d.joueur || '').slice(0, 40));
  } else run('UPDATE comptes SET vu_le=? WHERE id=?', now(), c.id);
  rattacher(String(d.joueur || '').slice(0, 40), c.id);
  const jeton = crypto.randomBytes(32).toString('hex');
  run('INSERT INTO sessions (jeton,compte_id,cree_le,vu_le) VALUES (?,?,?,?)', empreinte(jeton), c.id, now(), now());
  return { ok: true, session: jeton, fournisseur: nom, nouveau, compte: c.id };
}

/* La sauvegarde voyage compressée et en binaire : elle ne passe pas par api(). */
function sauvegarde(req, res){
  const c = compteDe(porteur(req));
  if (!c) return json(res, 401, { erreur: 'session' });
  if (req.method === 'GET'){
    if (!c.sauvegarde || !c.sauvegarde.length) return json(res, 200, { vide: true, maj: c.sauvegarde_maj || 0 });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip',
                         'Cache-Control': 'no-store', 'X-Maj': String(c.sauvegarde_maj || 0) });
    return res.end(Buffer.from(c.sauvegarde));
  }
  if (req.method !== 'POST') return json(res, 405, { erreur: 'méthode' });
  const maj = Math.min(now(), Number(new URLSearchParams(req.url.split('?')[1] || '').get('maj')) || now());
  const blocs = []; let n = 0;
  req.on('data', ch => { n += ch.length; if (n > SAUVEGARDE_MAX) return req.destroy(); blocs.push(ch); });
  req.on('end', () => {
    try {
      const b = Buffer.concat(blocs);
      // Un corps vide efface : la carrière est finie ou a été remplacée.
      if (b.length && !(b[0] === 0x1f && b[1] === 0x8b)) return json(res, 400, { erreur: 'format' });
      run('UPDATE comptes SET sauvegarde=?, sauvegarde_maj=?, vu_le=? WHERE id=?', b.length ? b : null, maj, now(), c.id);
      json(res, 200, { ok: true, maj });
    } catch (e){ json(res, 500, { erreur: e.message }); }
  });
}

/* ───────────── Modération des pseudos ─────────────
   Le pseudo est le seul texte libre visible des autres joueurs. Trois protections :
   un filtre de mots à l'enregistrement et à l'affichage, le signalement par les
   joueurs (masqué d'office au troisième signalant, en attendant l'examen), et le
   masquage décidé depuis l'administration. Le blocage, lui, se fait sur l'appareil.
   L'identité n'est jamais publiée telle quelle (elle sert à se présenter au serveur) :
   les classements n'en montrent qu'une marque, une empreinte courte et salée. */
const RACINES = ['connard','connass','salope','encul','enfoire','batard','pedophil','pedoph','hitler','nigger','nigga',
  'faggot','fuck','motherf','bitch','whore','asshole','maricon','gilipollas','cabron','hurensohn','schlampe','wichser',
  'fotze','vaffanculo','stronzo','puttana','coglion','caralho','viado','buceta','pussy','porno','couille',
  'niquetamere','niquetonpere','tapette','gouine','negre','bougnoul','youpin','chinetoque','bamboula','pedale','suceu','sucemoi','branleu',
  'zizi','penis','vagin','raghead','kanker','fistfuck','violeur','terroris','jihad','allahakbar',
  'heilhit','siegheil','kkk','whitepower','putain','merdeux','enculer'];
const ENTIERS = new Set(['pute','putes','rape','rapist','conne','merde','fdp','ntm','pd','cunt','dick','cock','puta','puto','porra','shit','nazi',
  'nazis','sex','sexe','viol','tg','slut','fag','retard','kys','scheisse','merda','cazzo','mierda','culo','zob',
  'teub','chatte','cul','nique','niquer','salaud','pétasse','petasse','pouffiasse','abruti','debile']);
function aplatir(t){
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[0]/g, 'o').replace(/[@4]/g, 'a').replace(/[1!|]/g, 'i').replace(/3/g, 'e')
    .replace(/[5$]/g, 's').replace(/7/g, 't').replace(/(.)\1{2,}/g, '$1$1');
}
function pseudoInterdit(p){
  const a = aplatir(p), colle = a.replace(/[^a-z]/g, '');
  if (RACINES.some(m => colle.includes(m) || colle.replace(/(.)\1+/g, '$1').includes(m))) return true;
  return a.split(/[^a-z]+/).some(m => ENTIERS.has(m));
}
/* Le pseudo tel qu'il peut être montré : sans caractères invisibles, ni mot interdit. */
function propre(p){
  p = String(p || '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 24);
  return pseudoInterdit(p) ? '' : p;
}
const SEL_MARQUE = process.env.SEL_MARQUE || 'vamonos-joueur';
const marque = ident => crypto.createHash('sha256').update(SEL_MARQUE + ':' + ident).digest('hex').slice(0, 16);
let masques = new Set();
const chargerMasques = () => { masques = new Set(q('SELECT h FROM masques').map(r => r.h)); };
chargerMasques();
const pseudoPublic = (ident, p) => masques.has(marque(ident)) ? '' : propre(p);
/* Une ligne de classement prête à partir : la marque à la place de l'identité. */
function publier(rows, moi){
  return rows.map(r => {
    const o = Object.assign({}, r, { h: marque(r.joueur), moi: !!moi && r.joueur === moi, pseudo: pseudoPublic(r.joueur, r.pseudo) });
    delete o.joueur; return o;
  });
}

/* Le classement des vrais joueurs, une ligne par identité (voir /api/classement).
   Partagé avec les ligues entre amis, qui en lisent un sous-ensemble. */
function classementSql(vue){
  const debutMois = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1);
  const filtre = `p.score IS NOT NULL AND p.statut != 'en cours'` + (vue === 'mois' ? ` AND p.fin >= ${debutMois}` : '');
  const base = `SELECT p.*, COALESCE(a.compte_id, p.joueur_id) ident FROM parties p
                LEFT JOIN appareils a ON a.joueur_id=p.joueur_id WHERE ${filtre}`;
  // Le pseudo affiché : le plus récent connu pour cette identité.
  const pseudo = `(SELECT j.pseudo FROM parties p2 LEFT JOIN appareils a2 ON a2.joueur_id=p2.joueur_id
                    JOIN joueurs j ON j.id=p2.joueur_id
                   WHERE COALESCE(a2.compte_id, p2.joueur_id)=x.joueur AND COALESCE(j.pseudo,'')!=''
                   ORDER BY p2.maj DESC LIMIT 1)`;
  const sql = vue === 'cumul'
    ? `SELECT ident joueur, SUM(score) score, COUNT(*) carrieres, SUM(titres) titres, SUM(chelems) chelems,
              SUM(COALESCE(no1,0)) no1, MIN(meilleur_rang) best FROM (${base}) GROUP BY ident`
    : `SELECT ident joueur, score, joueur_nom nom, nation_code code, meilleur_rang best, titres, chelems,
              saisons, COALESCE(aides,0) aides
         FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY ident ORDER BY score DESC, meilleur_rang ASC) n FROM (${base}))
        WHERE n=1`;
  return { sql, pseudo };
}
/* Le pseudo le plus récent d'une identité (compte ou appareil), même sans carrière terminée. */
function pseudoDe(ident){
  const r = un(`SELECT j.pseudo FROM joueurs j LEFT JOIN appareils a ON a.joueur_id=j.id
                 WHERE (j.id=? OR a.compte_id=?) AND COALESCE(j.pseudo,'')!='' ORDER BY j.vu_le DESC LIMIT 1`, ident, ident);
  return r ? r.pseudo : '';
}

/* ───────────── API ───────────── */
function api(req, res, url, corps){
  const d = corps || {};
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (req.method === 'POST' && tropVite(ip, 'req', 240, 60e3)) return json(res, 429, { erreur:'trop de requêtes' });

  if (url === '/api/session'){
    const id = String(d.id || '').slice(0, 40);
    if (!id) return json(res, 400, { erreur:'id manquant' });
    const ex = un('SELECT id FROM joueurs WHERE id=?', id);
    if (ex) run('UPDATE joueurs SET vu_le=?, visites=visites+1, pseudo=COALESCE(NULLIF(?,\'\'),pseudo) WHERE id=?',
                now(), propre(d.pseudo), id);
    else    run('INSERT INTO joueurs (id,pseudo,cree_le,vu_le,appareil,langue) VALUES (?,?,?,?,?,?)',
                id, propre(d.pseudo), now(), now(),
                String(d.appareil || '').slice(0, 12), String(d.langue || '').slice(0, 8));
    return json(res, 200, { ok:true });
  }

  if (url === '/api/partie'){
    const id = String(d.id || '').slice(0, 40);
    if (!id) return json(res, 400, { erreur:'id manquant' });
    const ex = un('SELECT id FROM parties WHERE id=?', id);
    if (!ex){
      if (!MODES.includes(String(d.mode || ''))) return json(res, 400, { erreur:'mode' });
      if (tropVite(ip, 'partie', 80, 3600e3)) return json(res, 429, { erreur:'trop de parties' });
      run(`INSERT INTO parties (id,joueur_id,debut,maj,mode,nation,style,origine,hygiene,potentiel)
           VALUES (?,?,?,?,?,?,?,?,?,?)`,
          id, String(d.joueur || '').slice(0, 40), now(), now(),
          String(d.mode || '').slice(0, 10), String(d.nation || '').slice(0, 30),
          String(d.style || '').slice(0, 30), String(d.origine || '').slice(0, 40),
          String(d.hygiene || '').slice(0, 40), Number(d.potentiel) || null);
    } else {
      // Un ping partiel (ecran seul, premier match seul) ne doit pas ecraser le reste.
      if (d.saisons != null || d.secondes != null){
        run(`UPDATE parties SET maj=?, saisons=?, semaines=?, meilleur_rang=?, dernier_rang=?,
               titres=?, chelems=?, gains=?, secondes=?, actions=?, mode=COALESCE(?,mode),
               abandon_an=?, abandon_sem=?,
               ecran=COALESCE(?,ecran), match_joue=MAX(match_joue, ?)
             WHERE id=?`,
            now(), Number(d.saisons) || 0, Number(d.semaines) || 0,
            Number(d.meilleur) || null, Number(d.rang) || null,
            Number(d.titres) || 0, Number(d.chelems) || 0, Number(d.gains) || 0,
            Number(d.secondes) || 0, Number(d.actions) || 0,
            d.mode ? String(d.mode).slice(0, 10) : null,
            Number(d.an) || null, Number(d.sem) || null,
            d.ecran ? String(d.ecran).slice(0, 40) : null, Number(d.matchJoue) || 0, id);
      } else {
        run(`UPDATE parties SET maj=?, ecran=COALESCE(?,ecran), match_joue=MAX(match_joue, ?) WHERE id=?`,
            now(), d.ecran ? String(d.ecran).slice(0, 40) : null, Number(d.matchJoue) || 0, id);
      }
      if (d.statut) run('UPDATE parties SET statut=?, fin=?, age_fin=? WHERE id=?',
                        String(d.statut).slice(0, 20), now(), Number(d.age) || null, id);
      /* Le score n'est accepté que pour une partie que le serveur a vue progresser :
         au moins trois pings de saison et un temps de jeu réel. Une sauvegarde
         éditée à la main ne passe pas ce filtre. */
      if (d.score != null){
        const p = un('SELECT saisons, secondes FROM parties WHERE id=?', id);
        if (p && p.saisons >= 3 && p.secondes >= 120)
          run('UPDATE parties SET score=?, joueur_nom=?, nation_code=?, aides=?, no1=? WHERE id=?',
              Math.max(0, Math.min(99999, Number(d.score) || 0)),
              String(d.joueurNom || '').slice(0, 40), String(d.nationCode || '').slice(0, 4),
              Math.max(0, Math.min(9999, Number(d.aides) || 0)), Math.max(0, Math.min(9999, Number(d.no1) || 0)), id);
      }
    }
    return json(res, 200, { ok:true });
  }

  /* Classement des vrais joueurs, en trois vues (voir classementScreen côté jeu).
     L'identité d'une carrière est le compte s'il y en a un, l'appareil sinon : un joueur
     connecté n'occupe qu'une ligne, quel que soit le nombre de ses téléphones. */
  if (url === '/api/classement'){
    const vue = ['meilleur', 'cumul', 'mois'].includes(d.vue) ? d.vue : 'meilleur';
    const { sql, pseudo } = classementSql(vue);
    const top = q(`SELECT x.*, ${pseudo} pseudo FROM (${sql}) x ORDER BY score DESC, best ASC LIMIT 100`);
    const total = un(`SELECT COUNT(*) c FROM (${sql})`).c;
    let rangDe = null, pct = null, moi = null;
    const mon = d.score != null && d.score !== '' ? Number(d.score) : NaN;
    if (!isNaN(mon) && total){
      const meilleurs = un(`SELECT COUNT(*) c FROM (${sql}) WHERE score > ?`, mon).c;
      rangDe = meilleurs + 1; pct = Math.round((1 - meilleurs / total) * 100);
    }
    const ident = d.joueur ? identite(String(d.joueur).slice(0, 40)) : null;
    if (ident){
      const m = un(`SELECT score FROM (${sql}) WHERE joueur=?`, ident);
      if (m) moi = { score: m.score, rang: un(`SELECT COUNT(*) c FROM (${sql}) WHERE score > ?`, m.score).c + 1 };
    }
    return json(res, 200, { vue, top: publier(top, ident), total, rangDe, pct, moi });
  }

  if (url === '/api/defi'){
    const sem = String(d.semaine || d.s || '').slice(0, 12);
    if (!/^\d{4}-(S\d{2}|\d{2}-\d{2})$/.test(sem)) return json(res, 400, { erreur:'semaine' });
    if (req.method === 'POST' && d.score != null){
      const j = identite(String(d.joueur || '').slice(0, 40)); if (!j) return json(res, 400, { erreur:'joueur' });
      const sc = Math.max(0, Math.min(99999, Number(d.score) || 0));
      // Une ligne par joueur et par semaine ; seul le meilleur score reste.
      run(`INSERT INTO defis (joueur_id,semaine,score,nom,rang,titres,pseudo,quand) VALUES (?,?,?,?,?,?,?,?)
           ON CONFLICT(joueur_id,semaine) DO UPDATE SET
             score=MAX(score, excluded.score), nom=excluded.nom, rang=excluded.rang,
             titres=excluded.titres, pseudo=COALESCE(NULLIF(excluded.pseudo,''),pseudo), quand=excluded.quand`,
          j, sem, sc, String(d.nom || '').slice(0, 40), Number(d.rang) || null,
          Number(d.titres) || 0, propre(d.pseudo), now());
    }
    const top = q(`SELECT joueur_id joueur, pseudo, nom, score, rang, titres FROM defis
                   WHERE semaine=? ORDER BY score DESC, rang ASC LIMIT 100`, sem);
    const total = un(`SELECT COUNT(*) c FROM defis WHERE semaine=?`, sem).c;
    const moiD = d.joueur ? identite(String(d.joueur).slice(0, 40)) : null;
    return json(res, 200, { semaine: sem, top: publier(top, moiD), total });
  }

  /* ───── Ligues entre amis ─────
     Une ligue n'a pas de nom à taper (rien à modérer) : un code de six caractères à
     partager, et le classement de ses membres. Le membre est l'identité (le compte
     s'il existe, l'appareil sinon), comme dans le classement mondial. */
  if (url.startsWith('/api/ligue')){
    const joueur = String(d.joueur || '').slice(0, 40);
    const moi = joueur ? identite(joueur) : null;
    const code = String(d.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

    if (url === '/api/ligues'){                       // GET : mes ligues
      if (!moi) return json(res, 200, { ligues: [] });
      const ligues = q(`SELECT l.code, l.createur, (SELECT COUNT(*) FROM ligue_membres m2 WHERE m2.code=l.code) membres
                          FROM ligue_membres m JOIN ligues l ON l.code=m.code WHERE m.ident=? ORDER BY m.rejoint_le DESC`, moi)
        .map(l => ({ code: l.code, membres: l.membres, createur: pseudoPublic(l.createur, pseudoDe(l.createur)), moiCreateur: l.createur === moi }));
      return json(res, 200, { ligues });
    }
    if (url === '/api/ligue/creer' && req.method === 'POST'){
      if (!moi) return json(res, 400, { erreur:'joueur' });
      if (tropVite(ip, 'ligue', 20, 3600e3)) return json(res, 429, { erreur:'trop de ligues' });
      if (un('SELECT COUNT(*) c FROM ligues WHERE createur=?', moi).c >= 10) return json(res, 400, { erreur:'limite' });
      const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      let c = '';
      for (let essai = 0; essai < 20; essai++){
        c = Array.from(crypto.randomBytes(6), b => A[b % A.length]).join('');
        if (!un('SELECT code FROM ligues WHERE code=?', c)) break;
      }
      run('INSERT INTO ligues (code, createur, cree_le) VALUES (?,?,?)', c, moi, now());
      run('INSERT OR IGNORE INTO ligue_membres (code, ident, rejoint_le) VALUES (?,?,?)', c, moi, now());
      return json(res, 200, { code: c });
    }
    if (url === '/api/ligue/rejoindre' && req.method === 'POST'){
      if (!moi) return json(res, 400, { erreur:'joueur' });
      if (tropVite(ip, 'rejoindre', 40, 3600e3)) return json(res, 429, { erreur:'trop de tentatives' });
      if (!un('SELECT code FROM ligues WHERE code=?', code)) return json(res, 404, { erreur:'code' });
      if (!un('SELECT 1 x FROM ligue_membres WHERE code=? AND ident=?', code, moi)){
        if (un('SELECT COUNT(*) c FROM ligue_membres WHERE code=?', code).c >= 50) return json(res, 400, { erreur:'pleine' });
        if (un('SELECT COUNT(*) c FROM ligue_membres WHERE ident=?', moi).c >= 20) return json(res, 400, { erreur:'limite' });
        run('INSERT INTO ligue_membres (code, ident, rejoint_le) VALUES (?,?,?)', code, moi, now());
      }
      return json(res, 200, { ok: true, code });
    }
    if (url === '/api/ligue/quitter' && req.method === 'POST'){
      if (!moi) return json(res, 400, { erreur:'joueur' });
      run('DELETE FROM ligue_membres WHERE code=? AND ident=?', code, moi);
      if (!un('SELECT COUNT(*) c FROM ligue_membres WHERE code=?', code).c) run('DELETE FROM ligues WHERE code=?', code);
      return json(res, 200, { ok: true });
    }
    if (url === '/api/ligue'){                        // GET : le classement d'une ligue
      if (!un('SELECT code FROM ligues WHERE code=?', code)) return json(res, 404, { erreur:'code' });
      const membres = q('SELECT ident FROM ligue_membres WHERE code=?', code).map(m => m.ident);
      const vue = ['meilleur', 'mois', 'defi'].includes(d.vue) ? d.vue : 'meilleur';
      const marques = membres.map(() => '?').join(',');
      let rangs;
      if (vue === 'defi'){
        const jourD = /^\d{4}-\d{2}-\d{2}$/.test(String(d.jour || '')) ? String(d.jour) : jour(now());
        rangs = q(`SELECT joueur_id joueur, score, nom, rang best, titres FROM defis
                    WHERE semaine=? AND joueur_id IN (${marques})`, jourD, ...membres);
      } else {
        const { sql } = classementSql(vue);
        rangs = q(`SELECT * FROM (${sql}) WHERE joueur IN (${marques})`, ...membres);
      }
      const parId = new Map(rangs.map(r => [r.joueur, r]));
      const top = membres.map(m => Object.assign({ joueur: m, score: null }, parId.get(m) || {}, { pseudo: pseudoDe(m) }))
        .sort((a, b) => (b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score));
      return json(res, 200, { code, vue, top: publier(top, moi), membres: membres.length, estMembre: !!moi && membres.includes(moi) });
    }
    return json(res, 404, { erreur:'route' });
  }

  /* Signaler un pseudo : il est masqué d'office au troisième signalant différent,
     puis examiné depuis l'administration (masqué pour de bon, ou rétabli). */
  if (url === '/api/signaler' && req.method === 'POST'){
    const h = String(d.h || '').toLowerCase().replace(/[^0-9a-f]/g, '').slice(0, 16);
    if (h.length !== 16) return json(res, 400, { erreur:'cible' });
    if (tropVite(ip, 'signaler', 30, 3600e3)) return json(res, 429, { erreur:'trop de signalements' });
    const par = d.joueur ? identite(String(d.joueur).slice(0, 40)) : null;
    const parM = par ? marque(par) : 'ip:' + empreinte(ip).slice(0, 12);
    if (parM === h) return json(res, 400, { erreur:'soi' });
    const motif = ['insulte', 'haine', 'sexuel', 'usurpation', 'autre'].includes(d.motif) ? d.motif : 'autre';
    run(`INSERT INTO signalements (h, pseudo, motif, par, quand) VALUES (?,?,?,?,?)
         ON CONFLICT(h, par) DO UPDATE SET motif=excluded.motif, quand=excluded.quand, traite=0`,
        h, String(d.pseudo || '').slice(0, 24), motif, parM, now());
    const n = un('SELECT COUNT(DISTINCT par) c FROM signalements WHERE h=? AND traite=0', h).c;
    if (n >= 3 && !masques.has(h)){ run('INSERT OR IGNORE INTO masques (h, quand, auto) VALUES (?,?,1)', h, now()); chargerMasques(); }
    return json(res, 200, { ok:true });
  }

  if (url === '/api/config')
    return json(res, 200, { google: FOURN.google.aud[0] || '', apple: FOURN.apple.aud[0] || '' });

  if (url === '/api/connexion'){
    if (tropVite(ip, 'connexion', 30, 3600e3)) return json(res, 429, { erreur:'trop de connexions' });
    connexion(d).then(r => json(res, 200, r))
                .catch(e => json(res, 401, { erreur: 'connexion refusée', detail: e.message }));
    return;
  }

  if (url.startsWith('/api/compte')){
    const c = compteDe(d.session);
    if (!c) return json(res, 401, { erreur:'session' });
    if (url === '/api/compte'){
      let profil = null; try { profil = JSON.parse(c.profil || 'null'); } catch (e){}
      return json(res, 200, { ok:true, compte: c.id, fournisseur: c.fournisseur, cree: c.cree_le, profil,
                              profilMaj: c.profil_maj || 0, sauvegardeMaj: c.sauvegarde_maj || 0,
                              sauvegardeIci: !!(c.sauvegarde && c.sauvegarde.length) });
    }
    if (url === '/api/compte/profil'){
      const txt = JSON.stringify(d.profil || null);
      if (txt.length > PROFIL_MAX) return json(res, 413, { erreur:'profil trop gros' });
      run('UPDATE comptes SET profil=?, profil_maj=?, vu_le=? WHERE id=?', txt, now(), now(), c.id);
      return json(res, 200, { ok:true, profilMaj: now() });
    }
    if (url === '/api/compte/deconnexion'){
      run('DELETE FROM sessions WHERE jeton=?', empreinte(d.session));
      return json(res, 200, { ok:true });
    }
    /* Suppression à la demande du joueur : le compte, sa progression et ses sessions. */
    if (url === '/api/compte/supprimer'){
      run('DELETE FROM sessions WHERE compte_id=?', c.id);
      run('DELETE FROM appareils WHERE compte_id=?', c.id);
      run('DELETE FROM defis WHERE joueur_id=?', c.id);
      run('DELETE FROM comptes WHERE id=?', c.id);
      return json(res, 200, { ok:true });
    }
    return json(res, 404, { erreur:'inconnu' });
  }

  if (url === '/api/evt'){
    run('INSERT INTO evenements (joueur_id,partie_id,type,valeur,quand) VALUES (?,?,?,?,?)',
        String(d.joueur || '').slice(0, 40), String(d.partie || '').slice(0, 40),
        String(d.type || '').slice(0, 30), String(d.valeur || '').slice(0, 80), now());
    return json(res, 200, { ok:true });
  }

  return json(res, 404, { erreur:'inconnu' });
}

/* ───────────── Chiffres du tableau de bord ───────────── */
function stats(){
  /* Le défi du jour (une saison) n'est pas une carrière : il n'entre ni dans les durées, ni
     dans les abandons. Il est compté à part depuis la version 75 du site ; avant, il était
     mélangé aux carrières express. */
  const C = `COALESCE(mode,'')!='defi'`;
  const n = un(`SELECT COUNT(*) c FROM parties WHERE ${C}`).c;
  const finies = un(`SELECT COUNT(*) c FROM parties WHERE statut!='en cours' AND ${C}`).c;
  const duree = un(`SELECT AVG(secondes) a, COUNT(*) c FROM parties WHERE secondes>60 AND ${C}`);
  const med = q(`SELECT secondes FROM parties WHERE secondes>60 AND ${C} ORDER BY secondes`).map(r => r.secondes);

  return {
    joueurs:   un(`SELECT COUNT(*) c FROM joueurs`).c,
    parties:   n,
    finies,
    enCours:   n - finies,
    abandon:   n ? Math.round((n - finies) / n * 100) : 0,
    dureeMoy:  Math.round(duree.a || 0),
    dureeMed:  med.length ? med[Math.floor(med.length / 2)] : 0,
    actifs7:   un(`SELECT COUNT(DISTINCT joueur_id) c FROM parties WHERE maj > ?`, now() - 7 * 864e5).c,
    actifs1:   un(`SELECT COUNT(DISTINCT joueur_id) c FROM parties WHERE maj > ?`, now() - 864e5).c,

    parJour:   q(`SELECT DATE(debut/1000,'unixepoch') j, COUNT(*) n FROM parties
                  WHERE debut > ? GROUP BY j ORDER BY j`, now() - 30 * 864e5),
    modes:     q(`SELECT COALESCE(NULLIF(mode,''),'?') k, COUNT(*) n FROM parties GROUP BY k ORDER BY n DESC`),
    appareils: q(`SELECT COALESCE(NULLIF(appareil,''),'?') k, COUNT(*) n FROM joueurs GROUP BY k ORDER BY n DESC`),
    nations:   q(`SELECT COALESCE(NULLIF(nation,''),'?') k, COUNT(*) n FROM parties GROUP BY k ORDER BY n DESC LIMIT 10`),
    styles:    q(`SELECT COALESCE(NULLIF(style,''),'?') k, COUNT(*) n FROM parties GROUP BY k ORDER BY n DESC`),
    origines:  q(`SELECT COALESCE(NULLIF(origine,''),'?') k, COUNT(*) n FROM parties GROUP BY k ORDER BY n DESC`),

    /* Là où les gens décrochent : la statistique la plus utile pour le jeu. */
    abandons:  q(`SELECT saisons s, COUNT(*) n FROM parties
                  WHERE statut='en cours' AND maj < ? AND ${C} GROUP BY s ORDER BY s LIMIT 20`, now() - 2 * 864e5),

    /* Le tunnel : ou exactement les 43 % de la saison 0 s'arretent. */
    ecrans:    q(`SELECT COALESCE(NULLIF(ecran,''),'?') k, COUNT(*) n FROM parties
                  WHERE statut='en cours' AND maj < ? AND saisons=0 AND ${C}
                  GROUP BY k ORDER BY n DESC LIMIT 14`, now() - 2 * 864e5),
    tunnel:    q(`SELECT valeur k, COUNT(DISTINCT joueur_id) n FROM evenements
                  WHERE type='ecran' AND valeur LIKE 'creation:%' AND quand > ?
                  GROUP BY k ORDER BY n DESC`, now() - 30 * 864e5),
    premierMatch: un(`SELECT
        SUM(CASE WHEN match_joue=1 THEN 1 ELSE 0 END) avec,
        SUM(CASE WHEN match_joue=0 THEN 1 ELSE 0 END) sans,
        SUM(CASE WHEN match_joue=1 AND statut='en cours' AND maj < ? THEN 1 ELSE 0 END) avecAbandon,
        SUM(CASE WHEN match_joue=0 AND statut='en cours' AND maj < ? THEN 1 ELSE 0 END) sansAbandon
      FROM parties WHERE debut > ? AND ${C}`, now() - 2*864e5, now() - 2*864e5, now() - 30*864e5),
    /* L'issue du tout premier match de chaque carrière (mesurée depuis le 12/12/2026,
       quand ce match est devenu gagnable). */
    premierResultat: un(`SELECT
        SUM(CASE WHEN valeur='gagne' THEN 1 ELSE 0 END) gagne,
        SUM(CASE WHEN valeur='perdu' THEN 1 ELSE 0 END) perdu
      FROM evenements WHERE type='premier_match' AND quand > ?`, now() - 30*864e5),

    /* Ce qui paie les serveurs. */
    sponsorVu:   un(`SELECT COUNT(*) c FROM evenements WHERE type='sponsor_vu'`).c,
    sponsorClic: un(`SELECT COUNT(*) c FROM evenements WHERE type='sponsor_clic'`).c,
    partages:    un(`SELECT COUNT(*) c FROM evenements WHERE type='partage'`).c,
    /* Du site vers les applis : « quoi:où:téléphone », des personnes et non des touches (appli.js). */
    versAppli:   q(`SELECT valeur k, COUNT(DISTINCT joueur_id) n FROM evenements
                    WHERE type='appli' AND quand > ? GROUP BY k`, now() - 30 * 864e5),

    reussite: q(`SELECT
        SUM(CASE WHEN meilleur_rang<=10 THEN 1 ELSE 0 END) top10,
        SUM(CASE WHEN meilleur_rang<=100 THEN 1 ELSE 0 END) top100,
        SUM(chelems) chelems, AVG(saisons) saisons, AVG(titres) titres
      FROM parties WHERE meilleur_rang IS NOT NULL AND ${C}`)[0] || {},

    derniers: q(`SELECT p.id, j.pseudo, p.mode, p.debut, p.maj, p.statut, p.saisons,
                        p.meilleur_rang, p.titres, p.chelems, p.secondes, p.nation
                 FROM parties p LEFT JOIN joueurs j ON j.id=p.joueur_id
                 ORDER BY p.maj DESC LIMIT 40`),
    top: q(`SELECT j.pseudo, COUNT(*) parties, SUM(p.secondes) tps, MIN(p.meilleur_rang) best
            FROM parties p JOIN joueurs j ON j.id=p.joueur_id
            GROUP BY j.id ORDER BY tps DESC LIMIT 20`)
  };
}

/* ───────────── Rétention ─────────────
   Combien reviennent, et qui. On ne garde de chaque joueur que sa première et sa dernière
   trace : « revenu après N jours » veut dire « vu au moins une fois N jours ou plus après
   son arrivée ». Un joueur arrivé il y a trois jours n'entre pas dans le calcul à 7 jours.
   Avant le 12/12/2026, des robots comptaient comme des visiteurs : le parcours des nouveaux
   ne remonte pas plus loin. */
const ROBOTS_FILTRES = Date.UTC(2026, 11, 12, 15, 10), JOUR = 864e5, LENDEMAIN = 20 * 3600e3;
function retention(){
  const depuis = Math.max(now() - 30 * JOUR, ROBOTS_FILTRES);
  const js = q(`SELECT j.cree_le c, MAX(j.vu_le, COALESCE(p.maj, 0), COALESCE(e.q, 0)) v,
        COALESCE(NULLIF(j.appareil, ''), '?') appareil, LOWER(SUBSTR(COALESCE(j.langue, ''), 1, 2)) langue,
        COALESCE(p.n, 0) n, COALESCE(p.sec, 0) sec, COALESCE(p.saisons, 0) saisons, COALESCE(p.mj, 0) mj,
        (SELECT mode FROM parties WHERE joueur_id = j.id ORDER BY COALESCE(mode, '') = 'defi', debut LIMIT 1) mode,
        e.rapide, e.issue, f.q fin, f.valeur ecran
      FROM joueurs j
      LEFT JOIN (SELECT joueur_id, COUNT(*) n, MAX(maj) maj, SUM(secondes) sec, MAX(saisons) saisons, MAX(match_joue) mj
                   FROM parties GROUP BY joueur_id) p ON p.joueur_id = j.id
      LEFT JOIN (SELECT joueur_id, MAX(quand) q, MAX(type = 'depart_rapide') rapide,
                        MIN(CASE WHEN type = 'premier_match' THEN quand || ':' || valeur END) issue
                   FROM evenements GROUP BY joueur_id) e ON e.joueur_id = j.id
      LEFT JOIN (SELECT e.joueur_id, e.valeur, MAX(e.quand) q FROM evenements e JOIN joueurs k ON k.id = e.joueur_id
                  WHERE e.type = 'ecran' AND e.quand < k.cree_le + 108e5 GROUP BY e.joueur_id) f ON f.joueur_id = j.id`);
  const pct = (a, n) => n ? Math.round(a / n * 100) : null;
  const revenus = (l, delai) => { const m = l.filter(j => now() - j.c >= delai);
    return { n: m.length, r: m.filter(j => j.v - j.c >= delai).length }; };
  const lances = js.filter(j => j.n > 0);
  const ligne = (nom, l) => ({ nom, n: l.length, j1: revenus(l, LENDEMAIN), j7: revenus(l, 7 * JOUR), j30: revenus(l, 30 * JOUR) });

  /* Par semaine d'arrivée (du lundi au dimanche). */
  const lundi = t => { const d = new Date(t); d.setUTCHours(0, 0, 0, 0); return d.getTime() - ((d.getUTCDay() + 6) % 7) * JOUR; };
  const semaines = [];
  for (let k = 0, s = lundi(now()); k < 8; k++, s -= 7 * JOUR){
    const l = lances.filter(j => j.c >= s && j.c < s + 7 * JOUR);
    if (l.length) semaines.push(ligne('semaine du ' + new Date(s).toLocaleDateString('fr-FR', { day:'2-digit', month:'2-digit', timeZone:'UTC' }), l));
  }

  /* Le parcours des nouveaux : à chaque étape, combien restent. */
  const nv = js.filter(j => j.c >= depuis), nvl = nv.filter(j => j.n > 0);
  const etapes = [['sont arrivés sur le site', nv.length], ['ont lancé une carrière', nvl.length],
    ['ont joué un match', nvl.filter(j => j.mj).length], ['ont joué 2 minutes', nvl.filter(j => j.sec >= 120).length],
    ['ont joué 5 minutes', nvl.filter(j => j.sec >= 300).length], ['ont fini une saison', nvl.filter(j => j.saisons >= 1).length],
    ['ont joué 15 minutes', nvl.filter(j => j.sec >= 900).length], ['ont fini 5 saisons', nvl.filter(j => j.saisons >= 5).length]];

  /* Qui revient ? Selon ce qu'on sait du joueur dès sa première visite. */
  const mur = nvl.filter(j => now() - j.c >= LENDEMAIN);
  const duree = j => j.fin ? (j.fin - j.c) / 6e4 : 0;
  const issue = j => j.issue ? String(j.issue).split(':')[1] : null;
  const groupes = [
    ['Première visite', [['moins de 2 min', j => duree(j) < 2], ['2 à 10 min', j => duree(j) >= 2 && duree(j) < 10],
      ['10 à 30 min', j => duree(j) >= 10 && duree(j) < 30], ['plus de 30 min', j => duree(j) >= 30]]],
    ['Premier match', [['gagné', j => issue(j) === 'gagne'], ['perdu', j => issue(j) === 'perdu'],
      ['commencé, pas fini', j => !issue(j) && j.mj], ['pas joué', j => !issue(j) && !j.mj]]],
    ['Rythme', [['express', j => j.mode === 'express'], ['carrière complète', j => j.mode === 'full'], ['défi du jour seulement', j => j.mode === 'defi'], ['autre', j => !['express', 'full', 'defi'].includes(j.mode)]]],
    ['Création', [['départ rapide', j => j.rapide], ['choix détaillés', j => !j.rapide]]],
    ['Appareil', ['mobile', 'tablette', 'ordinateur'].map(a => [a, j => j.appareil === a])],
    ['Langue', ['fr', 'en', 'es', 'it', 'pt', 'de'].map(a => [a, j => j.langue === a]).concat([['autres', j => !['fr', 'en', 'es', 'it', 'pt', 'de'].includes(j.langue)]])]
  ].map(([titre, l]) => ({ titre, l: l.map(([nom, f]) => { const g = mur.filter(f); return { nom, n: g.length, r: g.filter(j => j.v - j.c >= LENDEMAIN).length }; }).filter(x => x.n) }));

  /* Où s'arrête la première visite de ceux qu'on n'a jamais revus. */
  const compter = l => { const o = {}; l.forEach(j => { const k = j.ecran || '(aucun écran)'; o[k] = (o[k] || 0) + 1; });
    return Object.entries(o).map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n).slice(0, 12); };
  const partis = nv.filter(j => now() - j.c >= LENDEMAIN && j.v - j.c < LENDEMAIN);
  const jours = q(`SELECT d, COUNT(*) n FROM (SELECT COUNT(DISTINCT CAST((quand + 36e5) / 864e5 AS INTEGER)) d FROM evenements
                     WHERE quand > ? AND joueur_id != '' GROUP BY joueur_id) GROUP BY d`, depuis);
  const parJours = [['1 seul jour', 1, 1], ['2 jours', 2, 2], ['3 à 5 jours', 3, 5], ['6 jours et plus', 6, 99]]
    .map(([k, a, b]) => ({ k, n: jours.filter(r => r.d >= a && r.d <= b).reduce((s, r) => s + r.n, 0) }));

  return { pct, depuis, total: ligne('depuis le début', lances), semaines, etapes, groupes, parJours,
           sansCarriere: compter(partis.filter(j => !j.n)), avecCarriere: compter(partis.filter(j => j.n && j.sec < 300)),
           nbSans: partis.filter(j => !j.n).length, nbAvec: partis.filter(j => j.n && j.sec < 300).length };
}
function retentionHtml(barres){
  const r = retention(), le = t => new Date(t).toLocaleDateString('fr-FR', { day:'2-digit', month:'2-digit' });
  const part = x => x.n ? `<b>${r.pct(x.r, x.n)} %</b> <span style="color:#7C9A8A">${x.r} / ${x.n}</span>` : '<span style="color:#7C9A8A">trop tôt</span>';
  const max = Math.max(1, r.etapes[0][1]), totalJ = r.parJours.reduce((s, x) => s + x.n, 0);
  return `<h2 id="retention">Rétention — combien reviennent (joueurs ayant lancé une carrière)</h2>
<table><tr><th>Arrivés</th><th>Joueurs</th><th>Revenus le lendemain ou après</th><th>Après 7 jours ou plus</th><th>Après 30 jours ou plus</th></tr>
${[...r.semaines, r.total].map(l => `<tr><td>${l.nom}</td><td>${l.n}</td><td>${part(l.j1)}</td><td>${part(l.j7)}</td><td>${part(l.j30)}</td></tr>`).join('')}</table>
<h2>Le parcours des nouveaux (arrivés depuis le ${le(r.depuis)})</h2>
${r.etapes.map(([k, n]) => `<div class="l"><span>${k}</span><span class="b"><i style="width:${Math.round(n / max * 100)}%"></i></span><span class="v">${n} · ${Math.round(n / max * 100)} %</span></div>`).join('')}
<h2>Qui revient un autre jour ? (mêmes nouveaux)</h2>
<table><tr><th></th><th></th><th>Joueurs</th><th>Revenus un autre jour</th></tr>
${r.groupes.map(g => g.l.map((x, i) => `<tr><td>${i ? '' : '<b>' + g.titre + '</b>'}</td><td>${x.nom}</td><td>${x.n}</td><td>${part(x)}</td></tr>`).join('')).join('')}</table>
<h2>Sur combien de jours différents ils jouent (depuis le ${le(r.depuis)})</h2>${barres(r.parJours, 'k', totalJ)}
<h2>Jamais revus, sans avoir lancé de carrière : leur dernier écran (${r.nbSans})</h2>${barres(r.sansCarriere, 'k', r.nbSans)}
<h2>Jamais revus, partis avant 5 minutes de jeu : leur dernier écran (${r.nbAvec})</h2>${barres(r.avecCarriere, 'k', r.nbAvec)}`;
}

/* ───────────── Tableau de bord ───────────── */
function dureeTxt(s){
  s = Math.round(s || 0);
  if (s < 60) return s + ' s';
  if (s < 3600) return Math.floor(s / 60) + ' min ' + (s % 60) + ' s';
  return Math.floor(s / 3600) + ' h ' + Math.floor((s % 3600) / 60) + ' min';
}
/* La file des pseudos signalés, à traiter sous 24 h (engagement pris auprès d'Apple). */
function moderationHtml(){
  const file = q(`SELECT h, COUNT(DISTINCT par) n, GROUP_CONCAT(DISTINCT motif) motifs, MIN(quand) premier,
                         (SELECT pseudo FROM signalements s2 WHERE s2.h=s.h ORDER BY quand DESC LIMIT 1) pseudo
                    FROM signalements s WHERE traite=0 GROUP BY h ORDER BY premier ASC LIMIT 200`);
  const masq = q('SELECT h, quand, auto FROM masques ORDER BY quand DESC LIMIT 200');
  const bouton = (h, a, txt) => `<form method="post" action="/admin/moderer" style="display:inline">
    <input type="hidden" name="h" value="${esc(h)}"><input type="hidden" name="a" value="${a}">
    <button style="background:#1E4433;color:#E8F0F4;border:0;border-radius:6px;padding:4px 9px;cursor:pointer">${txt}</button></form>`;
  return `<h2 id="moderation" style="border-top:0;margin-top:0">Modération des pseudos — ${file.length} signalement(s) à traiter</h2>
  ${file.length ? `<table><tr><th>Pseudo</th><th>Motifs</th><th>Signalants</th><th>Depuis</th><th>État</th><th></th></tr>
    ${file.map(r => `<tr><td><b>${esc(r.pseudo || '—')}</b></td><td>${esc(r.motifs)}</td><td>${r.n}</td>
      <td>${new Date(r.premier).toLocaleString('fr-FR')}</td><td>${masques.has(r.h) ? '<span class="no">masqué</span>' : 'visible'}</td>
      <td>${bouton(r.h, 'masquer', 'Masquer')} ${bouton(r.h, 'ignorer', 'Pseudo correct')}</td></tr>`).join('')}</table>`
    : '<div class="vide">Aucun signalement en attente.</div>'}
  ${masq.length ? `<details style="margin-top:10px"><summary style="cursor:pointer;color:#7C9A8A">${masq.length} joueur(s) masqué(s)</summary>
    <table>${masq.map(r => `<tr><td>${esc(r.h)}</td><td>${new Date(r.quand).toLocaleString('fr-FR')}</td>
      <td>${r.auto ? 'automatique' : 'décidé'}</td><td>${bouton(r.h, 'retablir', 'Rétablir')}</td></tr>`).join('')}</table></details>` : ''}`;
}

/* Combien voient les boutons vers les applis, combien les touchent, combien vont à la boutique. */
function versAppliHtml(s){
  const n = (quoi, lieu, os) => s.versAppli.filter(r => { const [a, b, c] = String(r.k).split(':');
    return a === quoi && (!lieu || b === lieu) && (!os || c === os); }).reduce((t, r) => t + r.n, 0);
  const lieux = [['accueil', 'Accueil'], ['defaite', 'Après une défaite'], ['saison', 'Fin de saison'], ['ordinateur', 'Ordinateur (accueil)']];
  return `<table><tr><th>Où</th><th>Vu</th><th>Bouton touché</th><th>Partis à la boutique</th><th>dont iPhone</th><th>dont Android</th></tr>
    ${lieux.map(([l, nom]) => { const v = n('vu', l), c = n('clic', l), b = n('boutique', l);
      return `<tr><td>${nom}</td><td>${l === 'ordinateur' ? '—' : v}</td><td>${l === 'ordinateur' ? '—' : c + (v ? ' · ' + Math.round(c / v * 100) + ' %' : '')}</td>
        <td><b class="ok">${b}</b></td><td>${n('boutique', l, 'ios')}</td><td>${n('boutique', l, 'android')}</td></tr>`; }).join('')}</table>
  <div class="grid" style="margin-top:12px">
    <div class="k"><b>${n('navigateur')}</b><span>sur téléphone, ont préféré le navigateur</span></div>
    <div class="k"><b>${n('sauve')}</b><span>carrières sauvegardées pour l'appli</span></div>
    <div class="k"><b>${n('retrouver')}</b><span>« retrouver ma carrière » dans l'appli</span></div>
    <div class="k"><b>${n('ferme')}</b><span>rappels fermés</span></div>
  </div>`;
}

function admin(){
  const s = stats();
  const barres = (list, cle, tot) => list.map(r => {
    const pct = tot ? Math.round(r.n / tot * 100) : 0;
    return `<div class="l"><span>${esc(r[cle])}</span>
      <span class="b"><i style="width:${pct}%"></i></span>
      <span class="v">${r.n} · ${pct} %</span></div>`;
  }).join('') || '<div class="vide">aucune donnée</div>';

  const maxJ = Math.max(1, ...s.parJour.map(r => r.n));
  const ctr = s.sponsorVu ? (s.sponsorClic / s.sponsorVu * 100).toFixed(1) : '0.0';

  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Vamonos Tennis — administration</title><style>
*{box-sizing:border-box} body{margin:0;background:#0B1A13;color:#E8F0F4;
  font:14px/1.5 "Segoe UI",system-ui,sans-serif;padding:22px}
h1{font-size:20px;margin:0 0 4px} .sub{color:#7C9A8A;font-size:12px;margin-bottom:22px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:12px;margin-bottom:26px}
.k{background:#122A1E;border:1px solid #1E4433;border-radius:12px;padding:14px}
.k b{display:block;font-size:26px;color:#4AC878;font-weight:700}
.k span{font-size:10.5px;letter-spacing:.09em;text-transform:uppercase;color:#7C9A8A}
h2{font-size:12px;letter-spacing:.13em;text-transform:uppercase;color:#7C9A8A;
  margin:26px 0 10px;border-top:1px solid #1E4433;padding-top:14px}
.l{display:grid;grid-template-columns:170px 1fr 110px;gap:10px;align-items:center;padding:3px 0;font-size:13px}
.b{height:8px;background:#0E2118;border-radius:4px;overflow:hidden}
.b i{display:block;height:100%;background:linear-gradient(90deg,#4AC878,#1D6B47)}
.v{text-align:right;color:#7C9A8A;font-size:12px}
table{width:100%;border-collapse:collapse;font-size:12.5px}
th{text-align:left;color:#7C9A8A;font-weight:600;font-size:10.5px;letter-spacing:.08em;
  text-transform:uppercase;padding:7px 8px;border-bottom:1px solid #1E4433}
td{padding:7px 8px;border-bottom:1px solid #14291E}
tr:hover td{background:#102419}
.jours{display:flex;gap:3px;align-items:flex-end;height:90px;margin-top:8px}
.jours div{flex:1;background:#1D6B47;border-radius:3px 3px 0 0;min-height:2px;position:relative}
.jours div:hover{background:#4AC878}
.vide{color:#5B7568;font-size:12.5px;padding:8px 0}
.ok{color:#4AC878} .no{color:#E06B5B}
</style></head><body>
<h1>Vamonos Tennis — administration</h1>
<p><a href="/admin/sauvegarde" style="color:#4AC878">Télécharger une sauvegarde de la base</a> — à faire de temps en temps et à garder hors du serveur.</p>
<div class="sub">Données au ${new Date().toLocaleString('fr-FR')} · base ${path.basename(DB_PATH)}</div>
${moderationHtml()}

<div class="grid">
  <div class="k"><b>${s.joueurs}</b><span>joueurs</span></div>
  <div class="k"><b>${s.parties}</b><span>parties lancées</span></div>
  <div class="k"><b>${s.finies}</b><span>parties terminées</span></div>
  <div class="k"><b>${s.abandon} %</b><span>abandon</span></div>
  <div class="k"><b>${dureeTxt(s.dureeMoy)}</b><span>durée moyenne</span></div>
  <div class="k"><b>${dureeTxt(s.dureeMed)}</b><span>durée médiane</span></div>
  <div class="k"><b>${s.actifs1}</b><span>actifs 24 h</span></div>
  <div class="k"><b>${s.actifs7}</b><span>actifs 7 jours</span></div>
</div>

<h2>Partenaire — ce qui paie les serveurs</h2>
<div class="grid">
  <div class="k"><b>${s.sponsorVu}</b><span>bannière affichée</span></div>
  <div class="k"><b class="${s.sponsorClic ? 'ok' : 'no'}">${s.sponsorClic}</b><span>clics</span></div>
  <div class="k"><b>${ctr} %</b><span>taux de clic</span></div>
  <div class="k"><b>${s.partages}</b><span>partages</span></div>
</div>

${retentionHtml(barres)}

<h2>Du site vers les applis (30 jours, en personnes)</h2>
${versAppliHtml(s)}

<h2>Parties par jour (30 derniers jours)</h2>
<div class="jours">${s.parJour.map(r =>
  `<div style="height:${Math.round(r.n / maxJ * 100)}%" title="${r.j} — ${r.n}"></div>`).join('') || ''}</div>
${s.parJour.length ? '' : '<div class="vide">aucune donnée</div>'}

<h2>Mode choisi</h2>${barres(s.modes, 'k', s.parties)}
<h2>Appareil</h2>${barres(s.appareils, 'k', s.joueurs)}
<h2>Style de jeu</h2>${barres(s.styles, 'k', s.parties)}
<h2>Formation</h2>${barres(s.origines, 'k', s.parties)}
<h2>Nations les plus choisies</h2>${barres(s.nations, 'k', s.parties)}

<h2>Où les gens décrochent (parties abandonnées, par saison atteinte)</h2>
${barres(s.abandons.map(r => ({ k:'saison ' + r.s, n:r.n })), 'k',
         s.abandons.reduce((a, r) => a + r.n, 0))}

<h2>Le tunnel de création — jusqu'où vont les nouveaux (30 jours)</h2>
${barres(s.tunnel.map(r => ({ k:r.k.replace('creation:',''), n:r.n })), 'k',
         Math.max(1, ...s.tunnel.map(r => r.n)))}

<h2>Dernier écran vu par ceux qui partent en saison 0</h2>
${barres(s.ecrans, 'k', s.ecrans.reduce((a, r) => a + r.n, 0))}

<h2>Le premier match — jouer à la main change-t-il la rétention ?</h2>
<div class="grid">
  <div class="k"><b>${s.premierMatch.avec || 0}</b><span>ont joué un match</span></div>
  <div class="k"><b>${s.premierMatch.avec ? Math.round((s.premierMatch.avecAbandon||0)/s.premierMatch.avec*100) : 0} %</b><span>abandon parmi eux</span></div>
  <div class="k"><b>${s.premierMatch.sans || 0}</b><span>jamais joué de match</span></div>
  <div class="k"><b class="no">${s.premierMatch.sans ? Math.round((s.premierMatch.sansAbandon||0)/s.premierMatch.sans*100) : 0} %</b><span>abandon parmi eux</span></div>
  <div class="k"><b>${s.premierResultat.gagne || 0} / ${(s.premierResultat.gagne || 0) + (s.premierResultat.perdu || 0)}</b><span>premier match gagné (30 j)</span></div>
</div>

<h2>Réussite des joueurs</h2>
<div class="grid">
  <div class="k"><b>${s.reussite.top100 || 0}</b><span>ont vu le top 100</span></div>
  <div class="k"><b>${s.reussite.top10 || 0}</b><span>ont vu le top 10</span></div>
  <div class="k"><b>${s.reussite.chelems || 0}</b><span>Grands Chelems</span></div>
  <div class="k"><b>${(s.reussite.saisons || 0).toFixed(1)}</b><span>saisons / partie</span></div>
</div>

<h2>Les 40 dernières parties</h2>
<table><tr><th>Pseudo</th><th>Mode</th><th>Statut</th><th>Saisons</th><th>Meilleur</th>
<th>Titres</th><th>GC</th><th>Temps</th><th>Vu</th></tr>
${s.derniers.map(r => `<tr>
  <td>${esc(r.pseudo || '—')}</td><td>${esc(r.mode || '—')}</td>
  <td>${esc(r.statut)}</td><td>${r.saisons || 0}</td>
  <td>${r.meilleur_rang ? '#' + r.meilleur_rang : '—'}</td>
  <td>${r.titres || 0}</td><td>${r.chelems || 0}</td>
  <td>${dureeTxt(r.secondes)}</td>
  <td>${new Date(r.maj).toLocaleString('fr-FR')}</td></tr>`).join('')
  || '<tr><td colspan="9" class="vide">aucune partie</td></tr>'}
</table>

<h2>Joueurs les plus assidus</h2>
<table><tr><th>Pseudo</th><th>Parties</th><th>Temps total</th><th>Meilleur rang</th></tr>
${s.top.map(r => `<tr><td>${esc(r.pseudo || '—')}</td><td>${r.parties}</td>
  <td>${dureeTxt(r.tps)}</td><td>${r.best ? '#' + r.best : '—'}</td></tr>`).join('')
  || '<tr><td colspan="4" class="vide">aucun joueur</td></tr>'}
</table>
</body></html>`;
}

/* ───────────── Plomberie ───────────── */
const esc = t => String(t == null ? '' : t)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const json = (res, code, o) => { res.writeHead(code, { 'Content-Type':'application/json; charset=utf-8' });
                                 res.end(JSON.stringify(o)); };
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml',
  '.png':'image/png', '.woff2':'font/woff2', '.jpg':'image/jpeg', '.ico':'image/x-icon', '.xml':'application/xml',
  '.txt':'text/plain; charset=utf-8' };

function autorise(req){
  if (!ADMIN_MDP) return false;          // tableau de bord non configuré : accès fermé
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return false;
  const [, mdp] = Buffer.from(h.slice(6), 'base64').toString().split(':');
  // Comparaison à durée constante : on ne veut pas fuiter le mot de passe caractère par caractère.
  const a = Buffer.from(String(mdp || '')), b = Buffer.from(ADMIN_MDP);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* Le jeu pèse 1 Mo de texte, trois fois moins une fois compressé : c'est l'attente d'une
   première visite au téléphone. Chaque fichier n'est compressé qu'une fois. */
const comprimes = new Map();
function compresse(f, data){
  const c = comprimes.get(f);
  if (c && c.source.equals(data)) return c.gz;
  const gz = zlib.gzipSync(data);
  comprimes.set(f, { source: data, gz });
  return gz;
}

http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);

  if (url.startsWith('/api/')){
    if (url === '/api/compte/sauvegarde') return sauvegarde(req, res);
    if (['/api/classement', '/api/defi', '/api/config', '/api/ligue', '/api/ligues'].includes(url) && req.method === 'GET'){
      const qs = {}; (req.url.split('?')[1] || '').split('&').forEach(p => { const [k, v] = p.split('='); if (k) qs[decodeURIComponent(k)] = decodeURIComponent(v || ''); });
      try { return api(req, res, url, qs); } catch (e){ return json(res, 500, { erreur:e.message }); }
    }
    if (req.method !== 'POST') return json(res, 405, { erreur:'POST attendu' });
    let corps = '';
    const plafond = url === '/api/compte/profil' ? PROFIL_MAX + 2000 : 8000;
    req.on('data', ch => { corps += ch; if (corps.length > plafond) req.destroy(); });
    req.on('end', () => {
      let d = null;
      try { d = JSON.parse(corps || '{}'); } catch (e){ return json(res, 400, { erreur:'json' }); }
      try { api(req, res, url, d); } catch (e){ json(res, 500, { erreur:e.message }); }
    });
    return;
  }

  if (url === '/admin/sauvegarde'){
    if (!ADMIN_MDP || !autorise(req)){
      res.writeHead(401, { 'WWW-Authenticate':'Basic realm="Vamonos Tennis"' });
      return res.end('Accès réservé');
    }
    try {
      fs.mkdirSync(DOSSIER_SAUV, { recursive: true });
      const f = copieBase(path.join(DOSSIER_SAUV, 'telechargement.db'));
      res.writeHead(200, { 'Content-Type':'application/octet-stream', 'Cache-Control':'no-store',
        'Content-Disposition':'attachment; filename="vamonos-' + jour(now()) + '.db"' });
      return fs.createReadStream(f).pipe(res);
    } catch (e){ return json(res, 500, { erreur: e.message }); }
  }
  if (url === '/admin/moderer' && req.method === 'POST'){
    if (!ADMIN_MDP || !autorise(req)){ res.writeHead(401, { 'WWW-Authenticate':'Basic realm="Vamonos Tennis"' }); return res.end('Accès réservé'); }
    // Un formulaire d'un autre site ne doit pas pouvoir agir avec les identifiants retenus par le navigateur.
    const origine = req.headers.origin || '';
    if (origine && origine.replace(/^https?:\/\//, '') !== req.headers.host){ res.writeHead(403); return res.end('Origine refusée'); }
    let corps = '';
    req.on('data', ch => { corps += ch; if (corps.length > 2000) req.destroy(); });
    req.on('end', () => {
      const p = new URLSearchParams(corps);
      const h = String(p.get('h') || '').replace(/[^0-9a-f]/g, '').slice(0, 16), a = p.get('a');
      if (h.length === 16){
        if (a === 'masquer'){ run('INSERT OR REPLACE INTO masques (h, quand, auto) VALUES (?,?,0)', h, now()); run('UPDATE signalements SET traite=1 WHERE h=?', h); }
        if (a === 'ignorer'){ run('DELETE FROM masques WHERE h=?', h); run('UPDATE signalements SET traite=1 WHERE h=?', h); }
        if (a === 'retablir') run('DELETE FROM masques WHERE h=?', h);
        chargerMasques();
      }
      res.writeHead(303, { Location: '/admin#moderation' }); res.end();
    });
    return;
  }
  if (url === '/admin' || url === '/admin/'){
    if (!ADMIN_MDP){
      res.writeHead(503, { 'Content-Type':'text/plain; charset=utf-8' });
      return res.end('Tableau de bord non configuré.\n\n'
        + 'Ajoutez la variable d\'environnement ADMIN_MDP puis redéployez.\n'
        + 'Le jeu, lui, fonctionne : les statistiques sont bien collectées en attendant.');
    }
    if (!autorise(req)){
      res.writeHead(401, { 'WWW-Authenticate':'Basic realm="Vamonos Tennis"' });
      return res.end('Accès réservé');
    }
    res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store' });
    return res.end(admin());
  }

  // Accueil par langue, robots.txt et sitemap.xml (voir seo.js).
  if (req.method === 'GET' && SEO.servir(req, res, url, DIR)) return;

  let rel = url === '/' || url === '' ? '/index.html' : url;
  const f = path.join(DIR, path.normalize(rel).replace(/^([.][.][/\\])+/, ''));
  if (!f.startsWith(DIR)) { res.writeHead(403).end('Interdit'); return; }
  // Jamais de base ni de sauvegarde servie comme un fichier du site.
  if (path.basename(f) === path.basename(DB_PATH) || /\.db(-wal|-shm)?$/i.test(f)
      || f.startsWith(DOSSIER_SAUV + path.sep)) { res.writeHead(403).end('Interdit'); return; }

  fs.readFile(f, (err, data) => {
    if (err){ res.writeHead(404, { 'Content-Type':'text/plain; charset=utf-8' })
                 .end('Introuvable : ' + rel); return; }
    const type = MIME[path.extname(f).toLowerCase()] || 'application/octet-stream';
    const tetes = { 'Content-Type': type, 'Cache-Control': 'no-cache' };
    if (/^(text|application\/(json|xml))/.test(type) && data.length > 1024){
      tetes.Vary = 'Accept-Encoding';
      if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')){
        tetes['Content-Encoding'] = 'gzip'; data = compresse(f, data);
      }
    }
    res.writeHead(200, tetes);
    res.end(data);
  });
}).listen(PORT, () => {
  console.log('VAMONOS TENNIS  →  http://localhost:' + PORT);
  console.log('administration  →  http://localhost:' + PORT + '/admin   (mot de passe : ' + ADMIN_MDP + ')');
  console.log('base            →  ' + DB_PATH);
});
