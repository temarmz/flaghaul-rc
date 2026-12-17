/* Bundle a complete local edition. No runtime server, install, fetch or module loader required. */
const fs=require('node:fs'),path=require('node:path');
const project=path.resolve(__dirname,'..');
const root=['dist','docs'].map(d=>path.join(project,d)).find(d=>fs.existsSync(path.join(d,'index.html')));
if(!root)throw Error('Missing game files: expected dist/index.html or docs/index.html.');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const mime={'.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
const uri=name=>'data:'+mime[path.extname(name)]+';base64,'+fs.readFileSync(path.join(root,name)).toString('base64');
const css=read('style.css').replace(/url\((assets\/[^)]+)\)/g,(_,name)=>'url("'+uri(name)+'")');
const tx={};for(const name of ['floor.jpg','wall.jpg'])tx[name]=uri('assets/'+name);
let html=read('index.html')
  .replace(/(href|src)="(assets\/[^"?]+\.svg)(?:\?[^"]*)?"/g,(_,attr,name)=>attr+'="'+uri(name)+'"')
  .replace(/<link rel="stylesheet" href="style\.css(?:\?[^"]*)?">/,()=>'<style>'+css+'</style>');
const inline=[];
html=html.replace(/<script defer src="([^"]+)"><\/script>/g,(_,name)=>{inline.push(read(name.split('?')[0]));return ''});
const legal=['vendor/THREE-LICENSE.txt','vendor/PEERJS-LICENSE.txt','vendor/VDONINJA-LICENSE.txt','assets/OFL.txt'].map(read).join('\n\n');
const run=inline.map(code=>'<script>'+code.replace(/<\/script/gi,'<\\/script')+'</script>').join('\n');
html=html.replace('</body>',()=>'<script type="text/plain" id="licenses">'+legal+'</script>\n<script>window.GARAGE_EMBEDDED_TEXTURES='+JSON.stringify(tx)+'</script>\n'+run+'\n</body>');
const out=path.resolve(process.argv[2]||'Flaghaul RC.html');fs.writeFileSync(out,html);console.log(out+' ('+(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB)');
