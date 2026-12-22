'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const www=path.join(root,'www');
const target=path.resolve(process.argv[2]||path.join(root,'artifacts','Plany-Launch'));
const code=(process.argv[3]||'').trim();
const site=(process.argv[4]||'').trim();
if(code&&(!/^https:\/\/[a-z0-9.-]+$/.test(site)||new URL(site).origin!==site||site.endsWith('.github.io')))throw Error('Provide the dedicated HTTPS origin of the PHP host without a trailing slash.');
if(code&&!/^[1-9][0-9]{0,11}$/.test(code))throw Error('Use a numeric Yandex Metrica counter ID.');
if(fs.existsSync(target)&&fs.readdirSync(target).length)throw Error('Choose a new or empty output directory.');
const files=fs.readdirSync(www,{withFileTypes:true});
for(const f of files){
  if(!f.isFile()||(!/^[-a-zA-Z0-9]+\.(html|css|js|txt)$/.test(f.name)&&!/^landing-(proposal|calendar|day|tasks|result)\.jpg$/.test(f.name)&&!/^landing-(energy|recommendation)\.png$/.test(f.name)))throw Error('Unexpected public asset: '+f.name);
}
fs.mkdirSync(target,{recursive:true});
for(const f of files)fs.copyFileSync(path.join(www,f.name),path.join(target,f.name));
let app=fs.readFileSync(path.join(target,'index.html'),'utf8');
if(code){
  const documents=['consent.html','privacy.html'].map(name=>{
    const file=path.join(target,name);
    const text=fs.readFileSync(file,'utf8').replace(/<p id="tracking-status">.*?<\/p>|<p><strong id="tracking-status">.*?<\/strong><\/p>/,
      '<p>Статистика доступна только в учебном примере после отдельного согласия. Передача записей согласия — на сервер сайта.</p>').replace(/\r\n/g,'\n');
    fs.writeFileSync(file,text);
    return text;
  });
  const version=require('node:crypto').createHash('sha256').update(documents.join('\n')).digest('hex');
  const php=fs.readFileSync(path.join(__dirname,'consent.php'),'utf8').replace('__SITE__',site).replace('__REVISION__',version).replace('__COUNTER__',code);
  fs.writeFileSync(path.join(target,'consent.php'),php);
  fs.copyFileSync(path.join(__dirname,'metrica-frame.html'),path.join(target,'metrics.html'));
  fs.writeFileSync(path.join(target,'metrics.js'),fs.readFileSync(path.join(__dirname,'metrica-frame.js'),'utf8').replace('__PLANY_COUNTER__',code));
  app=app.replace("connect-src 'none';","connect-src 'self'; frame-src 'self';")
    .replace('<title>','<meta name="plany-metrica" content="'+code+'"><meta name="consent-revision" content="'+version+'"><title>');
}
// The deploy root is the landing; the planner keeps its own direct URL.
const landing=fs.readFileSync(path.join(target,'landing.html'),'utf8').replaceAll('href="index.html','href="app.html');
fs.writeFileSync(path.join(target,'app.html'),app);
fs.writeFileSync(path.join(target,'index.html'),landing);
fs.writeFileSync(path.join(target,'landing.html'),landing);
fs.writeFileSync(path.join(target,'.nojekyll'),'');
console.log(target);
