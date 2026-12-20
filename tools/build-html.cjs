'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const www=path.resolve(__dirname,'../www');
const read=name=>'\n'+fs.readFileSync(path.join(www,name),'utf8').replace(/\r\n?/g,'\n')+'\n';
const csp=source=>"'sha256-"+crypto.createHash('sha256').update(source).digest('base64')+"'";
const css=[],js=[];
const showcase=process.argv.includes('--showcase');
let page=fs.readFileSync(path.join(www,'index.html'),'utf8');
if(showcase){
  page=page.replace('<title>Гибкая неделя</title>','<title>Гибкая неделя · Заполненный пример</title><link rel="stylesheet" href="showcase.css"><script defer src="showcase.js"></script>');
}else page=page.replace('<div id="analytics-content">','<p><a href="example-week.html" target="_blank" rel="noopener">Открыть заполненную неделю в отдельном окне</a></p><div id="analytics-content">');
page=page.replace(/<link rel="stylesheet" href="([\w.-]+\.css)">/g,(_match,name)=>{
  const text=read(name);if(/<\/style/i.test(text))throw Error(name);
  css.push(csp(text));return '<style>'+text+'</style>';
}).replace(/<script defer src="([\w.-]+\.js)"><\/script>/g,(_match,name)=>{
  const text=read(name);if(/<\/script/i.test(text))throw Error(name);
  // Appearance is a browser preference, not part of the isolated demo plan.
  js.push(showcase && name!=='appearance.js'?text.replace(/\blocalStorage\b/g,'exampleStorage'):text);return '';
});
if(!css.length||!js.length||!page.includes("script-src 'self'; style-src 'self';"))throw Error('Missing local assets or CSP');
page=page.replace("script-src 'self'; style-src 'self';","script-src "+js.map(csp).join(' ')+"; style-src "+css.join(' ')+";")
  .replace('</body>',()=>js.map(text=>'<script>'+text+'</script>').join('')+'</body>');
if(/<script\b[^>]+\bsrc=|<link\b[^>]+\brel="stylesheet"/i.test(page))throw Error('Unbundled style or script');
const target=path.resolve(process.argv[2]||path.resolve(__dirname,'../build/flex-week.html'));
fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,page);
const landing=fs.readFileSync(path.join(www,'landing.html'),'utf8');
if(!showcase&&path.basename(target)!=='landing.html'){
  require('node:child_process').execFileSync(process.execPath,[__filename,path.join(path.dirname(target),'example-week.html'),'--showcase']);
  fs.writeFileSync(path.join(path.dirname(target),'landing.html'),
    landing.replace('href="index.html"','href="'+encodeURIComponent(path.basename(target))+'"'));
}
console.log(target);
