'use strict';
const fs=require('node:fs');
const path=require('node:path');
const cp=require('node:child_process');
const root=path.resolve(__dirname,'..');
const target=path.resolve(process.argv[2]||path.join(root,'..','ru-release-next'));
if(fs.existsSync(target))throw new Error('Choose a new target directory.');
cp.execFileSync(process.execPath,[path.join(root,'tools/build-launch.cjs'),path.join(target,'public'),...(process.argv.includes('--metrics')?['115252786','https://plany-app.ru']:[])],{stdio:'inherit'});
fs.cpSync(path.join(__dirname,'public'),path.join(target,'public'),{recursive:true});
fs.cpSync(path.join(__dirname,'private'),path.join(target,'plany-private'),{recursive:true});
const old='https://github.com/Helgaaaaaa/flex-week/releases/download/v1.4.6/Plans-Android-1.4.6.apk';
for(const name of ['index.html','landing.html']){
  const file=path.join(target,'public',name);
  let html=fs.readFileSync(file,'utf8');
  if(html.split(old).length!==4)throw new Error('APK link count changed');
  html=html.replaceAll(old,'download.php').replace('</footer>','<a href="privacy.html">Политика обработки данных</a></footer>');
  fs.writeFileSync(file,html);
}
console.log('Candidate prepared. Metrics require private metrics-enabled marker. Verify actual hosting, retention, support and notification before publication. APK is released separately.');
