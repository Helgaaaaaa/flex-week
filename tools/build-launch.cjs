'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const www=path.join(root,'www');
const target=path.resolve(process.argv[2]||path.join(root,'artifacts','Plany-Launch'));
const code=(process.argv[3]||'').trim();
if(code&&!/^[a-z0-9][a-z0-9-]{0,62}$/.test(code))throw Error('Use only the public GoatCounter site code.');
if(fs.existsSync(target)&&fs.readdirSync(target).length)throw Error('Choose a new or empty output directory.');
const files=fs.readdirSync(www,{withFileTypes:true});
for(const f of files){
  if(!f.isFile()||(!/^[-a-zA-Z0-9]+\.(html|css|js|txt)$/.test(f.name)&&!/^landing-(proposal|calendar)\.jpg$/.test(f.name)&&!/^landing-(energy|recommendation)\.png$/.test(f.name)))throw Error('Unexpected public asset: '+f.name);
}
fs.mkdirSync(target,{recursive:true});
for(const f of files)fs.copyFileSync(path.join(www,f.name),path.join(target,f.name));
let app=fs.readFileSync(path.join(target,'index.html'),'utf8');
if(code){
  const host=code+'.goatcounter.com';
  if(!app.includes("connect-src 'none';"))throw Error('Expected offline CSP');
  app=app.replace("connect-src 'none';","connect-src https://"+host+"/count;")
    .replace('<title>','<meta name="plany-counter" content="'+host+'"><title>');
}
// The deploy root is the landing; the planner keeps its own direct URL.
const landing=fs.readFileSync(path.join(target,'landing.html'),'utf8').replaceAll('href="index.html','href="app.html');
fs.writeFileSync(path.join(target,'app.html'),app);
fs.writeFileSync(path.join(target,'index.html'),landing);
fs.writeFileSync(path.join(target,'landing.html'),landing);
fs.writeFileSync(path.join(target,'.nojekyll'),'');
console.log(target);
