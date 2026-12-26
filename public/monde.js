/* ═══════════════════ CONSTRUCTION DU CIRCUIT, HORS DE L'ÉCRAN ═══════════════════
   Créer le monde (1 150 joueurs, une saison jouée à blanc) prend plusieurs
   secondes sur un téléphone. Fait sur le fil principal, l'écran se fige.
   Ce fichier tourne dans un Web Worker : il construit la carrière et la renvoie
   sous sa forme de sauvegarde, que la page relit comme n'importe quelle reprise. */
self.window = self;
let pret = false;
self.onmessage = e => {
  const o = e.data || {};
  try {
    if (!pret){
      const v = o.v ? '?v=' + o.v : '';
      importScripts('alea.js' + v, 'data.js' + v, 'events.js' + v, 'events2.js' + v, 'suites.js' + v, 'tour.js' + v,
                    'match.js' + v, 'world.js' + v, 'livre.js' + v, 'career.js' + v, 'save.js' + v);
      if (o.langue && o.langue !== 'fr'){
        try { importScripts('traductions.' + o.langue + '.js' + v, 'traductions2.' + o.langue + '.js' + v); } catch (e){}
      }
      if (o.gender === 'w'){ try { importScripts('feminin.' + (o.langue || 'fr') + '.js' + v); } catch (e){} }
      self.TR = fr => { const s = (self.__DICO || {})[fr] || fr; return (self.__FEM || {})[s] || s; };
      pret = true;
    }
    const c = Career.create({
      nation: NATIONS[o.nation], style: STYLES[o.style], origin: ORIGINS[o.origin],
      lifestyle: LIFESTYLES[o.lifestyle], gender: o.gender, diff: o.diff, name: o.name
    });
    c.mode = o.mode || 'full';
    self.postMessage({ ok: true, save: JSON.stringify(Save.serialize(c)) });
  } catch (err){
    self.postMessage({ ok: false, erreur: String(err && err.message || err) });
  }
};
