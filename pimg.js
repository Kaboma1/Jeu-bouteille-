const fs = require('fs');
let h = fs.readFileSync('public/index.html', 'utf8');
if (h.includes('assetsOptional')) { console.log('Déjà fait.'); process.exit(0); }
if (!h.includes('</body>')) { console.log('ERREUR : index.html'); process.exit(1); }
const code = String.raw`<script>
/* assetsOptional : images facultatives dans public/img */
(function(){
  const load = (f, ok) => { const i = new Image(); i.onload = () => ok(f); i.src = 'img/' + f; };
  const css = t => { const s = document.createElement('style'); s.textContent = t; document.head.appendChild(s); };
  load('fond.jpg', f => css("body::before{content:'';position:fixed;inset:0;z-index:-1;background:linear-gradient(#0009,#000c),url(img/" + f + ") center/cover no-repeat}"));
  load('logo.png', f => document.querySelectorAll('.logo').forEach(e => { e.style.cssText = 'background:none;filter:none'; e.innerHTML = '<img src="img/' + f + '" style="width:100%;max-width:340px;display:block;margin:0 auto">'; }));
  load('table.png', f => css("#table{background:url(img/" + f + ") center/contain no-repeat;border:0;box-shadow:none}#table::after{display:none}"));
  load('bouteille.png', f => {
    const tag = '<img src="img/' + f + '" style="width:100%;height:100%;object-fit:contain;display:block">';
    $('bottle').innerHTML = tag;
    document.querySelectorAll('.hb').forEach(e => e.innerHTML = tag);
  });
})();
</script>
`;
h = h.replace('</body>', () => code + '</body>');
fs.writeFileSync('public/index.html', h);
console.log('OK : images facultatives activées.');
