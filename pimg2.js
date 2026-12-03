const fs = require('fs');
let h = fs.readFileSync('public/index.html', 'utf8');
if (h.includes('imgMode')) { console.log('Déjà fait.'); process.exit(0); }
if (!h.includes('function shareGame') || !h.includes('</body>')) { console.log("ERREUR : installe d'abord le style noir et or."); process.exit(1); }
const code = String.raw`<style>
.ibox{position:relative;width:100%;margin:0 auto;overflow:hidden}
.ibox img{width:100%;height:100%;display:block}
.ibox.crop img{position:absolute;left:0;top:0;height:100%;width:auto;max-width:none}
.hz{position:absolute;border:0;background:transparent;cursor:pointer;padding:0}
.tp{position:absolute;display:flex;align-items:center;justify-content:center;text-align:center;overflow:hidden;font-style:italic;font-weight:800;color:#2a1030;background:linear-gradient(#fdf6f6,#f8e9e9);padding:2px 8px;line-height:1.15}
.tp.dark{background:#0b0b12;color:#fff;font-style:normal;font-size:.72rem;padding:0 4px}
.dbg .hz{outline:2px solid #0f0;background:#0f03}
.dbg .tp{outline:2px solid #f0f}
#mbox.imgmode{background:none;border:0;box-shadow:none;padding:0}
.imgmode #mbtns button{background:#0a0612;color:#fff;border-color:var(--gl)}
.imgmode .who{margin-top:8px}
#mbtns:empty{display:none}
</style>
<script>
/* imgMode : écrans en images avec zones [gauche%, haut%, largeur%, hauteur%] */
const ZONES = {
  accueil: { ratio: 354/580, start:[16.4,74.5,66.4,10], rank:[8,87,25,11], set:[37,87,26,11], share:[67,87,26,11] },
  menu:    { ratio: 470/469, play:[11.1,49.5,50.9,11.7], rank:[11.1,63,50.9,10.8], set:[11.1,75.3,50.9,10.8], quit:[11.1,88.2,50.9,10.8], name:[21.3,4.1,19.1,4.6] },
  choix:   { ratio: 345/342, v:[5.8,21,42,44], g:[52,21,42,44], cancel:[23,76.5,54,14.5] },
  verite:  { ratio: 378/346, ok:[27.5,80.5,45,13.5], txt:[11,32,78,22] },
  gage:    { ratio: 347/340, ok:[24.5,80.5,51,14], txt:[11,33,78,21] }
};
const HAVE = {};
const pos = z => 'left:' + z[0] + '%;top:' + z[1] + '%;width:' + z[2] + '%;height:' + z[3] + '%';
const zoneBtn = (z, act) => '<button class="hz" style="' + pos(z) + '" onclick="' + act + '"></button>';
if(location.search.indexOf('zones') >= 0) document.body.classList.add('dbg');

function buildSplash(){
  const z = ZONES.accueil;
  $('splash').style.padding = '0';
  $('splash').innerHTML = '<div class="ibox" style="aspect-ratio:' + z.ratio + '"><img src="img/accueil.png">' +
    zoneBtn(z.start, 'start()') + zoneBtn(z.rank, "show('ranking')") + zoneBtn(z.set, "show('settings')") + zoneBtn(z.share, 'shareGame()') + '</div>';
}
function buildMenu(){
  const z = ZONES.menu;
  $('menu').style.padding = '0';
  $('menu').innerHTML = '<div class="ibox crop" style="aspect-ratio:' + z.ratio + '"><img src="img/menu.png">' +
    '<div class="tp dark" style="' + pos(z.name) + '"><span id="myname">Joueur</span></div>' +
    '<span id="crown" style="display:none">0</span>' +
    zoneBtn(z.play, 'play()') + zoneBtn(z.rank, "show('ranking')") + zoneBtn(z.set, "show('settings')") + zoneBtn(z.quit, 'quit()') + '</div>';
  setMyName();
}
['accueil','menu','choix','verite','gage'].forEach(k => {
  const i = new Image();
  i.onload = () => { HAVE[k] = true; if(k === 'accueil') buildSplash(); if(k === 'menu') buildMenu(); };
  i.src = 'img/' + k + '.png';
});

const _openChoose = openChoose;
openChoose = function(){
  if(!HAVE.choix) return _openChoose();
  const z = ZONES.choix, sp = P(S.spinnerPid);
  openModal('<div class="ibox" style="aspect-ratio:' + z.ratio + '"><img src="img/choix.png">' +
    zoneBtn(z.v, "socket.emit('pick','truth')") + zoneBtn(z.g, "socket.emit('pick','dare')") + zoneBtn(z.cancel, "socket.emit('passPick')") + '</div>' +
    '<div class="who">' + (sp ? esc(sp.name) : 'Le joueur') + ' va te lire la carte</div>', [], 'choose');
  $('mbox').classList.add('imgmode');
};

function cardImgHtml(ch, pending){
  const dare = ch.type === 'dare', z = dare ? ZONES.gage : ZONES.verite, k = dare ? 'gage' : 'verite';
  const L = ch.text.length, fs = L > 90 ? .72 : L > 60 ? .85 : L > 35 ? 1 : 1.15;
  return '<div class="ibox" style="aspect-ratio:' + z.ratio + '"><img src="img/' + k + '.png">' +
    '<div class="tp" style="' + pos(z.txt) + ';font-size:' + fs + 'rem">' + esc(ch.text) + '</div>' +
    (pending ? zoneBtn(z.ok, "confirmDone('" + ch.cid + "')") : '') + '</div>' +
    '<div class="who">pour <b>' + esc(ch.forName) + '</b></div>';
}
const _showChallenge = showChallenge;
showChallenge = function(cid){
  const ch = challenges.find(c => c.cid === cid);
  if(!ch || !HAVE[ch.type === 'dare' ? 'gage' : 'verite']) return _showChallenge(cid);
  if(ch.status !== 'pending'){
    openModal(cardImgHtml(ch, false) + '<small>' + (ch.status === 'done' ? '✅ Réalisé' : '⏭ Passé') + '</small>', [['Fermer', closeModal]], 'ch');
  } else {
    openModal(cardImgHtml(ch, true), [['Passer', () => resolve(cid, 'skipped')], ['Plus tard', closeModal]], 'ch');
  }
  $('mbox').classList.add('imgmode');
};
</script>
`;
h = h.replace('</body>', () => code + '</body>');
fs.writeFileSync('public/index.html', h);
console.log('OK : écrans en images activés.');
