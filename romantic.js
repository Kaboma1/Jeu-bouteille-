const fs = require('fs');
const r = f => fs.readFileSync(__dirname + '/' + f, 'utf8').split('\n').map(x => x.trim()).filter(Boolean);
module.exports = {
  truth: r('verites.txt'),
  dare: r('gages.txt').concat(r('duo.txt').map(t => "Défi à deux (avec l'accord des deux joueurs) : " + t))
};
