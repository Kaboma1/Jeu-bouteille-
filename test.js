const c = require('./cartes.js');
for (const t of ['truth', 'dare']) {
  const n = { all: 0, M: 0, F: 0 };
  c[t].forEach(x => n[x.a]++);
  console.log(t === 'truth' ? 'VÉRITÉS' : 'GAGES', '- mixtes:', n.all, '| hommes:', n.M, '| femmes:', n.F);
}
const pool = (t, g) => c[t].filter(x => x.a === 'all' || x.a === g);
let erreurs = 0;
for (const g of ['M', 'F']) {
  const other = g === 'M' ? 'F' : 'M';
  for (const t of ['truth', 'dare']) {
    const p = pool(t, g);
    erreurs += p.filter(x => x.a === other).length;
    console.log(g === 'M' ? 'Homme' : 'Femme', t === 'truth' ? 'vérités' : 'gages', 'possibles :', p.length);
  }
}
console.log('Cartes mal classées :', erreurs);
console.log('--- Réservées aux hommes ---');
c.truth.concat(c.dare).filter(x => x.a === 'M').forEach(x => console.log(' •', x.t));
console.log('--- Réservées aux femmes ---');
c.truth.concat(c.dare).filter(x => x.a === 'F').forEach(x => console.log(' •', x.t));
