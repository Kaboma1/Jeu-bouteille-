const fs = require('fs');
const r = f => { try { return fs.readFileSync(__dirname + '/' + f, 'utf8').split('\n').map(x => x.trim()).filter(Boolean); } catch (e) { return []; } };
const mk = (list, a) => list.map(t => ({ t, a }));
module.exports = {
  truth: mk(r('vt.txt'), 'all').concat(mk(r('vh.txt'), 'M'), mk(r('vf.txt'), 'F')),
  dare: mk(r('gt.txt'), 'all').concat(mk(r('gh.txt'), 'M'), mk(r('gf.txt'), 'F'))
};
