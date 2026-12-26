/* ══════════════════════════════════════════════════════════════════════════
   VAMONOS TENNIS — Carrière du joueur
   Entraînement, corps, blessures, staff, argent, inscriptions, tournois.
   ══════════════════════════════════════════════════════════════════════════ */

const Career = (() => {

const clamp = (v,a,b) => v<a?a:v>b?b:v;
const R = () => (typeof Alea !== 'undefined' ? Alea.R() : Math.random());
const ri = (a,b) => Math.floor(a + R()*(b-a+1));
const rand = (a,b) => a + R()*(b-a);
const pick = a => a[Math.floor(R()*a.length)];

/* ───────────── Formatage ───────────── */
function money(m){
  if (m == null) return '—';
  const abs = Math.abs(m);
  if (abs >= 1)     return (Math.round(m*100)/100).toFixed(abs >= 10 ? 1 : 2).replace('.', ',') + ' M€';
  if (abs >= 0.001) return Math.round(m*1000) + ' k€';
  return Math.round(m*1000000) + ' €';
}

/* ───────────── Création ───────────── */
/* Difficulté : un handicap de niveau appliqué au seul joueur humain en match,
   et un multiplicateur de score en contrepartie. Réglé sur des carrières
   simulées : à 2 points, un pilote automatique ne voit plus le top 10. */
const DIFFS = [
  { id:0, name:'Normal',    h:0,   mult:1 },
  { id:1, name:'Difficile', h:1.5, mult:1.3 },
  { id:2, name:'Légende',   h:3,   mult:1.7 }
];
/* Main et revers : un petit relief, pas un avantage. Droitier à deux mains = neutre. */
function jeuDe(look){
  const j = { srv:0, ret:0, rally:0, net:0 };
  if (!look) return j;
  if (look.main === 'G'){ j.srv += 1; j.rally -= 0.5; }
  if (look.revers === 1){ j.net += 1.5; j.ret -= 1; }
  return j;
}
function create(opt){
  const w = World.create({ gender: opt.gender });

  const me = World.makePlayer({
    nation: opt.nation, style: opt.style, gender: opt.gender,
    age: BAL.ageStart, isHuman: true,
    name: opt.name,
    pot: null, originSurf: opt.origin.surf
  });
  me.attrs = Object.assign({}, opt.origin.attrs);
  const rawPot = R() < BAL.prodigyChance
    ? ri(BAL.prodigyPot[0], BAL.prodigyPot[1])
    : Math.round(BAL.potMin + (BAL.playerPotSpread || BAL.potSpread) * Math.pow(R(), BAL.playerPotCurve));
  me.pot = clamp(rawPot + (opt.origin.potBonus||0) + (opt.style.potBonus||0), 50, 99);
  me.origin = opt.origin;
  World.refreshLevel(me);
  World.joinPlayer(w, me);

  const body = {}; BODY_PARTS.forEach(b => body[b.k] = 100);

  const c = {
    world: w, me,
    money: BAL.startMoney + (opt.origin.money || 0),
    earned: 0, spent: 0,
    staff: { coach:'c1', fit:'f0', physio:'p0', mental:'m0', agent:'a0' },
    body, fitness: 100, moral: 66, rep: opt.origin.rep || 6, disc: 50,
    sponsors: [],
    entries: {},            // week -> tournament id
    inbox: [],
    seasons: [],
    seasonLog: { w:0, l:0, pts:0, prize:0, titles:[], surfs:[], injuries:0, injWeeks:0 },
    traits: [], flags: {}, badges: [], usedEvents: [],
    h2h: {},
    // Bilans détaillés : le jeu les calculait sans jamais les garder.
    recSurf: { clay:{w:0,l:0}, hard:{w:0,l:0}, grass:{w:0,l:0} },
    recTier: {},
    tour: null,             // tournoi en cours
    match: null,            // match en cours
    lastResults: [],
    weekLog: [],
    retired: false,
    careerPrize: 0, careerSponsor: 0,
    weeksNo1: 0, yearEndNo1: 0, top10Seasons: 0,
    slamFinals: 0, davis: 0, medals: 0, olympic: 0,
    awards: {}
  };
  c.flagsAt = {};
  if (opt.origin.flag){ c.flags[opt.origin.flag] = true; c.flagsAt[opt.origin.flag] = w.year; }
  c.diff = (DIFFS[opt.diff] ? opt.diff : 0);
  me.handicap = DIFFS[c.diff].h;
  // L'hygiene de vie choisie a la creation faconne discipline, fraicheur et plafond.
  if (opt.lifestyle){
    c.lifestyle = opt.lifestyle.id;
    applyFx(c, opt.lifestyle.fx);
    if (opt.lifestyle.potBonus) me.pot = clamp(me.pot + opt.lifestyle.potBonus, 50, 99);
  }

  // Le rival de génération : un junior du même âge, au potentiel voisin.
  const rivals = w.players.filter(p => !p.isHuman && p.age <= 18);
  c.rival = rivals.sort((a,b) => Math.abs(b.pot - me.pot) - Math.abs(a.pot - me.pot)).pop()
            || pick(w.players);
  c.rival.isRival = true;

  makeObjective(c);
  say(c, tx('Bienvenue sur le circuit'), tx('Vous voilà professionnel, {n} semaines de tournois par an devant vous et {m} sur le compte. Le classement mondial ne connaît pas votre nom. Pour l\'instant.', { n: World.W, m: money(c.money) }));
  return c;
}

/* ───────────── Boîte de réception ───────────── */
/* Texte traduisible : la phrase française sert de clé, les {x} sont remplis ensuite.
   Sans dictionnaire (français, harnais de test), la phrase reste telle quelle. */
function tx(fr, v){
  let s = (typeof TR === 'function') ? TR(fr) : fr;
  if (v) for (const k in v) s = s.split('{' + k + '}').join(v[k]);
  return s;
}
function say(c, title, body, kind){
  c.inbox.unshift({ title, body, kind: kind || 'info',
                    week: c.world.week, year: c.world.year, read:false });
  if (c.inbox.length > 60) c.inbox.length = 60;
}
function unread(c){ return c.inbox.filter(m => !m.read).length; }

/* ───────────── Staff ───────────── */
function staffOf(c, role){ return STAFF[role].find(s => s.id === c.staff[role]); }
function staffFx(c, key){
  let v = key === 'train' || key === 'phys' || key === 'recover' || key === 'rehab'
       || key === 'injury' || key === 'sponsor' ? 1 : 0;
  STAFF_ROLES.forEach(r => {
    const s = staffOf(c, r.k); if (!s || !s.fx) return;
    const x = s.fx[key]; if (x == null) return;
    if (typeof v === 'number' && (key==='train'||key==='phys'||key==='recover'||key==='rehab'||key==='injury'||key==='sponsor')) v *= x;
    else v += x;
  });
  return v;
}
/* Les traits de caractère : leurs effets sont écrits dans TRAITS (data.js). La somme
   pour les bonus, le produit pour les multiplicateurs (croissance, sponsors). */
function traitFx(c, key){
  const mult = key === 'growth' || key === 'sponsor';
  return c.traits.reduce((v, id) => {
    const x = TRAITS[id] && TRAITS[id][key]; return x == null ? v : mult ? v * x : v + x;
  }, mult ? 1 : 0);
}
/* Le plafond de progression réellement atteignable : le talent, plus ce que
   l'encadrement en tire. Un joueur seul dans son coin n'ira jamais au bout de ce
   qu'il avait ; bien entouré, il dépasse un peu ce que son talent laissait prévoir. */
/* Un attribut peut depasser un peu le plafond general — on a tous un coup
   meilleur que le reste de notre jeu — mais de peu. A +9, les huit attributs
   convergeaient tous vers plafond+9 et le NIVEAU lui-meme depassait le plafond
   de huit points : un joueur cense culminer a 81 finissait a 88, et le titre
   mondial tombait dans une carriere sur cinq. */
const ATTR_MARGE = 3;

function effPot(c){
  // Le talent reste le facteur dominant : l'encadrement ne peut pas ajouter plus de
  // 4 points. Sans ce garde-fou, un joueur bien entouré passait au-dessus du n°5
  // mondial simulé et le titre suprême tombait dans une carrière sur cinq.
  const bonus = clamp(staffFx(c, 'ceiling'), -6, 4);
  return clamp(c.me.pot + bonus, 40, 99);
}

/* Applique une formule d'encadrement : pour chaque rôle, le meilleur profil que la
   formule autorise ET que les finances et le classement permettent. On redescend
   d'un cran tant que ça ne passe pas, donc une formule ambitieuse ne met jamais en
   faillite : elle recrute simplement moins haut que son intitulé. */
function applyStaffPack(c, packId){
  const pack = STAFF_PACKS.find(p => p.id === packId) || STAFF_PACKS[1];
  STAFF_ROLES.forEach(r => {
    const voulus = STAFF[r.k].filter(s => s.lvl <= pack.max)
                             .slice().sort((a, b) => b.lvl - a.lvl);
    // On ne garde pas un titulaire devenu hors de portée : sans ce test, un joueur
    // ruiné et retombé au classement conservait indéfiniment son staff de luxe.
    const ok = voulus.find(s => !canHire(c, r.k, s));
    if (ok) c.staff[r.k] = ok.id;
    else c.staff[r.k] = STAFF[r.k][0].id;
  });
  c.staffPack = packId;
  return c.staff;
}

/* La formule qui correspond à l'équipe actuellement en poste. */
function currentStaffPack(c){
  const lvlMax = Math.max(...STAFF_ROLES.map(r => (staffOf(c, r.k) || { lvl:0 }).lvl));
  if (c.staffPack) return c.staffPack;
  return (STAFF_PACKS.find(p => p.max >= lvlMax) || STAFF_PACKS[3]).id;
}

/* Un axe de travail devient un bloc concret : celui dont les attributs sont le
   plus en retard par rapport au plafond, pondéré par le style de jeu. */
function trainingForAxis(c, axisId){
  const axis = TRAIN_AXES.find(a => a.id === axisId);
  if (!axis) return axisId;                       // un id de bloc passé directement
  const cap = effPot(c) + ATTR_MARGE;
  let best = axis.of[0], bestScore = -1e9;
  axis.of.forEach(id => {
    const tr = TRAININGS.find(t => t.id === id);
    if (!tr || !tr.attrs.length) return;
    const retard = tr.attrs.reduce((s, k) => s + (cap - c.me.attrs[k]), 0) / tr.attrs.length;
    const poids  = tr.attrs.reduce((s, k) => s + (c.me.style.w[k] || 0.1), 0) / tr.attrs.length;
    const score = retard * (0.6 + poids * 2.5);
    if (score > bestScore){ bestScore = score; best = id; }
  });
  return best;
}

function weeklyCost(c){
  let v = BAL.weeklyBase;
  STAFF_ROLES.forEach(r => { const s = staffOf(c, r.k); if (s) v += s.cost; });
  return v;
}
function canHire(c, role, s){
  if (s.minRank && c.me.rank > s.minRank) return tx('Classement insuffisant');
  if (weeklyCost(c) - staffOf(c, role).cost + s.cost > c.money / 8 && s.cost > 0)
    return tx('Trop cher pour vos finances');
  return null;
}

/* ───────────── Corps et blessures ───────────── */
function bodyAvg(c){
  let s = 0; BODY_PARTS.forEach(b => s += c.body[b.k]);
  return s / BODY_PARTS.length;
}
function weakestPart(c){
  return BODY_PARTS.slice().sort((a,b) => c.body[a.k] - c.body[b.k])[0];
}

function stressBody(c, load, focusAttrs){
  BODY_PARTS.forEach(b => {
    const hit = b.from.some(k => focusAttrs.includes(k)) ? 1.9 : 0.55;
    c.body[b.k] = clamp(c.body[b.k] - load * hit * 0.55, 0, 100);
  });
}
function healBody(c, mult){
  const rec = staffFx(c, 'recover');
  BODY_PARTS.forEach(b => {
    c.body[b.k] = clamp(c.body[b.k] + 1.6 * b.heal * rec * mult, 0, 100);
  });
}

function rollInjury(c, extra){
  const part = weakestPart(c);
  const cond = c.body[part.k];
  // Un risque plancher : meme le joueur le mieux suivi se blesse un jour.
  // Calibre sur le circuit reel : 5 a 12 % des semaines perdues sur blessure.
  let risk = 0.0030 + (100 - cond) / 100 * 0.016 + (c.fitness < 40 ? 0.007 : 0);
  risk *= staffFx(c, 'injury') * (1 + (extra || 0));
  risk *= c.traits.includes('glass') ? 1.7 : 1;
  risk *= c.traits.includes('iron') ? 0.55 : 1;
  risk *= 1 + Math.max(0, c.me.age - 29) * 0.10;
  if (R() > risk) return null;

  const roll = R();
  const lvl = roll < .50 ? INJURY_LEVELS[0] : roll < .80 ? INJURY_LEVELS[1]
            : roll < .95 ? INJURY_LEVELS[2] : INJURY_LEVELS[3];
  const weeks = Math.max(1, Math.round(ri(lvl.weeks[0], lvl.weeks[1]) / staffFx(c, 'rehab')));
  c.body[part.k] = clamp(c.body[part.k] - lvl.damage, 0, 100);
  c.me.injuredUntil = Math.max(c.me.injuredUntil, c.world.absWeek + weeks);
  c.me.injury = { part: part.k, name: part.name, level: lvl.id, label: lvl.name, weeks, total: weeks };
  c.seasonLog.injuries = (c.seasonLog.injuries || 0) + 1;
  c.seasonLog.injWeeks = (c.seasonLog.injWeeks || 0) + weeks;
  say(c, tx('Blessure — {z}', { z: part.name.toLowerCase() }),
      lvl.label + ' ' + tx('Indisponibilité estimée : {n} semaine(s).', { n: weeks }) + ' ' +
      (lvl.damage > 12 ? tx('Cette zone gardera des séquelles.') : tx('Rien d\'irréparable si vous respectez le protocole.')),
      'bad');
  // Les points de la période ne seront pas défendus.
  return c.me.injury;
}

function isInjured(c){ return c.me.injuredUntil > c.world.absWeek; }
function injuryWeeksLeft(c){ return Math.max(0, c.me.injuredUntil - c.world.absWeek); }

/* ───────────── Progression du joueur ───────────── */
function trajFactor(age, peak){
  const d = age - peak;
  if (d <= -8) return 1.50;
  if (d <= -6) return 1.30;
  if (d <= -4) return 1.05;
  if (d <= -2) return 0.72;
  if (d <=  0) return 0.38;
  if (d <=  2) return 0.10;
  // Jamais zéro : à 30 ans passés on ne construit plus, mais on entretient.
  // Un facteur nul rendait l'entraînement littéralement mort — sans un mot —
  // et le joueur croyait le jeu cassé. Ce plancher permet de freiner le déclin
  // d'un attribut travaillé, pas de l'inverser.
  return 0.05;
}

function train(c, trainingId, intensityId){
  const tr = TRAININGS.find(t => t.id === trainingId);
  const it = INTENSITIES.find(i => i.id === intensityId) || INTENSITIES[1];
  const log = [];

  if (tr.id === 'rest'){
    c.fitness = clamp(c.fitness + BAL.fatigueRecover * 1.9 * staffFx(c,'recover'), 0, 100);
    healBody(c, 2.4);
    c.moral = clamp(c.moral + 4, 0, 100);
    log.push({ txt:tx('Semaine de récupération complète'), good:true });
    return log;
  }
  if (tr.id === 'lessons'){
    const fee = 0.0012 + R() * 0.0008;
    c.money += fee; c.earned += fee;
    c.fitness = clamp(c.fitness + 2, 0, 100);
    healBody(c, 0.6);
    c.moral = clamp(c.moral - 2, 0, 100);
    log.push({ txt:tx('Cours donnés en club : {m}', { m: money(fee) }), good:true });
    log.push({ txt:tx('Une semaine sans progresser'), good:false });
    return log;
  }
  if (tr.id === 'exho'){
    const fee = 0.004 + Math.pow(Math.max(0, c.rep) / 40, 2.2) * 0.09;
    c.money += fee; c.earned += fee;
    c.fitness = clamp(c.fitness - 5, 0, 100);
    stressBody(c, 1.0, []);
    log.push({ txt:tx('Exhibition disputée : {m} de cachet', { m: money(fee) }), good:true });
    if (R() < 0.05) { const inj = rollInjury(c, 0.6); if (inj) log.push({ txt:tx('Blessure pendant l\'exhibition'), good:false }); }
    return log;
  }

  const lvl = World.refreshLevel(c.me);
  const cap = effPot(c);
  const room = clamp((cap - lvl) / 10, -0.4, 1.8);
  const coachMult = tr.attrs.includes('spd') || tr.attrs.includes('sta')
    ? staffFx(c, 'phys') : staffFx(c, 'train');
  const gain = BAL.trainGain * tr.gain * it.mult * room
             * trajFactor(c.me.age, c.me.peak) * coachMult
             * (0.72 + c.fitness / 300) * (0.85 + c.moral / 500)
             * traitFx(c, 'growth')
             * (c._boost ? 2 : 1);          // séance doublée (coup de pouce), une semaine
  c._boost = false;

  tr.attrs.forEach(k => {
    const before = c.me.attrs[k];
    // Un attribut ne peut pas s'envoler seul : il bute lui aussi sur le talent.
    const room = clamp((cap + ATTR_MARGE - c.me.attrs[k]) / 9, -0.15, 1);
    c.me.attrs[k] = clamp(c.me.attrs[k] + gain * room * (0.7 + R()*0.6), 20, 99);
    const d = c.me.attrs[k] - before;
    if (d >= 0.05) log.push({ txt:`${ATTRS.find(a=>a.k===k).name} +${d.toFixed(1)}`, good:true });
  });
  if (!log.length){
    // Le silence faisait croire à un bug. On nomme la cause réelle.
    const capNow = effPot(c);
    if (c.me.age > c.me.peak + 2)
      log.push({ txt:tx('À {a} ans, l\'entraînement entretient plus qu\'il ne construit : il freine le déclin, il ne fait plus progresser.', { a: c.me.age }), good:false });
    else if (lvl >= capNow - 0.8)
      log.push({ txt:tx('Vous êtes à votre plafond ({c}). Le talent ne s\'entraîne pas — seul un meilleur encadrement peut encore le relever un peu.', { c: capNow }), good:false });
    else
      log.push({ txt:tx('Aucun progrès mesurable cette semaine'), good:false });
  }

  const load = tr.load * it.load;
  c.fitness = clamp(c.fitness - load * 3.4 + BAL.fatigueRecover * 0.55, 0, 100);
  stressBody(c, load, tr.attrs);
  healBody(c, 0.5);
  World.refreshLevel(c.me);

  const inj = rollInjury(c, load * 0.22);
  if (inj) log.push({ txt:tx('Blessure à l\'entraînement : {z}', { z: inj.name.toLowerCase() }), good:false });
  return log;
}

function rehabWeek(c){
  const rec = staffFx(c, 'rehab');
  healBody(c, 1.8);
  c.fitness = clamp(c.fitness + 6, 0, 100);
  c.moral = clamp(c.moral - 1.5, 0, 100);
  if (c.me.injury && R() < 0.10 * rec){
    c.me.injuredUntil--;                       // rééducation qui avance plus vite que prévu
    return tx('La rééducation avance plus vite que prévu.');
  }
  return null;
}

/* ───────────── Argent ───────────── */
/* Un match compte autant qu'une s\u00e9ance : c'est sur le circuit qu'on apprend.
   Affronter plus fort que soi rapporte davantage. */
function matchXP(c, opp, won){
  const me = c.me;
  const lvl = World.refreshLevel(me);
  const cap = effPot(c);
  const room = clamp((cap - lvl) / 10, -0.3, 1.8);
  const gap  = clamp((World.levelOf(opp) - lvl) / 10, -0.5, 1.0);
  const g = 0.028 * room * trajFactor(me.age, me.peak) * (1 + gap * 0.6)
          * (won ? 1.35 : 1) * staffFx(c, 'train');
  ATTR_KEYS.forEach(k => {
    const room = clamp((cap + ATTR_MARGE - me.attrs[k]) / 9, -0.15, 1);
    me.attrs[k] = clamp(me.attrs[k] + g * room * (0.4 + (me.style.w[k] || 0.1) * 4) * (0.6 + R()*0.8), 20, 99);
  });
  World.refreshLevel(me);
}

/* Le decouvert a enfin des consequences. Avant, on pouvait finir a -11 M EUR sans
   que rien ne se passe : l'argent etait un compteur decoratif, et le choix de
   l'encadrement n'avait donc pas de contrepartie. Deux seuils, deux reponses. */
const DETTE_STAFF = -0.5;      // on ne peut plus payer : on se separe du plus cher
const DETTE_FIN   = -1.6;      // plus personne ne suit : la carriere s'arrete

function checkDette(c){
  if (c.money > DETTE_STAFF) return null;

  // Premier seuil : on licencie le poste le plus cher encore pourvu.
  let pire = null;
  STAFF_ROLES.forEach(r => {
    const st = staffOf(c, r.k);
    if (st && st.cost > 0 && (!pire || st.cost > pire.cost)) pire = { r, cost: st.cost, nom: st.name };
  });
  if (pire){
    c.staff[pire.r.k] = STAFF[pire.r.k][0].id;
    c.staffPack = null;
    say(c, tx('Vous ne pouvez plus payer {x}', { x: pire.nom.toLowerCase() }),
        tx('Le compte est à {m}. Le contrat est rompu faute de paiement. Vous continuerez sans, le temps de renflouer.', { m: money(c.money) }), 'bad');
    return 'staff';
  }

  // Plus rien a couper : c'est la fin.
  if (c.money <= DETTE_FIN && !c.retired){
    // c.retired est ce que testent les deux modes pour conclure une carrière.
    c.flags.ruine = true;
    c.retired = true;
    say(c, tx('La carrière s\'arrête là'),
        tx('Avec {m} de dettes et plus personne pour avancer les frais, les inscriptions et les billets d\'avion ne sont plus payables. On ne vit pas du tennis à crédit indéfiniment.', { m: money(c.money) }), 'bad');
    return 'fin';
  }
  return null;
}

function weekEconomy(c){
  const cost = weeklyCost(c);
  c.money -= cost; c.spent += cost;
  let spo = 0;
  c.sponsors.forEach(s => { spo += s.annual / World.W; });
  // Aide de la f\u00e9d\u00e9ration pour les moins de 22 ans d\u00e9j\u00e0 class\u00e9s
  if (c.me.age <= 21 && c.me.rank <= 900) spo += 0.00045;
  c.money += spo; c.earned += spo; c.careerSponsor += spo;
  const dette = checkDette(c);
  return { cost, spo, dette };
}

function sponsorOffers(c){
  const rank = c.me.rank;
  let faite = false;                          // une seule offre à la fois sur la table
  SPONSOR_TYPES.forEach(t => {
    if (c.sponsors.some(s => s.type === t.k)) return;
    if (t.minRank && rank > t.minRank) return;
    if (rank > 420) return;
    if (R() > 0.16 || faite) return;
    const base = Math.pow(Math.max(1, 440 - rank) / 130, 2.5) * 0.05;
    const annual = Math.max(0.004, base * t.mult * staffFx(c, 'sponsor') * traitFx(c, 'sponsor') * (0.8 + R()*0.5));
    const years = ri(2, 4);
    // Une offre laissée sans réponse n'est remplacée que par une meilleure.
    if (c.pendingSponsor && c.pendingSponsor.annual >= annual) return;
    faite = true;
    c.pendingSponsor = { type:t.k, name:t.name, icon:t.icon, annual, years };
    say(c, tx('Offre de sponsoring — {x}', { x: t.name }),
        tx('Une marque vous propose {m} par an pendant {n} ans. L\'offre reste sur la table tant que vous n\'avez pas répondu.', { m: money(annual), n: years }), 'good');
  });
}

/* ───────────── Inscriptions ───────────── */
/* Ou le joueur a-t-il reellement sa place ?
   'ideal'      : son classement est dans la fourchette du tableau
   'ambitieux'  : il vise au-dessus, il passera par les qualifications
   'facile'     : il est trop fort pour ce tournoi, peu de points a gagner */
function fitOf(c, t){
  const band = TIERS[t.tier].band || [1, 2000];
  const r = c.me.rank;
  if (r < band[0] * 0.75) return 'facile';
  if (r > band[1] * 0.75) return 'ambitieux';
  return 'ideal';
}

function eligibleTournaments(c, week){
  return World.weekTournaments(c.world, week).map(t => ({
    t,
    status: t.tier === 'davis' ? davisStatus(c, t) : World.entryStatus(c.world, t, c.me),
    fit: t.tier === 'davis' || t.tier === 'olympics' ? 'ideal' : fitOf(c, t)
  })).filter(x => x.status !== 'no')
    .sort((a,b) => TIERS[b.t.tier].prio - TIERS[a.t.tier].prio);
}

/* Le tournoi le plus sense cette semaine : celui de sa categorie,
   et a defaut le plus proche vers le bas. */
function bestFit(c, week){
  const list = eligibleTournaments(c, week);
  const nat = list.find(x => x.t.tier === 'davis' || x.t.tier === 'olympics');
  if (nat) return nat;                       // on ne refuse pas son pays
  return list.find(x => x.fit === 'ideal' && x.status === 'direct')
      || list.find(x => x.fit === 'ideal')
      || list.filter(x => x.fit === 'facile').pop()
      || list[0] || null;
}

function enter(c, week, tid){ c.entries[c.world.year + '-' + week] = tid; }
function entryFor(c, week){ return c.entries[c.world.year + '-' + week]; }
function clearEntry(c, week){ delete c.entries[c.world.year + '-' + week]; }

/* Points à défendre cette semaine (ceux gagnés la même semaine l'an dernier). */
function defending(c, week){ return c.me.pts52[week - 1] || 0; }

/* ───────────── Tournoi interactif ───────────── */
function startTournament(c, t, status){
  const w = c.world;
  // La semaine entiere est planifiee ici : le tableau du joueur est donc
  // rempli avec ce qui reste apres les tournois plus prestigieux.
  c.plan = World.planWeek(w, t.id);
  let field = (c.plan.fields.get(t.id) || []).slice().filter(p => p.id !== c.me.id);
  field.sort((a, b) => a.rank - b.rank);

  // Le « cut » : le classement du dernier entrant direct.
  const cut = field.length ? field[Math.min(field.length, t.draw) - 1].rank : 99999;
  let needQuali = c.me.rank > cut * 1.03;
  /* Un bon agent décroche parfois une invitation : le tableau principal sans passer par
     les qualifications. Jamais si la fédération vous a rayé de ses listes. */
  const carnetAdresses = staffFx(c, 'wildcard');
  if (needQuali && carnetAdresses && !c.flags.no_wildcards && R() < 0.10 * carnetAdresses){
    needQuali = false;
    say(c, tx('Invitation — {x}', { x: nomTournoi(t.name) }),
        tx('Votre agent a passé trois coups de fil : vous entrez directement dans le tableau principal.'), 'good');
  }

  const st = {
    t, status, rounds: t.rounds,
    phase: needQuali ? 'quali' : 'main',
    quali: { round: 0, total: 2, opp: null, cut },
    slots: [], round: 0,
    myRoundsWon: 0, out: false, done: false,
    prize: 0, pts: 0, mainField: field
  };

  if (!needQuali) buildMainDraw(c, st);
  else st.quali.opp = makeQualiOpponent(c, cut);
  // En Express, les qualifications se jouent seules : le premier match tenu en
  // main est celui du tableau principal, c'est lui qu'on ajuste (voir resolveQuali).
  if (!needQuali || c.mode !== 'express') adoucirDebut(c, st);

  c.tour = st;
  return st;
}

/* ───────────── Le tout premier match ─────────────
   Les données l'ont montré : le premier match tenu en main opposait un #790 à un
   #380 en médiane. Gagné 8 fois sur 100, avec pour seule décision une balle de match
   déjà perdue. Le joueur cliquait une fois, perdait, et partait. Pour ce match-là
   seulement, on lui donne un adversaire de son niveau. Un #790 est presque toujours
   parmi les plus faibles d'un tableau ITF : on cherche donc aussi hors du tableau,
   parmi les joueurs libres cette semaine (une invitation des organisateurs). Rien
   n'a encore été joué, le tableau reste cohérent. */
function libresCetteSemaine(c){
  const pris = new Set();
  if (c.plan && c.plan.fields) for (const f of c.plan.fields.values()) for (const p of f) pris.add(p.id);
  const r = c.me.rank || 999;
  return c.world.ranking.filter(p => !p.isHuman && !p.retired && p.id !== c.me.id
    && !pris.has(p.id) && p.rank >= r * 0.75 && p.rank <= r * 1.8);
}
function adversaireDeNiveau(c, pool, surf){
  const moi = MatchEngine.effLevel(c.me, surf) - 3.5;   // un peu en dessous : un match serré, mais gagnable
  let best = null, ecart = Infinity;
  for (const p of pool){
    const d = Math.abs(MatchEngine.effLevel(p, surf) - moi);
    if (d < ecart){ ecart = d; best = p; }
  }
  return best;
}
function adoucirDebut(c, st){
  if (st.davis) return;
  /* Même coup de main au retour d'une longue absence (c.retour, posé par la page) :
     le premier tour de la reprise se joue contre un adversaire à portée. */
  const retour = !!c.retour && (c.seasons || []).length > 0;
  if (!retour && (c.adouci || (c.seasons || []).length)) return;
  // Une carrière déjà entamée (sauvegarde d'avant ce réglage) n'est pas concernée.
  const debut = c.mode === 'express' ? !(c.express && c.express.premierJoue) : !(c.me.wins + c.me.losses);
  if (!retour && !debut){ c.adouci = true; return; }
  c.retour = 0;
  const surf = st.t.surf;
  if (st.phase === 'quali'){
    const opp = adversaireDeNiveau(c, libresCetteSemaine(c), surf);
    if (opp) st.quali.opp = opp;
    c.adouci = true;
    return;
  }
  const slots = st.slots[0];
  if (!slots) return;
  const pair = k => k % 2 === 0 ? k + 1 : k - 1;
  const libre = k => slots[k] && slots[k].id !== c.me.id && !seedOf(st, slots[k]);
  let i = slots.findIndex(p => p && p.id === c.me.id);
  if (i < 0) return;
  // Tête de série en face : on change de place avec un joueur dont l'adversaire n'en est pas une.
  if (!libre(pair(i))){
    const a = slots.findIndex((p, k) => k !== i && k !== pair(i) && libre(k) && libre(pair(k)));
    if (a < 0){ c.adouci = true; return; }
    const x = slots[a]; slots[a] = slots[i]; slots[i] = x; i = a;
  }
  const j = pair(i);
  const dansTableau = slots.filter((p, k) => k !== i && libre(k));
  const opp = adversaireDeNiveau(c, dansTableau.concat(libresCetteSemaine(c)), surf);
  if (opp){
    const k = slots.indexOf(opp);
    if (k < 0) slots[j] = opp;                                   // invité : il prend la place
    else if (k !== j){ const x = slots[j]; slots[j] = opp; slots[k] = x; }
  }
  c.adouci = true;
}

/* Un adversaire de qualifications : classe autour du cut, jamais une star. */
function makeQualiOpponent(c, cut){
  const w = c.world;
  const lo = Math.round(cut * 0.9), hi = Math.round(cut * 2.4);
  const pool = w.ranking.filter(p => !p.isHuman && !p.retired && p.rank >= lo && p.rank <= hi);
  if (pool.length) return pick(pool);
  return w.ranking[Math.min(w.ranking.length - 1, Math.round(cut * 1.3))] || pick(w.ranking);
}

function buildMainDraw(c, st){
  const field = st.mainField.slice();
  if (field.length >= st.t.draw) field.length = st.t.draw - 1;
  field.push(c.me);
  st.slots = [World.seedDraw(field, st.t.draw)];
  st.seeds = World.seedMap(field, st.t.draw);   // identifiant -> numero de tete de serie
  st.round = 0;
  st.phase = 'main';
}

function seedOf(st, p){ return (p && st && st.seeds) ? (st.seeds[p.id] || 0) : 0; }

function myOpponent(c){
  const st = c.tour;
  if (st.phase === 'quali') return st.quali.opp;
  const cur = st.slots[st.round];
  if (!cur) return null;
  const i = cur.findIndex(p => p && p.id === c.me.id);
  if (i < 0) return null;
  const j = i % 2 === 0 ? i + 1 : i - 1;
  return cur[j] || null;
}

/* Resout un tour de qualifications. */
function resolveQuali(c, iWon){
  const st = c.tour, opp = st.quali.opp;
  const key = opp.id;
  c.h2h[key] = c.h2h[key] || { w:0, l:0, name:opp.name };
  iWon ? c.h2h[key].w++ : c.h2h[key].l++;
  iWon ? c.me.wins++ : c.me.losses++;
  iWon ? c.seasonLog.w++ : c.seasonLog.l++;
  noteResult(c, st.t.surf, st.t.tier, iWon);
  noteDuel(c, opp, st.t, tx('Qualifications'), iWon);
  matchXP(c, opp, iWon);

  if (!iWon){
    st.out = true; st.done = true;
    st.pts = 0;
    st.prize = (TIERS[st.t.tier].prize[0] || 0) * 0.4;
    c.money += st.prize; c.earned += st.prize; c.careerPrize += st.prize;
    c.seasonLog.prize += st.prize;
    World.clearWeek(c.world, c.me);
    say(c, tx('Qualifications perdues — {x}', { x: nomTournoi(st.t.name) }),
        tx('Éliminé au tour {n} des qualifications. Une semaine de voyage pour rien, et la note d\'hôtel à payer.', { n: st.quali.round + 1 }), 'bad');
    return;
  }
  st.quali.round++;
  if (st.quali.round >= st.quali.total){
    say(c, tx('Qualifié — {x}', { x: nomTournoi(st.t.name) }),
        tx('Vous passez les qualifications et entrez dans le tableau principal.'), 'good');
    buildMainDraw(c, st);
    adoucirDebut(c, st);
  } else {
    st.quali.opp = makeQualiOpponent(c, st.quali.cut);
  }
}

function roundName(st, r){
  const left = st.rounds - r;
  if (left === 1) return tx('Finale');
  if (left === 2) return tx('Demi-finale');
  if (left === 3) return tx('Quart de finale');
  if (left === 4) return tx('Huitième de finale');
  const n = Math.pow(2, left - 1);          // un tableau de 128 commence aux 64es
  return tx('{n}es de finale', { n, m: n * 2 });
}

/* Joue tous les autres matchs du tour, puis construit le tour suivant. */
function resolveRound(c, iWon){
  const st = c.tour, w = c.world;
  if (st.phase === 'quali') return resolveQuali(c, iWon);
  const cur = st.slots[st.round];
  const next = [];
  for (let i = 0; i < cur.length; i += 2){
    const a = cur[i], b = cur[i+1];
    if (!a && !b){ next.push(null); continue; }
    if (!a || !b){ next.push(a || b); continue; }
    if (a.id === c.me.id || b.id === c.me.id){
      const me = a.id === c.me.id ? a : b, opp = a.id === c.me.id ? b : a;
      next.push(iWon ? me : opp);
      const key = opp.id;
      c.h2h[key] = c.h2h[key] || { w:0, l:0, name:opp.name };
      iWon ? c.h2h[key].w++ : c.h2h[key].l++;
      iWon ? c.me.wins++ : c.me.losses++;
      iWon ? c.seasonLog.w++ : c.seasonLog.l++;
      noteResult(c, st.t.surf, st.t.tier, iWon);
      noteDuel(c, opp, st.t, st.rounds - st.round, iWon);
      matchXP(c, opp, iWon);
      continue;
    }
    const aw = MatchEngine.quickWin(a, b, st.t.surf);
    const win = aw ? a : b, lose = aw ? b : a;
    win.wins++; lose.losses++;
    win.fatigue = clamp(win.fatigue + 2.4, 0, 100);
    next.push(win);
  }
  st.slots.push(next);
  st.round++;
  if (iWon) st.myRoundsWon++;
  else st.out = true;

  if (st.out || st.round >= st.rounds) finishTournament(c);
}

function finishTournament(c){
  const st = c.tour, w = c.world, t = st.t, tier = TIERS[t.tier];
  if (st.phase === 'quali') return;

  // Le joueur peut avoir gagné le tournoi.
  const champSlot = st.slots[st.slots.length - 1];
  const champ = champSlot && champSlot[0];
  const iWonAll = !st.out && st.myRoundsWon >= st.rounds;

  const pts = tier.pts[Math.min(st.myRoundsWon, tier.pts.length - 1)] || 0;
  const prize = tier.prize[Math.min(st.myRoundsWon, tier.prize.length - 1)] || 0;
  st.prize = prize;
  const ptsFinal = c.ptsBonus ? Math.max(0, Math.round(pts * (1 + c.ptsBonus))) : pts;
  st.pts = ptsFinal;
  World.addPoints(w, c.me, t, ptsFinal);
  c.money += prize; c.earned += prize; c.careerPrize += prize;
  c.seasonLog.pts += ptsFinal; c.seasonLog.prize += prize;

  /* Les Jeux : pas un point ATP, mais une medaille qui ne se perime jamais. */
  if (tier.medals){
    const left = st.rounds - st.myRoundsWon;
    if (left === 0){
      c.medals++; c.olympic++;
      say(c, tx('MÉDAILLE D\'OR — {x}', { x: nomTournoi(t.name) }),
          tx('Champion olympique. L\'hymne, le drapeau, et quelque chose que ni le classement ni l\'argent ne pourront jamais vous retirer.'), 'good');
      c.moral = clamp(c.moral + 22, 0, 100);
      c.rep = clamp(c.rep + 12, 0, 100);
    } else if (left === 1){
      c.medals++;
      say(c, tx('Médaille d\'argent — {x}', { x: nomTournoi(t.name) }),
          tx('Finale olympique perdue. Vous serez le seul à trouver que c\'est une déception.'), 'good');
      c.moral = clamp(c.moral + 10, 0, 100); c.rep = clamp(c.rep + 7, 0, 100);
    } else if (left === 2 && R() < 0.5){
      c.medals++;
      say(c, tx('Médaille de bronze — {x}', { x: nomTournoi(t.name) }),
          tx('Vous gagnez le match pour la troisième place. Une médaille olympique reste une médaille olympique.'), 'good');
      c.moral = clamp(c.moral + 8, 0, 100); c.rep = clamp(c.rep + 4, 0, 100);
    }
  }

  if (iWonAll){
    World.recordTitle(c.me, t, w.year);
    c.seasonLog.titles.push(t.name);
    t.history[w.year] = c.me.name;
    say(c, tx('TITRE — {x}', { x: nomTournoi(t.name) }), tx('Vous remportez {x} ({t}). {p} points, {m}.', { x: nomTournoi(t.name), t: tier.name, p: pts, m: money(prize) }), 'good');
    c.moral = clamp(c.moral + 12, 0, 100);
  } else if (st.myRoundsWon >= st.rounds - 1 && t.tier === 'slam'){
    c.slamFinals++;
  }
  if (t.tier === 'slam' && st.myRoundsWon >= st.rounds - 1 && !iWonAll)
    say(c, tx('Finale perdue — {x}', { x: nomTournoi(t.name) }), tx('Si près. {p} points et {m}, mais le trophée était à portée de main.', { p: pts, m: money(prize) }), 'bad');

  // On termine le tableau pour le reste du circuit.
  let cur = st.slots[st.slots.length - 1].slice();
  let r = st.round;
  const roundsWon = new Map();
  st.slots[0].forEach(p => { if (p) roundsWon.set(p.id, 0); });
  for (let k = 1; k < st.slots.length; k++)
    st.slots[k].forEach(p => { if (p) roundsWon.set(p.id, k); });
  while (r < st.rounds){
    const next = [];
    for (let i = 0; i < cur.length; i += 2){
      const a = cur[i], b = cur[i+1];
      if (!a && !b){ next.push(null); continue; }
      if (!a || !b){ const s = a||b; roundsWon.set(s.id, r+1); next.push(s); continue; }
      const aw = MatchEngine.quickWin(a, b, t.surf);
      const win = aw ? a : b;
      roundsWon.set(win.id, r+1);
      (aw?a:b).wins++; (aw?b:a).losses++;
      next.push(win);
    }
    cur = next; r++;
  }
  st.winner = cur[0];
  if (st.winner && st.winner.id !== c.me.id) t.history[w.year] = st.winner.name;

  st.slots[0].forEach(p => {
    if (!p || p.id === c.me.id) return;
    const rw = roundsWon.get(p.id) || 0;
    World.addPoints(w, p, t, tier.pts[Math.min(rw, tier.pts.length-1)] || 0);
    if (rw === st.rounds) World.recordTitle(p, t, w.year);
  });

  if (t.tier === 'slam')
    c.seasonLog.bestSlam = Math.max(c.seasonLog.bestSlam || 0, st.myRoundsWon);
  if (iWonAll){
    c.seasonLog.surfs = c.seasonLog.surfs || [];
    if (!c.seasonLog.surfs.includes(t.surf)) c.seasonLog.surfs.push(t.surf);
  }

  st.done = true;
  World.updateRankings(w);
}

/* ═══════════════ FICHE ADVERSAIRE ═══════════════
   Toutes les données existent déjà dans le monde : il s'agit de les lire. */
/* Le moteur de match doit connaître l'ascendant psychologique sur le rival. */
/* Tout ce qui joue dans la tête sur les points importants : l'ascendant pris sur le
   rival, le préparateur mental, les traits, et la moitié du travail tactique du coach. */
function clutchAgainst(c, opp){
  const rival = (opp && c.rival && opp.id === c.rival.id) ? (c.clutchVsRival || 0) : 0;
  return clamp(rival + staffFx(c, 'clutch') + traitFx(c, 'clutch') + staffFx(c, 'tactic') * 0.5, -10, 18);
}

function scout(c, opp, surf){
  const me = c.me;
  const cmp = ATTRS.map(a => ({
    k:a.k, name:a.name, icon:a.icon,
    mine: Math.round(me.attrs[a.k]), his: Math.round(opp.attrs[a.k]),
    d: Math.round(me.attrs[a.k] - opp.attrs[a.k])
  }));

  const o = opp.attrs, my = me.attrs;
  const notes = [];
  let tactic = 'balanced';

  // L'aile faible : la première chose qu'on cherche chez un adversaire.
  if (o.fh >= o.bh + 5){ notes.push({ txt:tx(`Son revers est nettement en retrait de son coup droit. Insistez dessus.`), good:true }); }
  else if (o.bh >= o.fh + 5){ notes.push({ txt:tx(`Son revers est son meilleur côté — évitez de le nourrir.`), good:false }); }

  if (o.srv >= my.ret + 8){
    notes.push({ txt:tx(`Il sert très fort : les occasions de break seront rares. Vos jeux de service sont votre seule marge.`), good:false });
    tactic = 'serve';
  } else if (o.srv <= my.ret - 6){
    notes.push({ txt:tx(`Son service est prenable. Avancez sur la seconde balle.`), good:true });
    tactic = 'return';
  }

  if (o.sta <= my.sta - 7){
    notes.push({ txt:tx(`Son endurance décroche : allongez les échanges, il craquera avant vous.`), good:true });
    tactic = 'defend';
  } else if (o.sta >= my.sta + 8){
    notes.push({ txt:tx(`Il tiendra plus longtemps que vous. Ne cherchez pas la guerre d'usure.`), good:false });
    if (tactic === 'balanced') tactic = 'attack';
  }

  if (o.vol <= 58 && my.vol >= 62){
    notes.push({ txt:tx(`Il est mal à l'aise au filet et sur les balles courtes.`), good:true });
    if (tactic === 'balanced') tactic = 'net';
  }

  if (o.men >= 78) notes.push({ txt:tx(`Redoutable dans les moments décisifs : ne comptez pas sur lui pour craquer.`), good:false });
  else if (o.men <= 60) notes.push({ txt:tx(`Il tremble sur les points importants. Faites durer le match.`), good:true });

  const sa = (opp.surf && opp.surf[surf]) || 0, sm = (me.surf && me.surf[surf]) || 0;
  if (sa <= -3) notes.push({ txt:tx(`Cette surface ne lui convient pas.`), good:true });
  else if (sa >= 4) notes.push({ txt:tx(`C'est sa surface de prédilection.`), good:false });

  if (opp.form >= 78) notes.push({ txt:tx(`Il arrive en pleine confiance.`), good:false });
  else if (opp.form <= 48) notes.push({ txt:tx(`Il traverse une mauvaise passe.`), good:true });

  if (opp.id === c.rival.id) notes.push({ txt:tx(`C'est votre rival de toujours. Ce match-là ne ressemble à aucun autre.`), good:null });

  return {
    opp, cmp, notes, tactic,
    surfHim: sa, surfMe: sm,
    h2h: c.h2h[opp.id] || null,
    edge: Math.round(World.levelOf(me) + sm * 0.72 - World.levelOf(opp) - sa * 0.72)
  };
}

/* ═══════════════ OBJECTIFS DE SAISON ═══════════════ */
function makeObjective(c){
  const r = c.me.rank || 1200, age = c.me.age;
  const cands = [];

  /* En début de carrière, un « top 562 » ne veut rien dire : on vise
     les premières marches réelles du circuit. */
  /* Première saison : un objectif qu'un débutant peut réellement tenir. « Marquer
     ses premiers points » demandait d'atteindre un quart de finale ITF (une victoire
     n'y rapporte rien) et se soldait souvent par « Objectif manqué » d'entrée. */
  if (!(c.seasons || []).length && !c.me.wins && !c.me.losses){
    const ob = { type:'wins', target:8, year:c.world.year,
      label:tx('Gagner {n} matchs dans la saison', { n: 8 }),
      why:tx('Avant les points, il faut des victoires.'),
      reward: 0.008 };
    c.objective = ob;
    say(c, tx('Objectif {a} — {x}', { a: ob.year, x: ob.label }),
        ob.why + ' ' + tx('Prime de {m} si l\'objectif est atteint.', { m: money(ob.reward) }), 'info');
    return ob;
  }
  const STEPS = [1, 3, 5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 400, 500, 700];
  const raw = r <= 3 ? 1
    : r <= 20 ? Math.max(1, Math.round(r * 0.55))
    : r <= 120 ? Math.round(r * 0.68)
    : Math.round(r * 0.70);
  const target = STEPS.filter(x => x >= raw)[0] || STEPS[STEPS.length - 1];
  if (r > target + 3)
    cands.push({ type:'rank', target,
      label:tx('Terminer la saison dans le top {n}', { n: target }),
      why:tx('Votre équipe a fixé la barre.'), w: 30 });

  if (!c.me.points)
    cands.push({ type:'points', target:1,
      label:tx('Marquer vos premiers points au classement mondial'),
      why:tx('Tout commence par là.'), w: 40 });

  if (r > 400){
    const nw = Math.max(8, Math.round((c.me.wins ? 12 : 10)));
    cands.push({ type:'wins', target:nw,
      label:tx('Gagner {n} matchs dans la saison', { n: nw }),
      why:tx('Avant les points, il faut des victoires.'), w: 26 });
  }

  if (r <= 400){
    const n = r <= 15 ? 4 : r <= 60 ? 2 : 1;
    cands.push({ type:'titles', target:n,
      label:n > 1 ? tx('Remporter {n} titres cette saison', { n }) : tx('Remporter {n} titre cette saison', { n }),
      why:tx('Les résultats se comptent en trophées.'), w: 22 });
  }
  if (r <= 150){
    cands.push({ type:'slam', target: r <= 25 ? 5 : r <= 70 ? 3 : 2,
      label:r<=25 ? tx('Atteindre au moins les quarts d\'un Grand Chelem')
          : r<=70 ? tx('Atteindre au moins le troisième tour d\'un Grand Chelem')
          : tx('Atteindre au moins le deuxième tour d\'un Grand Chelem'),
      why:tx('C\'est là qu\'on juge une saison.'), w: 20 });
  }
  if (c.money < 0.02){
    cands.push({ type:'money', target:0,
      label:tx('Terminer la saison avec des comptes à l\'équilibre'),
      why:tx('Votre agent est formel : ça ne peut plus durer.'), w: 26 });
  }
  if (r > 250){
    cands.push({ type:'points', target: Math.max(15, Math.round((c.me.points || 0) * 1.8 + 20)),
      label:tx('Atteindre {n} points au classement', { n: Math.max(15, Math.round((c.me.points||0) * 1.8 + 20)) }),
      why:tx('Il faut sortir de cette zone.'), w: 24 });
  }

  const tot = cands.reduce((s2, x) => s2 + x.w, 0);
  let roll = R() * tot, ob = cands[cands.length - 1];
  for (const x of cands){ roll -= x.w; if (roll <= 0){ ob = x; break; } }

  ob.year = c.world.year;
  ob.reward = clamp(0.01 + Math.pow(Math.max(1, 300 - r) / 160, 2.2) * 0.05, 0.008, 0.9);
  c.objective = ob;
  say(c, tx('Objectif {a} — {x}', { a: ob.year, x: ob.label }),
      ob.why + ' ' + tx('Prime de {m} si l\'objectif est atteint.', { m: money(ob.reward) }), 'info');
  return ob;
}

function objectiveDone(c){
  const ob = c.objective;
  if (!ob) return null;
  const t = c.me.titles;
  switch (ob.type){
    case 'rank':   return c.me.rank <= ob.target;
    case 'titles': return c.seasonLog.titles.length >= ob.target;
    case 'points': return c.me.points >= ob.target;
    case 'money':  return c.money >= 0;
    case 'wins':   return c.seasonLog.w >= ob.target;
    case 'slam':   return (c.seasonLog.bestSlam || 0) >= ob.target;
  }
  return null;
}

/* ───────────── La semaine ─────────────
   beginWeek dit ce qui se passe ; endWeek fait tourner le monde et l'économie. */
/* Cout en fraicheur d'un match, selon sa duree. Un cinq-sets coute cher. */
function matchCost(minutes){ return (minutes / 60) * 2.2; }

/* Un match use le corps, et pas seulement les jambes. La terre battue coute
   le plus cher, le gazon le moins. Une bonne endurance amortit le choc. */
function matchWear(c, minutes, surf){
  const load = (minutes / 60) * (surf === 'clay' ? 1.25 : surf === 'hard' ? 1.10 : 0.85);
  const resist = 1.25 - c.me.attrs.sta / 160;
  BODY_PARTS.forEach(b => {
    c.body[b.k] = clamp(c.body[b.k] - load * 0.25 * resist, 0, 100);
  });
  return rollInjury(c, load * 0.16);
}

function beginWeek(c){
  const w = c.world;
  if (isInjured(c)) return { type:'injured', weeks: injuryWeeksLeft(c) };
  const tid = entryFor(c, w.week);
  if (tid){
    const t = w.calendar.find(x => x.id === tid);
    if (t){
      const status = World.entryStatus(w, t, c.me);
      if (status === 'no'){
        clearEntry(c, w.week);
        say(c, tx('Inscription refusée — {x}', { x: nomTournoi(t.name) }),
            tx('Votre classement (#{r}) ne suffit plus pour {x}. Vous êtes hors du tableau.', { r: c.me.rank, x: nomTournoi(t.name) }), 'bad');
        return { type:'free', bumped:true };
      }
      return { type:'tournament', t, status, span: t.span || 1 };
    }
  }
  return { type:'free' };
}

function oneWeek(c, playedTid){
  const w = c.world;
  const before = c.me.rank;

  const plan = (playedTid && c.plan && c.plan.humanTid === playedTid)
    ? c.plan : World.planWeek(w, playedTid || null);
  World.runWeek(w, plan, !!playedTid);
  c.plan = null;

  const eco = weekEconomy(c);
  if (!playedTid){
    c.fitness = clamp(c.fitness + 8, 0, 100);
  } else {
    c.fitness = clamp(c.fitness + 3, 0, 100);
    healBody(c, 0.35);
  }
  c.me.fatigue = 100 - c.fitness;

  // Fin de blessure
  if (c.me.injury && !isInjured(c)){
    say(c, tx('Retour à la compétition'),
        tx('Vous êtes de nouveau apte après {n} semaine(s) d\'arrêt. {z} : la zone reste fragile.', { n: c.me.injury.total, z: c.me.injury.name }), 'good');
    c.me.injury = null;
  }

  if (c.money < -0.02 && !c.flags.broke_warned){
    c.flags.broke_warned = true;
    say(c, tx('Découvert bancaire'),
        tx('Vos frais dépassent vos gains depuis des mois. Il faut soit réduire le staff, soit gagner des matchs. Vite.'), 'bad');
  }

  const res = { newYear:false, season:null, rankBefore: before, eco };

  // Un événement narratif de temps en temps, ancré dans la situation.
  if (R() < 0.095){
    const e = pickEvent(c);
    if (e) res.event = e;
  }
  // Et de petites choses, sans choix à faire : la vie du circuit.
  if (!res.event && R() < 0.085) res.micro = carnet(c);

  // Le préparateur mental remonte le moral, semaine après semaine, sans l'emmener au plafond.
  const soutien = staffFx(c, 'moral') + traitFx(c, 'mor');
  if (soutien && c.moral < 78) c.moral = clamp(c.moral + soutien * 0.10, 0, 100);

  if (w.week % 8 === 0) sponsorOffers(c);

  const newYear = World.advance(w);
  if (newYear){
    // Les inscriptions de l'annee ecoulee ne servent plus a rien.
    Object.keys(c.entries).forEach(k => {
      if (+String(k).split('-')[0] < w.year) delete c.entries[k];
    });
    c.ptsBonus = 0;
    res.newYear = true;
    res.season = endSeason(c);
    makeObjective(c);
    // Si le rival raccroche, la génération suivante prend le relais.
    if (c.rival.retired){
      const next = w.ranking.find(p => !p.isHuman && !p.retired &&
        Math.abs(p.age - c.me.age) <= 3 && Math.abs(p.rank - c.me.rank) <= 60);
      if (next){
        // Celui qu'on a le plus croisé reviendra peut-être pour le dernier match.
        const n = p => { const h = p && c.h2h[p.id]; return h ? h.w + h.l : 0; };
        if (n(c.rival) >= 3 && n(c.rival) > n(c.ancienRival)) c.ancienRival = c.rival;
        // Le respect ou la haine s'adressaient à l'autre.
        ['rival_haine', 'rival_respect', 'rival_paix'].forEach(k => { delete c.flags[k]; });
        c.clutchVsRival = 0;
        c.rival = next; next.isRival = true;
        say(c, tx('Une nouvelle rivalité'), tx('{x} s\'installe durablement à votre niveau. Vous allez beaucoup vous croiser.', { x: next.name }), 'info'); }
    }
    releveAnnuelle(c);
    if (typeof Livre !== 'undefined') Livre.alleger(w);
  }
  World.updateRankings(w);
  /* Chaque semaine passée tout en haut compte, une par une. */
  if (c.me.rank === 1){ c.weeksNo1++; if (!c.ageNo1) c.ageNo1 = c.me.age; }
  noterRecords(c);
  noterBadges(c);
  return res;
}

/* Les badges gagnés depuis la dernière fois qu'on les a montrés. */
function noterBadges(c){
  const got = checkBadges(c);
  if (got.length) c.nouveauxBadges = (c.nouveauxBadges || []).concat(got);
  return got;
}

/* ───────────── Le livre du circuit, côté joueur ───────────── */
function noterRecords(c){
  if (typeof Livre === 'undefined') return;
  Livre.moi(c).forEach(x => {
    const d = LIVRE_RECORDS.find(r => r.k === x.k); if (!d) return;
    c.records = (c.records || []).concat([{ k: x.k, n: x.n, an: c.world.year }]);
    say(c, tx('RECORD — {r}', { r: tx(d.nom) }),
        tx('{n} : le livre du circuit porte désormais votre nom. Le record appartenait à {x} ({m}).', { n: x.n, x: x.avant.nom, m: x.avant.n }), 'good');
    World.pushNews(c.world, tx('RECORD — {x} : {r}, {n}.', { x: c.me.name, r: tx(d.nom).toLowerCase(), n: x.n }), 'big');
    c.moral = clamp(c.moral + 8, 0, 100); c.rep = clamp(c.rep + 4, 0, 100);
  });
}

/* ───────────── Le carnet : la vie du circuit ───────────── */
function carnet(c){
  if (typeof MICRO === 'undefined') return null;
  const vus = c.usedMicro = c.usedMicro || [];
  const conds = typeof CARNET_COND !== 'undefined' ? CARNET_COND : {};
  const ok = m => eligibleEvent(c, { id: m.id, cond: conds[m.id] });
  let pool = MICRO.filter(m => !vus.includes(m.id) && ok(m));
  if (!pool.length){ vus.length = 0; pool = MICRO.filter(ok); }
  if (!pool.length) return null;
  let r = R() * pool.reduce((s, m) => s + (m.w || 1), 0), m = pool[pool.length - 1];
  for (const x of pool){ r -= (x.w || 1); if (r <= 0){ m = x; break; } }
  vus.push(m.id);
  const note = { id: m.id, week: c.world.week, year: c.world.year, fx: applyFx(c, m.fx) };
  c.carnet = [note].concat(c.carnet || []).slice(0, 12);
  return note;
}
function texteCarnet(note){ const m = MICRO.find(x => x.id === note.id); return m ? m.text : ''; }

/* ───────────── La relève ─────────────
   Passé 27 ans, le joueur a sa place, ou du moins ses habitudes. Un plus jeune arrive,
   et il monte. On le suit saison après saison : c'est lui qui prendra la suite. */
function releveAnnuelle(c){
  const w = c.world, me = c.me;
  if (c.releve && (c.releve.retired || c.releve.age > 31)){ c.releve = null; c.releveFinie = 1; }
  if (c.releve){
    const p = c.releve;
    // Un coup de pouce discret : la promesse doit se voir au classement.
    ATTR_KEYS.forEach(k => { if (p.attrs[k] < p.pot + 4) p.attrs[k] = clamp(p.attrs[k] + 0.9, 20, 99); });
    World.refreshLevel(p);
    const v = { x: p.name, a: p.age, r: p.rank };
    say(c, tx('La relève — {x}', v),
        p.rank < me.rank ? tx('{x}, {a} ans, est #{r} mondial. C\'est la première fois que vous levez les yeux pour regarder quelqu\'un de plus jeune.', v)
        : p.rank <= 100 ? tx('{x}, {a} ans, est #{r} mondial et ne cache pas sa cible : vous.', v)
        : tx('{x}, {a} ans, est #{r} mondial. Ça monte, et ça se voit de loin.', v), 'info');
    return;
  }
  if (c.releveFinie || me.age < 27 || (me.bestRank || 9999) > 600) return;
  const niveau = World.levelOf(me);
  const cand = w.players.filter(p => !p.isHuman && !p.retired && p !== c.rival && p.age >= 16 && p.age <= 20 && p.pot >= niveau - 1);
  if (!cand.length) return;
  cand.sort((a, b) => (b.pot + World.levelOf(b) * 0.4) - (a.pot + World.levelOf(a) * 0.4));
  // Au sommet, le plus doué ; plus bas, quelqu'un dont le plafond dépasse un peu le vôtre.
  const p = me.rank <= 60 ? cand[0] : (cand.filter(x => x.pot >= niveau + 3 && x.pot <= niveau + 9)[0] || cand[cand.length - 1]);
  p.pot = clamp(Math.max(p.pot, Math.round(niveau) + 3), 50, 96);
  if (p.traj === 'flash' || p.traj === 'late') p.traj = 'steady';
  c.releve = p;
  say(c, tx('La relève — {x}', { x: p.name }),
      tx('On vous demande votre avis sur {x}, {a} ans, #{r} mondial. Les journalistes ont déjà le leur : « C\'est la suite. » Notez ce nom.', { x: p.name, a: p.age, r: p.rank }), 'info');
}

/* Un Grand Chelem ou un grand Masters occupe deux semaines : on fait donc
   avancer le circuit d'autant. */
function endWeek(c, playedTid, extraWeeks){
  const res = oneWeek(c, playedTid);
  for (let i = 0; i < (extraWeeks || 0) && !c.retired; i++){
    const r2 = oneWeek(c, null);
    if (r2.newYear){ res.newYear = true; res.season = r2.season; }
    if (r2.event && !res.event) res.event = r2.event;
    if (r2.micro && !res.micro) res.micro = r2.micro;
  }
  return res;
}

/* ═══════════════ COUPE DAVIS ═══════════════
   Une competition par nations : un seul simple pour vous a chaque tour,
   et le reste de la rencontre depend de vos coequipiers. */

function nationSquad(c, natId){
  return c.world.ranking.filter(p => !p.retired && p.nation.id === natId).slice(0, 4);
}

/* Les huit nations qualifiees, classees par la force de leurs quatre meilleurs. */
function davisNations(c){
  const by = {};
  c.world.ranking.forEach(p => {
    if (p.retired) return;
    const k = p.nation.id;
    if (!by[k]) by[k] = [];
    if (by[k].length < 4) by[k].push(p);
  });
  return Object.keys(by).map(id => ({
    nation: NATIONS.find(n => n.id === id),
    squad: by[id],
    strength: by[id].reduce((s, p) => s + p.points, 0)
  })).sort((a, b) => b.strength - a.strength).slice(0, 8);
}

/* Etes-vous selectionne ? Il faut etre dans les quatre meilleurs du pays. */
function davisSelected(c){
  const sq = nationSquad(c, c.me.nation.id);
  return sq.some(p => p.isHuman);
}

function davisStatus(c, t){
  if (!davisSelected(c)) return 'no';
  const nats = davisNations(c);
  if (!nats.some(n => n.nation.id === c.me.nation.id)) return 'no';
  if (t.davisStage === 'final' && !c.flags.davis_qualified) return 'no';
  return 'direct';
}

function startDavis(c, t){
  const nats = davisNations(c);
  // Si la nation n'est pas dans les huit, on la reconstruit quand meme :
  // le joueur ne doit jamais se retrouver sans equipe.
  const mine = nats.find(n => n.nation.id === c.me.nation.id) || {
    nation: c.me.nation, squad: nationSquad(c, c.me.nation.id), strength: 0
  };
  const others = nats.filter(n => n.nation.id !== c.me.nation.id);
  const rounds = t.davisStage === 'final' ? 2 : 1;

  const st = {
    t, status:'direct', rounds, phase:'davis', davis:true,
    stage: t.davisStage,
    mine, pool: others,
    round: 0, myRoundsWon: 0, out:false, done:false,
    prize:0, pts:0, seeds:{},
    tie:null, ties:[]
  };
  nextTie(c, st);
  c.tour = st;
  return st;
}

function nextTie(c, st){
  // On tire un adversaire parmi les nations restantes, la plus forte d'abord.
  const opp = st.pool.shift() || davisNations(c).find(n => n.nation.id !== c.me.nation.id);
  st.tie = { opp, score:[0,0], mine:[], resolved:false };
}

/* L'adversaire du simple : le meilleur joueur d'en face. */
function davisOpponent(c){
  const st = c.tour;
  if (!st || !st.tie) return null;
  return st.tie.opp.squad.find(p => !p.isHuman) || st.tie.opp.squad[0];
}

/* Un résultat de plus dans les bilans par surface et par catégorie. */
function noteResult(c, surf, tier, won){
  c.recSurf = c.recSurf || { clay:{w:0,l:0}, hard:{w:0,l:0}, grass:{w:0,l:0} };
  c.recTier = c.recTier || {};
  if (c.recSurf[surf]) c.recSurf[surf][won ? 'w' : 'l']++;
  if (!c.recTier[tier]) c.recTier[tier] = { w:0, l:0 };
  c.recTier[tier][won ? 'w' : 'l']++;
}

/* Les cinq derniers matchs contre un même adversaire : [année, tournoi, tours restants, gagné]. */
function noteDuel(c, opp, t, tour, won){
  const h = c.h2h[opp.id]; if (!h) return;
  h.m = h.m || [];
  h.m.unshift([c.world.year, t.name, typeof tour === 'number' ? tour : -1, won ? 1 : 0]);
  if (h.m.length > 5) h.m.length = 5;
}

function resolveDavisTie(c, iWon){
  const st = c.tour, tie = st.tie;
  const opp = davisOpponent(c);

  c.h2h[opp.id] = c.h2h[opp.id] || { w:0, l:0, name:opp.name };
  iWon ? c.h2h[opp.id].w++ : c.h2h[opp.id].l++;
  iWon ? c.me.wins++ : c.me.losses++;
  iWon ? c.seasonLog.w++ : c.seasonLog.l++;
  noteResult(c, st.t.surf, st.t.tier, iWon);
  noteDuel(c, opp, st.t, 0, iWon);
  matchXP(c, opp, iWon);

  if (iWon) tie.score[0]++; else tie.score[1]++;
  tie.mine.push({ label:tx('Votre simple'), txt:`${c.me.name} — ${opp.name}`, won:iWon });

  // Deuxieme simple : votre coequipier contre le leur.
  const mate = st.mine.squad.find(p => !p.isHuman) || st.mine.squad[0];
  const oppMate = st.tie.opp.squad.filter(p => p.id !== opp.id)[0] || opp;
  const w2 = MatchEngine.quickWin(mate, oppMate, st.t.surf);
  if (w2) tie.score[0]++; else tie.score[1]++;
  tie.mine.push({ label:tx('Deuxième simple'), txt:`${mate.name} — ${oppMate.name}`, won:w2 });

  // Le double, decide par la profondeur de l'equipe.
  const depth = a => a.squad.slice(2).reduce((s,p) => s + (p._lvl || 60), 0) / Math.max(1, a.squad.slice(2).length);
  const dm = depth(st.mine) + rand(-4, 4), doo = depth(st.tie.opp) + rand(-4, 4);
  const wd = dm >= doo;
  if (wd) tie.score[0]++; else tie.score[1]++;
  tie.mine.push({ label:tx('Double'), txt:tx('Paire nationale'), won:wd });

  tie.resolved = true;
  const tieWon = tie.score[0] > tie.score[1];
  st.ties.push({ opp: tie.opp.nation, score: tie.score.slice(), won: tieWon, lines: tie.mine.slice() });

  if (!tieWon){
    st.out = true; st.done = true;
    if (st.stage === 'group') c.flags.davis_qualified = false;
    say(c, tx('Coupe Davis — élimination'),
        tx('{a} s\'incline {s} contre {b}. L\'aventure s\'arrête là.', { a: c.me.nation.name, s: tie.score[1] + '–' + tie.score[0], b: tie.opp.nation.name }), 'bad');
    c.moral = clamp(c.moral - 6, 0, 100);
    return;
  }

  st.myRoundsWon++;
  st.round++;
  c.moral = clamp(c.moral + 7, 0, 100);
  c.rep = clamp(c.rep + 2, 0, 100);

  if (st.round >= st.rounds){
    st.done = true;
    if (st.stage === 'group'){
      c.flags.davis_qualified = true;
      say(c, tx('Coupe Davis — qualifiés'),
          tx('{a} passe la phase de groupes. Rendez-vous en fin de saison pour la phase finale.', { a: c.me.nation.name }), 'good');
    } else {
      c.davis++;
      c.flags.davis_qualified = false;
      say(c, tx('COUPE DAVIS REMPORTÉE'),
          tx('{a} remporte la Coupe Davis. Une victoire qui ne rapporte pas un point au classement et qu\'on vous rappellera toute votre vie.', { a: c.me.nation.name }), 'good');
      c.moral = clamp(c.moral + 20, 0, 100);
      c.rep = clamp(c.rep + 10, 0, 100);
    }
    const prize = TIERS.davis.prize[Math.min(st.myRoundsWon, 3)] || 0;
    c.money += prize; c.earned += prize; st.prize = prize;
    return;
  }
  nextTie(c, st);
}

/* ───────────── Avance rapide ─────────────
   L'utilisateur choisit combien de semaines passer. On s'arrete des que
   quelque chose mérite son attention. */
const FF_STOPS = {
  all:    0,     // on joue tout soi-meme
  big:    8,     // on s'arrete pour les Masters 1000 et au-dessus
  majors: 10,    // on ne s'arrete que pour les Grands Chelems
  none:   99     // on ne s'arrete jamais pour un tournoi
};

/* Ce match mérite-t-il qu'on rende la main au joueur ?
   Demi-finale ou finale d'un Grand Chelem, du Masters ou d'un Masters 1000,
   et rencontre décisive de Coupe Davis. */
function isBigMatch(c, st){
  if (st.davis) return st.stage === 'final';
  if (st.phase !== 'main') return false;
  const left = st.rounds - st.myRoundsWon, tier = st.t.tier, r = c.me.rank || 999;
  /* Première saison, aucun match encore joué à la main : le tout premier match
     du tableau principal devient un match clé, quel que soit le tournoi. Un débutant à #800
     n'atteignait aucune finale et pouvait finir sa saison sans jamais toucher au
     moteur — c'est là que 43 % des abandons se produisaient. Il faut qu'il joue. */
  const ex = c.express;
  if (ex && (c.seasons || []).length === 0 && (ex.keyCount || 0) < ex.maxKeys){
    if (!ex.premierJoue) return true;
    /* Un seul match tenu en main dans toute la première saison, c'était trop peu
       pour accrocher. Deux autres rendez-vous : le premier tableau principal après
       la semaine 8, puis après la semaine 22 — et tout quart de finale atteint. */
    const n = ex.keyCount || 0, w = c.world.week;
    if (left <= 3) return true;
    /* …mais seulement face à un adversaire à sa portée : imposés contre plus fort,
       ces deux rendez-vous étaient perdus 9 fois sur 10. */
    if ((n < 2 && w >= 8) || (n < 3 && w >= 22)){
      const opp = myOpponent(c);
      // Le niveau du jour compte la fatigue : à mi-saison, elle pèse lourd.
      const moi = MatchEngine.effLevel(c.me, st.t.surf) - Math.max(0, 100 - c.fitness) * 0.045;
      if (opp && MatchEngine.effLevel(opp, st.t.surf) <= moi + 1.5) return true;
    }
  }
  /* La relève en face, ou un beau tour pendant la dernière saison : on le joue. */
  const prio = TIERS[tier].prio;
  if (c.releve && prio >= 3 && left <= 4){ const o = myOpponent(c); if (o && o.id === c.releve.id) return true; }
  if (c.derniere === c.world.year && prio >= 5 && left <= 3) return true;
  if (tier === 'slam')     return left <= 3;   // quart, demie, finale
  if (tier === 'olympics') return left <= 2;
  if (tier === 'finals')   return left <= 2;
  if (tier === 'm1000')    return left <= 2;   // demie, finale
  if (tier === 'atp500')   return left <= 1;
  if (tier === 'atp250')   return left <= 1 && r > 25;
  // Pour un joueur du circuit secondaire, une finale de Challenger est
  // le match de sa vie : elle mérite qu'on la joue.
  if (tier === 'ch125' || tier === 'ch75') return left <= 1 && r > 150;
  // Et pour qui n'a jamais rien gagne, une premiere finale ITF est un evenement.
  if (tier === 'itf25' || tier === 'itf15') return left <= 1 && r > 400;
  return false;
}

function quickTournament(c, t, status, opt){
  opt = opt || {};
  // On peut reprendre un tournoi laissé en plan après un match joué à la main.
  const st = (c.tour && c.tour.t.id === t.id && !c.tour.done)
    ? c.tour
    : ((t.tier === 'davis') ? startDavis(c, t) : startTournament(c, t, status));
  let guard = 0;
  while (!st.done && guard++ < 24){
    const opp = st.davis ? davisOpponent(c) : myOpponent(c);
    if (!opp){ resolveRound(c, true); continue; }
    if (opt.stopOnBig && isBigMatch(c, st)) return { st, pause:true, opp };
    const won = MatchEngine.quickWin(c.me, opp, t.surf);
    const mins = (TIERS[t.tier].bo5 && c.me.gender !== 'w') ? 150 : 95;
    c.fitness = clamp(c.fitness - matchCost(mins), 0, 100);
    matchWear(c, mins, t.surf);
    if (st.davis) resolveDavisTie(c, won); else resolveRound(c, won);
  }
  return { st, pause:false };
}

function fastForward(c, weeks, opt){
  opt = opt || {};
  const stopAt = FF_STOPS[opt.stopAt || 'big'];
  const log = [];
  let done = 0;

  for (let i = 0; i < weeks; i++){
    if (c.retired) break;

    // L'avance rapide s'inscrit toute seule aux tournois adaptes, sauf si
    // le joueur a deja planifie sa semaine depuis le calendrier.
    if (opt.autoEnter !== false && !isInjured(c) && !entryFor(c, c.world.week)){
      const best = bestFit(c, c.world.week);
      if (best && c.fitness > (opt.minFit != null ? opt.minFit : 42))
        enter(c, c.world.week, best.t.id);
    }

    const wk = beginWeek(c);

    if (wk.type === 'injured'){
      rehabWeek(c);
      const ri = endWeek(c, null);
      log.push({ week: c.world.week, txt: tx('Rééducation ({n} sem. restantes)', { n: wk.weeks }) });
      done++;
      if (ri.newYear) return { stop:'season', season:ri.season, log, done };
      continue;
    }

    if (wk.type === 'tournament'){
      const prio = TIERS[wk.t.tier].prio;
      if (prio >= stopAt){
        c.tour = null;
        return { stop:'tournament', t: wk.t, log, done };
      }
      const st = quickTournament(c, wk.t, wk.status).st;
      const res = st.davis
        ? (st.out ? tx('éliminé') : tx('qualifié'))
        : (st.out ? (st.phase === 'quali' ? tx('sorti en qualifs') : tx('{n} tour(s)', { n: st.myRoundsWon })) : tx('VAINQUEUR'));
      log.push({ week: c.world.week, txt: `${nomTournoi(wk.t.name)} — ${res}`,
                 pts: st.pts, prize: st.prize, good: !st.out });
      const tid = wk.t.id;
      c.tour = null;
      clearEntry(c, c.world.week);
      const r = endWeek(c, tid, (wk.t.span || 1) - 1);
      done += (wk.t.span || 1);
      if (c.me.injury && isInjured(c)) return { stop:'injury', log, done };
      if (r.event) return { stop:'event', event:r.event, log, done };
      if (r.newYear) return { stop:'season', season:r.season, log, done };
      continue;
    }

    // Semaine libre : on applique le programme choisi.
    const tr = opt.training || (c.fitness < 55 ? 'rest' : 'ground');
    train(c, tr, opt.intensity || 'normal');
    const r = endWeek(c, null);
    done++;
    log.push({ week: c.world.week, txt: (TRAININGS.find(x => x.id === tr) || {}).name || 'Travail' });
    if (c.me.injury && isInjured(c)) return { stop:'injury', log, done };
    if (r.event) return { stop:'event', event:r.event, log, done };
    if (r.newYear) return { stop:'season', season:r.season, log, done };
  }
  return { stop:null, log, done };
}

/* ═══════════════ MODE EXPRESS ═══════════════
   Une saison se joue en un plan et quelques matchs. Le reste du circuit
   tourne exactement comme en mode complet : mêmes tournois, même
   classement, mêmes blessures — simplement, on ne clique plus 46 fois. */

function expressBegin(c, plan, training){
  c.express = {
    plan: plan || 'points',
    training: training || 'ground',
    keyCount: 0, maxKeys: c.derniere === c.world.year ? 5 : 3,   // la dernière saison se joue un peu plus
    year: c.world.year,
    log: []
  };
}

/* Faut-il s'inscrire à ce tournoi, compte tenu du plan de l'année ? */
function expressWants(c, x){
  const ex = c.express, pl = SEASON_PLANS.find(p => p.id === ex.plan) || SEASON_PLANS[0];
  const t = x.t, tier = TIERS[t.tier];
  if (t.tier === 'davis' || t.tier === 'olympics') return true;   // on ne refuse pas son pays
  if (c.fitness < pl.restFit) return false;
  if (pl.majorsOnly && !t.major && tier.prio < 5) return R() < 0.25;
  if (pl.surfaceFocus && t.surf !== bestSurf(c) && !t.major) return R() < 0.20;
  return R() < pl.freq;
}

/* Avance jusqu'à ce que le joueur ait quelque chose à décider. */
function expressAdvance(c){
  const ex = c.express;
  if (!ex) return { type:'needPlan' };
  // Un choix narratif interrompu par un rechargement est reproposé, pas escamoté.
  if (c.pendingEvent){
    const pe = EVENTS.find(x => x.id === c.pendingEvent);
    if (pe) return { type:'event', event:pe };
    c.pendingEvent = null;
  }
  let guard = 0;

  while (guard++ < 400){
    if (c.retired || c.me.age > BAL.ageMax) return { type:'careerEnd' };

    /* Un tournoi laissé en plan (match clé joué) : on le termine.
       Le match clé peut avoir clos le tournoi — défaite, ou finale gagnée. Dans ce cas
       il n'y a plus rien à jouer, mais il reste tout à ranger : sans passer par ce bloc,
       l'inscription de la semaine survivait et le tournoi était intégralement rejoué. */
    /* Garde de fraîcheur : un c.tour qui ne correspond plus à l'inscription de la
       semaine est un résidu (renoncement, bascule de mode, rechargement au mauvais
       moment). Le traiter ici créditait ses points sur la mauvaise semaine. */
    if (c.tour && entryFor(c, c.world.week) !== c.tour.t.id && c.tour.done) c.tour = null;
    if (c.tour){
      const r = c.tour.done
        ? { st: c.tour, pause:false }
        : quickTournament(c, c.tour.t, c.tour.status, { stopOnBig: ex.keyCount < ex.maxKeys });
      if (r.pause){
        return { type:'keyMatch', t:c.tour.t, st:r.st, opp:r.opp }; }
      ex.log.push(expressLine(c, r.st));
      const tid = c.tour.t.id, span = (c.tour.t.span || 1) - 1;
      c.tour = null; clearEntry(c, c.world.week);
      const res = endWeek(c, tid, span);
      if (res.newYear) return { type:'seasonEnd', season:res.season, log:ex.log };
      if (res.event)   return { type:'event', event:res.event };
      continue;
    }

    const wk = beginWeek(c);

    if (wk.type === 'injured'){
      rehabWeek(c);
      const res = endWeek(c, null);
      if (res.newYear) return { type:'seasonEnd', season:res.season, log:ex.log };
      continue;
    }

    if (wk.type === 'tournament'){
      const r = quickTournament(c, wk.t, wk.status, { stopOnBig: ex.keyCount < ex.maxKeys });
      if (r.pause){
        return { type:'keyMatch', t:wk.t, st:r.st, opp:r.opp }; }
      ex.log.push(expressLine(c, r.st));
      const tid = wk.t.id, span = (wk.t.span || 1) - 1;
      c.tour = null; clearEntry(c, c.world.week);
      const res = endWeek(c, tid, span);
      if (res.newYear) return { type:'seasonEnd', season:res.season, log:ex.log };
      if (res.event)   return { type:'event', event:res.event };
      continue;
    }

    /* Semaine libre : on s'inscrit, on travaille, ou on donne des cours. */
    const best = bestFit(c, c.world.week);
    if (best && expressWants(c, best)){
      enter(c, c.world.week, best.t.id);
      continue;
    }
    const pl = SEASON_PLANS.find(p => p.id === ex.plan) || SEASON_PLANS[0];
    // L'axe est résolu chaque semaine, pas une fois pour l'année : « Ma faiblesse »
    // suit donc réellement l'attribut le plus en retard au fil de la saison.
    const tr = c.fitness < 42 ? 'rest'
             : (pl.teach && c.money < 0.05 && R() < 0.5) ? 'lessons'
             : trainingForAxis(c, ex.training);
    train(c, tr, 'normal');
    const res = endWeek(c, null);
    if (res.newYear) return { type:'seasonEnd', season:res.season, log:ex.log };
    if (res.event)   return { type:'event', event:res.event };
  }
  return { type:'seasonEnd', season:null, log:ex.log };
}

function expressLine(c, st){
  const t = st.t, tier = TIERS[t.tier];
  if (st.davis) return { name:t.name, res: st.out ? tx('éliminés') : tx('qualifiés'), good:!st.out, pts:0, surf:t.surf };
  const left = st.rounds - st.myRoundsWon;
  const res = st.out
    ? (st.phase === 'quali' ? tx('qualifications')
      : left === 1 ? tx('finale') : left === 2 ? tx('demi-finale') : left === 3 ? tx('quart')
      : st.myRoundsWon > 1 ? tx('{n} tours', { n: st.myRoundsWon }) : tx('{n} tour', { n: st.myRoundsWon }))
    : 'VAINQUEUR';
  return { name:t.name, tier:tier.short, res, good:!st.out || left <= 2,
           pts:st.pts, prize:st.prize, surf:t.surf };
}

/* Le joueur a joué son match clé : on inscrit le résultat et on repart.
   Le quota de matchs clés se décompte ICI, à la rencontre jouée, et non au moment où
   elle est proposée : sinon un simple rechargement de page sur l'écran du match en
   consommait un, et trois F5 suffisaient à brûler la saison entière. */
function expressResolveKey(c, won){
  const st = c.tour;
  if (!st) return;
  if (c.express){ c.express.keyCount = (c.express.keyCount || 0) + 1; c.express.premierJoue = true; }
  if (st.davis) resolveDavisTie(c, won); else resolveRound(c, won);
}

/* ───────────── Fin de saison ───────────── */
/* Faut-il envisager d'arreter ? Le jeu ne decide pas a votre place, mais il
   pose la question quand elle devient legitime. */
function retirementPressure(c){
  const age = c.me.age, body = bodyAvg(c), rank = c.me.rank || 2000;
  if (age < 29) return null;
  const reasons = [];
  if (body < 45){
    const zones = BODY_PARTS.filter(b => c.body[b.k] < 45)
      .sort((a2, b2) => c.body[a2.k] - c.body[b2.k]).slice(0, 3)
      .map(b => b.name.toLowerCase());
    reasons.push(tx('Votre corps ne suit plus : {z}.', { z: zones.join(', ') }));
  }
  if (rank > 300 && age >= 31) reasons.push(tx('Vous êtes {r}e mondial et les invitations se raréfient.', { r: rank }));
  if (c.money < -0.05) reasons.push(tx('Vos finances ne supportent plus une saison de plus.'));
  if (age >= 35) reasons.push(tx('À {a} ans, chaque saison est un sursis.', { a: age }));
  if (!reasons.length) return null;
  return { age, reasons, forced: age >= BAL.ageMax };
}

/* Comment la presse a résumé votre année. */
/* La presse commente chaque saison. La cascade va du plus spécifique au plus banal,
   et se termine désormais par une manchette « saison quelconque » : avant, une année
   moyenne — le cas le plus fréquent d'une carrière — n'affichait rien du tout. */
function seasonHeadline(c, s){
  const prev = c.seasons.length ? c.seasons[c.seasons.length-1] : null;
  const rang = c.me.rank || 9999;

  if (s.titles.some(t => /Melbourne|Paris|Londres|New York/.test(t)) || rang === 1)
    return pick(HEADLINES.great);
  if (s.titles.length >= 2 || (c.me.rank && rang <= 20))
    return pick(HEADLINES.good);
  if ((c.seasonLog.injWeeks || 0) >= 9) return pick(HEADLINES.injury);

  if (!prev) return pick(HEADLINES.rookie);
  if (prev.rank && rang <= prev.rank / 2.5 && rang < 400) return pick(HEADLINES.comeback);
  if (prev.rank && prev.rank <= 60 && rang > prev.rank * 2.5) return pick(HEADLINES.collapse);
  if (c.me.age >= 32) return pick(HEADLINES.twilight);

  // Une surface nettement au-dessus des deux autres, sur un volume suffisant.
  const rs = c.recSurf;
  if (rs){
    const t = k => rs[k].w + rs[k].l, pct = k => t(k) ? rs[k].w / t(k) : 0;
    const tri = ['clay','hard','grass'].filter(k => t(k) >= 20).sort((a,b) => pct(b) - pct(a));
    if (tri.length >= 2 && pct(tri[0]) - pct(tri[tri.length-1]) >= 0.22)
      return pick(HEADLINES.surface);
  }
  if (s.titles.length && rang > 150) return pick(HEADLINES.small);
  if (!s.titles.length && (s.prize || 0) > 0.9) return pick(HEADLINES.money);
  if (prev && rang > prev.rank * 1.6) return pick(HEADLINES.poor);
  return pick(HEADLINES.avg);
}

/* Les distinctions de fin d'année, décernées par le circuit. */
function seasonAwards(c, s){
  const out = [], prev = c.seasons.length ? c.seasons[c.seasons.length-1] : null;
  if (c.me.rank === 1) out.push('no1_year');
  if (prev && c.me.rank <= 80 && prev.rank > 130) out.push('breakthrough');
  if (prev && c.me.rank <= 120 && prev.rank > 220 && c.me.age >= 25) out.push('comeback');
  if (c.rep > 58 && R() < 0.30) out.push('fanfav');
  if (c.disc > 66 && R() < 0.25) out.push('sportsman');
  out.forEach(k => say(c, `${AWARDS[k].icon} ${AWARDS[k].name}`,
    tx('Le circuit vous décerne cette distinction pour la saison {a}.', { a: s.year }), 'good'));
  return out;
}

function endSeason(c){
  const w = c.world, me = c.me;
  const s = {
    year: w.year - 1,          // l'annee vient d'etre incrementee par advance()
    age: me.age, rank: me.rank, points: me.points,
    w: c.seasonLog.w, l: c.seasonLog.l,
    titles: c.seasonLog.titles.slice(), prize: c.seasonLog.prize,
    surfs: (c.seasonLog.surfs || []).slice(),
    injuries: c.seasonLog.injuries || 0, injWeeks: c.seasonLog.injWeeks || 0,
    // Photographie de fin de saison : c'est ce qui permettra de tracer les courbes.
    attrs: Object.assign({}, me.attrs),
    level: Math.round(World.refreshLevel(me) * 10) / 10,
    body: Math.round(bodyAvg(c)), rep: Math.round(c.rep),
    money: Math.round(c.money * 1000) / 1000
  };
  /* Le titre de presse de la saison, et les distinctions individuelles. */
  s.headline = seasonHeadline(c, s);
  s.awards = seasonAwards(c, s);
  c.awards = c.awards || {};
  s.awards.forEach(k => {
    c.awards[k] = (c.awards[k] || 0) + 1;
    applyFx(c, AWARDS[k].fx);
  });

  c.seasons.push(s);
  if (me.rank === 1) c.yearEndNo1++;           // les semaines, elles, sont comptées une par une (oneWeek)
  if (me.rank <= 10) c.top10Seasons++;
  c.prevYearRank = me.rank;
  /* Objectif de la saison écoulée */
  const ob = c.objective;
  if (ob && ob.year === s.year){
    const ok = objectiveDone(c);
    s.objective = { label: ob.label, ok };
    if (ok){
      c.money += ob.reward; c.earned += ob.reward;
      c.moral = clamp(c.moral + 12, 0, 100);
      say(c, tx('Objectif atteint — {x}', { x: ob.label }),
          tx('Prime de {m} versée. L\'équipe respire.', { m: money(ob.reward) }), 'good');
    } else {
      c.moral = clamp(c.moral - 10, 0, 100);
      say(c, tx('Objectif manqué — {x}', { x: ob.label }),
          tx('Pas de prime, et des conversations difficiles en perspective.'), 'bad');
    }
  }
  c.objective = null;

  /* Où en est le rival ? */
  const rv = c.rival;
  if (rv && !rv.retired){
    const d = (c.me.rank || 1600) - (rv.rank || 1600);
    const pool = d > 60 ? RIVAL_NEWS.ahead : d < -60 ? RIVAL_NEWS.behind : RIVAL_NEWS.close;
    s.rivalNews = tx(pick(pool)).replace('{rival}', rv.name);
  }

  c.seasonLog = { w:0, l:0, pts:0, prize:0, titles:[], surfs:[], injuries:0, injWeeks:0 };

  me.age++;
  me.peak = me.peak || 26;
  /* Déclin après le pic. Il est plafonné : un joueur de 36 ans a perdu de la
     vitesse, il n'est pas devenu immobile. Le mental, lui, continue de monter —
     mais il bute sur le même plafond de talent que le reste, sinon tout le monde
     finit à 99 et l'attribut cesse de distinguer les joueurs. */
  if (me.age > me.peak){
    const d = Math.min(3.0, (me.age - me.peak) * 0.42);
    me.attrs.spd = clamp(me.attrs.spd - d * 1.10, 38, 99);
    me.attrs.sta = clamp(me.attrs.sta - d * 1.00, 38, 99);
    me.attrs.fh  = clamp(me.attrs.fh  - d * 0.70, 35, 99);
    me.attrs.bh  = clamp(me.attrs.bh  - d * 0.70, 35, 99);
    me.attrs.ret = clamp(me.attrs.ret - d * 0.50, 35, 99);
    me.attrs.vol = clamp(me.attrs.vol - d * 0.30, 35, 99);
    me.attrs.srv = clamp(me.attrs.srv - d * 0.25, 35, 99);
    const menRoom = clamp((effPot(c) + ATTR_MARGE - me.attrs.men) / 9, 0, 1);
    me.attrs.men = clamp(me.attrs.men + 0.35 * menRoom, 20, 99);
    BODY_PARTS.forEach(b => { c.body[b.k] = clamp(c.body[b.k] - d * 0.9, 0, 100); });
  }
  World.refreshLevel(me);

  // Notoriété
  // On oublie vite un joueur, mais jamais completement : plancher a 5.
  const repGain = clamp((70 - me.rank) * 0.07, -2, 9)
    + traitFx(c, 'repYear') + staffFx(c, 'rep') * 0.4;   // le caractère, et un entraîneur connu
  c.rep = clamp(c.rep + repGain, 5, 100);

  // Contrats de sponsoring
  c.sponsors = c.sponsors.filter(sp => { sp.years--; return sp.years > 0; });

  say(c, tx('Bilan {a}', { a: s.year }),
      tx('Vous terminez la saison #{r} mondial avec {p} points. {w} victoires, {l} défaites, {t} titre(s). {m} de gains en tournoi.',
         { r: s.rank, p: s.points, w: s.w, l: s.l, t: s.titles.length, m: money(s.prize) }), 'info');
  if (c.derniere === s.year) s.derniere = true;
  return s;
}

/* ───────────── La dernière saison ─────────────
   Elle s'annonce, elle se joue, et l'on peut se raviser une fois. */
function peutAnnoncer(c){
  return !c.retired && c.derniere !== c.world.year && !c.flags.wants_retire
      && (c.seasons || []).length >= 3 && (c.me.age >= 30 || !!retirementPressure(c));
}
function annoncerDerniere(c){
  c.derniere = c.world.year;
  c.moral = clamp(c.moral + 8, 0, 100); c.rep = clamp(c.rep + 4, 0, 100);
  if (c.express){ c.express.maxKeys = 5; }
  say(c, tx('Votre dernière saison'),
      tx('C\'est annoncé : {a} sera votre dernière saison. Les tournois l\'ont noté avant vous.', { a: c.world.year }), 'info');
}
function seRaviser(c){ c.derniere = 0; c.sursis = (c.sursis || 0) + 1; c.rep = clamp(c.rep - 3, 0, 100);
  delete c.flags.farewell_tour; delete c.flags.farewell; }

/* L'adversaire du dernier match : celui qu'on a le plus croisé, même s'il a raccroché.
   Le public ne vient pas voir un classement : on remet les deux joueurs au même niveau.
   On travaille sur une copie, rien de ce match ne touche au circuit. */
function dernierAdversaire(c, surf){
  const n = p => { const h = p && c.h2h[p.id]; return h ? h.w + h.l : 0; };
  let role = 'rival', p = c.rival;
  if (c.ancienRival && n(c.ancienRival) >= n(p)){ p = c.ancienRival; role = 'ancien'; }
  if (n(p) < 2){
    const x = c.world.ranking.filter(q => !q.isHuman).sort((a, b) => n(b) - n(a))[0];
    if (c.releve){ p = c.releve; role = 'releve'; }
    else if (x && n(x) >= 3 && n(x) > n(p)){ p = x; role = 'croise'; }
  }
  /* Le même joueur, ramené à portée : on fait jouer le match pour rien, plusieurs fois, et
     on ajuste jusqu'à ce qu'il se gagne un peu plus d'une fois sur deux. */
  const q = Object.assign({}, p, { attrs: Object.assign({}, p.attrs), fatigue: 0, form: 62 });
  const regler = d => { ATTR_KEYS.forEach(k => { q.attrs[k] = clamp(p.attrs[k] + d, 15, 99); }); World.refreshLevel(q); };
  const tac = scout(c, q, surf).tactic, N = 36;
  const gagne = () => { let v = 0;
    for (let i = 0; i < N; i++){ const m = MatchEngine.create(c.me, q, { surface: surf, tacticA: tac, interactive: false });
      MatchEngine.playSilent(m); if (m.winner === 0) v++; }
    return v / N; };
  let d = MatchEngine.effLevel(c.me, surf) - MatchEngine.effLevel(q, surf) - 3, pas = 5;
  for (let i = 0; i < 6; i++){ regler(d); d += gagne() > 0.57 ? pas : -pas; pas *= 0.62; }
  regler(d);
  return { p: q, role, h2h: c.h2h[p.id] || null };
}

/* ───────────── Le nom de la carrière ─────────────
   Les faits, puis la première fin de FINS (suites.js) qui leur correspond. */
function faits(c){
  const me = c.me, S = c.seasons || [], surf = { clay:0, hard:0, grass:0 };
  me.slams.forEach(s => { if (surf[s.surf] != null) surf[s.surf]++; });
  const n = p => { const h = p && c.h2h[p.id]; return h ? h.w + h.l : 0; };
  const duo = n(c.ancienRival) > n(c.rival) ? c.ancienRival : c.rival;
  const top = S.reduce((b, s) => !b || s.rank < b.rank ? s : b, null);
  return { records: typeof Livre !== 'undefined' ? Livre.vue(c).filter(x => x.tenu).length : 0,
    slam: me.titles.slam, slamSurf: surf, no1: c.weeksNo1 || 0, best: me.bestRank || 9999,
    carriereSlam: hasCareerSlam(c), or: c.olympic || 0, finales: c.slamFinals || 0, davis: c.davis || 0,
    duels: n(duo), duo: duo ? duo.name : '', ruine: !!c.flags.ruine,
    blesse: S.reduce((t, s) => t + (s.injWeeks || 0), (c.seasonLog || {}).injWeeks || 0),
    ageBest: top ? top.age : me.age, age: me.age, saisons: S.length };
}
function finDe(c){
  if (typeof FINS === 'undefined') return null;
  const f = faits(c), x = FINS.find(y => y.si(f)) || FINS[FINS.length - 1];
  return { id: x.id, icon: x.icon, nom: tx(c.me.gender === 'w' && x.nomF || x.nom), txt: tx(x.txt, { rival: f.duo }) };
}
/* Ce que sont devenus les choix : trois lignes au plus. */
function epilogues(c){
  if (typeof EPILOGUES === 'undefined') return [];
  return EPILOGUES.filter(e => [].concat(e.flag).some(k => c.flags[k]) && !(e.sauf && c.flags[e.sauf]))
    .slice(0, 3).map(e => tx(e.t, { rival: c.rival ? c.rival.name : '' }));
}

/* ───────────── Score final ───────────── */
function careerScore(c){
  const t = c.me.titles;
  let sc = t.slam*24 + t.finals*12 + t.m1000*6.5 + t.atp500*3 + t.atp250*1.6
         + t.ch*0.35 + t.itf*0.08
         + c.yearEndNo1*16 + c.weeksNo1*0.10
         + c.davis*7 + c.medals*4
         + Math.max(0, 100 - (c.me.bestRank||2400)) * 0.34
         + c.me.wins * 0.045
         + c.top10Seasons * 3;
  if (hasCareerSlam(c)) sc += 25;
  sc += Math.max(0, World.levelOf(c.me) - 55) * 0.35;
  return Math.round(sc * (DIFFS[c.diff || 0] || DIFFS[0]).mult);
}
function hasCareerSlam(c){
  const set = new Set(c.me.slams.map(s => s.name));
  return ['Melbourne','Paris','Londres','New York'].every(n => set.has(n));
}
function tierFor(score){ return SCORE_TIERS.find(t => score >= t.min) || SCORE_TIERS[SCORE_TIERS.length-1]; }
function percentile(score){
  let p = 0;
  for (let i = 0; i < SCORE_PERCENTILES.length && score >= SCORE_PERCENTILES[i]; i++) p = i+1;
  return p;
}

/* ───────────── Effets narratifs ───────────── */
function applyFx(c, fx){
  if (!fx) return [];
  const log = [], me = c.me;
  /* Un gain narratif reste soumis au plafond, comme l'entraînement et les matchs :
     sans ça, les événements suffisaient à emmener un attribut à 99 quel que soit le
     talent — c'est ce qui donnait 99 de mental à tout le monde, puisque les trois
     quarts de la progression mentale venaient de là. Les malus, eux, mordent toujours
     à pleine force. `add` renvoie le gain réellement obtenu : on affiche celui-là et
     non la valeur nominale, sinon le jeu annoncerait des points qu'il ne donne pas. */
  const add = (k, v) => {
    const room = v > 0 ? clamp((effPot(c) + ATTR_MARGE - me.attrs[k]) / 9, 0, 1) : 1;
    const before = me.attrs[k];
    me.attrs[k] = clamp(me.attrs[k] + v * room, 20, 99);
    return me.attrs[k] - before;
  };
  const push = (label, v, unit) => log.push({ label, v, unit: unit || '' });

  for (const k in fx){
    const v = fx[k];
    switch (k){
      case 'f':  push(tx('Fond de court'), Math.max(add('fh', v), add('bh', v))); break;
      case 's':  push(tx('Service'), add('srv', v)); break;
      case 'p':  push(tx('Physique'), Math.max(add('spd', v), add('sta', v))); break;
      case 'm':  push(tx('Mental'), add('men', v)); break;
      case 'srv': case 'ret': case 'fh': case 'bh': case 'vol': case 'spd': case 'sta': case 'men':
        push(ATTRS.find(a => a.k === k).name, add(k, v)); break;
      case 'rep':  c.rep  = clamp(c.rep + v, 0, 100);  push(tx('Notoriété'), v); break;
      case 'mor':  c.moral= clamp(c.moral + v, 0, 100);push(tx('Moral'), v); break;
      case 'form': c.fitness = clamp(c.fitness + v, 0, 100); push(tx('Fraîcheur'), v); break;
      case 'disc': c.disc = clamp(c.disc + v, 0, 100); push(tx('Discipline'), v); break;
      case 'body': BODY_PARTS.forEach(b => c.body[b.k] = clamp(c.body[b.k] + v, 0, 100));
                   push(tx('État du corps'), v); break;
      case 'money': c.money += v; if (v>0) c.earned += v;
                    log.push({ label:'', v, unit:'money' }); break;
      case 'inj': {
        const part = weakestPart(c);
        c.me.injuredUntil = c.world.absWeek + v;
        c.me.injury = { part:part.k, name:part.name, level:'strain', label:tx('Blessure'), weeks:v, total:v };
        log.push({ label:tx('Indisponibilité'), v, unit:' sem.' }); break; }
      case 'clay': case 'hard': case 'grass':
        me.surf[k] = clamp(me.surf[k] + v, -16, 16);
        push(SURFACES[k].short, v); break;
      case 'bestSurf': { const b = bestSurf(c); me.surf[b] = clamp(me.surf[b]+v,-16,16); push(SURFACES[b].short, v); break; }
      case 'worstSurf': { const b = worstSurf(c); me.surf[b] = clamp(me.surf[b]+v,-16,16); push(SURFACES[b].short, v); break; }
      case 'otherSurf': { const b = bestSurf(c);
        ['clay','hard','grass'].forEach(k2 => { if (k2!==b) me.surf[k2] = clamp(me.surf[k2]+v,-16,16); });
        push(tx('Autres surfaces'), v); break; }
      case 'trait':
        if (!c.traits.includes(v) && TRAITS[v]){ c.traits.push(v);
          log.push({ label: TRAITS[v].icon + ' ' + TRAITS[v].name, v:0, unit:'trait' }); }
        break;
      case 'flag': c.flags[v] = true; if (v === 'medal') c.medals++;
        (c.flagsAt = c.flagsAt || {})[v] = c.world.year;          // la date : les suites attendent leur heure
        if (v === 'farewell_tour' || v === 'farewell') c.derniere = c.world.year;
        break;
      /* Un avantage psychologique pris sur le rival : il compte vraiment. */
      case 'h2h':
        if (c.rival){
          const k2 = c.rival.id;
          c.h2h[k2] = c.h2h[k2] || { w:0, l:0, name:c.rival.name };
          c.h2h[k2].w += v;
          log.push({ label:tx('Ascendant sur {x}', { x: c.rival.name }), v, unit:'h2h' });
        }
        break;
      case 'clutchRival':
        c.clutchVsRival = (c.clutchVsRival || 0) + v;
        push(tx('Sang-froid face au rival'), v); break;
      /* Un bonus (ou malus) de points appliqué au total de la saison. */
      case 'pts':
        c.ptsBonus = (c.ptsBonus || 0) + v;
        log.push({ label:tx('Points de la saison'), v: Math.round(v*100), unit:' %' });
        break;
      case 'retire': c.flags.wants_retire = true; c.derniere = c.world.year; break;
    }
  }
  World.refreshLevel(me);
  return log;
}
function bestSurf(c){ return ['clay','hard','grass'].sort((a,b) => c.me.surf[b]-c.me.surf[a])[0]; }
function worstSurf(c){ return ['clay','hard','grass'].sort((a,b) => c.me.surf[a]-c.me.surf[b])[0]; }

/* ───────────── Événements narratifs, déclenchés par le contexte ───────────── */
function eligibleEvent(c, e){
  const q = e.cond || {}, rank = c.me.rank, age = c.me.age;
  if (c.usedEvents.includes(e.id)) return false;
  if (q.sexe && q.sexe !== c.me.gender) return false;
  if (q.aMin != null && age < q.aMin) return false;
  if (q.aMax != null && age > q.aMax) return false;
  if (q.rMin != null && rank < q.rMin) return false;
  if (q.rMax != null && rank > q.rMax) return false;
  if (q.minMor != null && c.moral < q.minMor) return false;
  if (q.maxMor != null && c.moral > q.maxMor) return false;
  if (q.minRep != null && c.rep < q.minRep) return false;
  if (q.maxForm != null && c.fitness > q.maxForm) return false;
  if (q.maxDisc != null && c.disc > q.maxDisc) return false;
  if (q.flag != null){
    // Une marque sans date vient d'une carrière plus ancienne : elle a assez attendu.
    const l = [].concat(q.flag).filter(k => c.flags[k]);
    if (!l.length) return false;
    if (q.delai && !l.some(k => c.world.year - ((c.flagsAt || {})[k] || 0) >= q.delai)) return false;
  }
  if (q.noFlag != null && c.flags[q.noFlag]) return false;
  if (q.argent != null && c.money < q.argent) return false;
  if (q.derniere && c.derniere !== c.world.year) return false;
  return true;
}
/* Les événements déjà lus dans une carrière précédente reviennent rarement. La liste
   vient de la page (elle est propre à l'appareil) et ne joue jamais dans le défi du
   jour, qui doit être le même pour tous. */
let DEJA = null;
function dejaLus(ids){ DEJA = ids && ids.length ? new Set(ids) : null; }
function poidsEvent(c, e){
  const q = e.cond || {};
  return (e.w || 1) * (DEJA && !c.defi && !q.delai && !q.derniere && DEJA.has(e.id) ? 0.12 : 1);
}
function pickEvent(c){
  const pool = EVENTS.filter(e => eligibleEvent(c, e));
  if (!pool.length) return null;
  const total = pool.reduce((s,e) => s + poidsEvent(c, e), 0);
  let r = R() * total;
  // On note l'événement en attente : s'il est tiré puis que la page est rechargée avant
  // que le joueur ait choisi, il doit lui être reproposé — sinon usedEvents l'interdit à vie.
  for (const e of pool){ r -= poidsEvent(c, e);
    if (r <= 0){ c.usedEvents.push(e.id); c.pendingEvent = e.id; return e; } }
  return null;
}
function resolveOption(c, opt){
  // L'événement est traité : l'invariant appartient ici, pas à l'écran qui l'affiche.
  // expressAdvance renvoie {type:'event'} tant que pendingEvent est posé, donc tout
  // appelant qui oublierait de le lever figerait le mode Express en boucle.
  c.pendingEvent = null;
  const total = opt.outcomes.reduce((s,o) => s + o.weight, 0);
  let r = R() * total, out = opt.outcomes[opt.outcomes.length-1];
  for (const o of opt.outcomes){ r -= o.weight; if (r <= 0){ out = o; break; } }
  const texte = String(out.text)
    .replace(/\{rival\}/g, c.rival ? c.rival.name : '')
    .replace(/\{nation\}/g, c.me.nation.name)
    .replace(/\{rang\}/g, '#' + c.me.rank).replace(/\{age\}/g, c.me.age);
  return { text: texte, log: applyFx(c, out.fx) };
}

/* ───────────── Badges ───────────── */
function checkBadges(c){
  const t = c.me.titles, got = [];
  const yes = id => { if (!c.badges.includes(id)){ c.badges.push(id); got.push(id); } };
  const atp = t.slam + t.finals + t.m1000 + t.atp500 + t.atp250;
  const bySlamYear = {};
  c.me.slams.forEach(s => { bySlamYear[s.year] = (bySlamYear[s.year]||0)+1; });

  if (c.me.wins > 0) yes('first_pro');
  if (c.me.bestRank <= 100) yes('top100');
  if (c.seasons.some(s => s.rank <= 100 && s.age < 20)) yes('top100_20');
  if (atp >= 1)  yes('first_atp');
  if (atp >= 10) yes('title_10');
  if (atp >= 30) yes('title_30');
  if (t.m1000 >= 1) yes('m1000_first');
  if (t.m1000 >= 5) yes('m1000_5');
  if (t.finals >= 1) yes('finals_win');
  if (t.slam >= 1)  yes('slam_first');
  if (t.slam >= 3)  yes('slam_3');
  if (t.slam >= 10) yes('slam_10');
  if (t.slam >= 20) yes('slam_20');
  if (hasCareerSlam(c)) yes('career_slam');
  if (Object.values(bySlamYear).some(v => v >= 4)) yes('slam_year');
  if (c.me.slams.some(s => s.age < 21)) yes('slam_young');
  if (c.me.slams.some(s => s.age > 33)) yes('slam_old');
  if (c.me.bestRank === 1) yes('no1');
  if (c.yearEndNo1 >= 1) yes('no1_year');
  if (c.weeksNo1 >= 100) yes('no1_100w');
  if (c.top10Seasons >= 5) yes('top10_5y');
  if (c.medals >= 1) yes('olympic');
  if (c.davis >= 1) yes('davis');
  if (c.me.surf.clay  >= 12) yes('clay_king');
  if (c.me.surf.grass >= 12) yes('grass_king');
  if (c.me.surf.hard  >= 12) yes('hard_king');
  if (c.me.wins >= 500)  yes('wins500');
  if (c.me.wins >= 1000) yes('wins1000');
  if (c.me.age >= 37) yes('long');
  if (c.earned >= 50) yes('rich');
  if (t.slam >= 1 && c.me.pot < 75) yes('underdog');
  // Il faut y avoir été, en être sorti, puis être remonté jusqu'au top 10.
  const chute = c.seasons.findIndex((s, i) => s.rank > 300 && c.seasons.slice(0, i).some(x => x.rank <= 300));
  if (chute > 0 && (c.me.rank <= 10 || c.seasons.slice(chute + 1).some(s => s.rank <= 10))) yes('phoenix');
  if (c.retired && (!c.me.bestRank || c.me.bestRank > 100)) yes('zero');
  if (c.seasons.some(s => (s.surfs||[]).length >= 3)) yes('triple');
  if (hasCareerSlam(c) && c.medals >= 1) yes('golden_slam');
  const rv = c.h2h[c.rival.id];
  if (rv && rv.w >= 10 && rv.l === 0) yes('nemesis');
  return got;
}

return { create, DIFFS, jeuDe, money, say, unread, staffOf, staffFx, weeklyCost, canHire, effPot,
         checkDette, DETTE_STAFF, DETTE_FIN,
         applyStaffPack, currentStaffPack, trainingForAxis,
         bodyAvg, weakestPart, stressBody, healBody, rollInjury, isInjured, injuryWeeksLeft,
         train, rehabWeek, weekEconomy, sponsorOffers, matchXP,
         eligibleTournaments, bestFit, fitOf, enter, entryFor, clearEntry, defending,
         startTournament, myOpponent, roundName, resolveRound, finishTournament,
         startDavis, davisOpponent, resolveDavisTie, davisStatus, davisNations,
         nationSquad, davisSelected, fastForward, quickTournament, seedOf, FF_STOPS,
         buildMainDraw, makeQualiOpponent,
         beginWeek, endWeek, matchCost, matchWear, endSeason,
         expressBegin, expressAdvance, expressResolveKey, isBigMatch,
         traitFx, noterBadges, texteCarnet, peutAnnoncer, annoncerDerniere, seRaviser, dernierAdversaire,
         faits, finDe, epilogues, dejaLus,
         scout, makeObjective, objectiveDone, retirementPressure, clutchAgainst, noteResult,
         seasonHeadline, seasonAwards, careerScore, hasCareerSlam, tierFor, percentile,
         applyFx, pickEvent, resolveOption, checkBadges, bestSurf, worstSurf };
})();
