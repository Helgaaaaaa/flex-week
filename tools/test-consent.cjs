'use strict';
// Test a temporary PHP site with dummy documents. No external traffic or real IDs.
const {execFileSync,spawn}=require('node:child_process');
const {once}=require('node:events');
const {mkdtempSync,readFileSync}=require('node:fs');
const {resolve,join}=require('node:path');
const {tmpdir}=require('node:os');
const {randomBytes}=require('node:crypto');
const http=require('node:http');
const assert=require('node:assert/strict');
const beget=process.argv.includes('--beget');
const site=beget?'https://plany-app.ru':'https://test.invalid';
const php=process.env.PLANY_PHP||'php';
const args=process.env.PLANY_EXT?['-n','-d','extension_dir='+resolve(process.env.PLANY_EXT),'-d','extension=pdo_sqlite']:[];
const dir=mkdtempSync(join(tmpdir(),'plany-php-'));
const root=join(dir,'public_html');
execFileSync(process.execPath,beget?[join(__dirname,'build-beget.cjs'),dir+'-beget']:[join(__dirname,'build-launch.cjs'),root,'12345678',site]);
if(beget)require('node:fs').renameSync(dir+'-beget/public_html',root);
const revision=readFileSync(join(root,'app.html'),'utf8').match(/name="consent-revision" content="([a-f0-9]{64})"/)[1];
const id=randomBytes(24).toString('hex');
(async()=>{
  const tmp=http.createServer();
  tmp.listen(0,'127.0.0.1');await once(tmp,'listening');
  const port=tmp.address().port;
  await new Promise(resolve=>tmp.close(resolve));
  const server=spawn(php,[...args,'-S','127.0.0.1:'+port,'-t',root],{windowsHide:true});
  try{
    await once(server.stderr,'data');
    const send=action=>new Promise((resolve,reject)=>{
      const req=http.request({hostname:'127.0.0.1',port,path:'/consent.php',method:'POST',
        headers:{Host:new URL(site).host,Origin:site,'Content-Type':'application/json'}},res=>{
        let out='';res.on('data',d=>out+=d);res.on('end',()=>resolve([res.statusCode,out]));
      });
      req.on('error',reject);req.end(JSON.stringify({id,revision,action}));
    });
    for(const action of ['grant','revoke']){
      const [code,body]=await send(action);
      assert.equal(code,200,body);
      const reply=JSON.parse(body);
      assert.equal(reply.ok,true);assert.equal(reply.id,id);assert.equal(reply.revision,revision);
    }
    const {DatabaseSync}=require('node:sqlite');
    const db=new DatabaseSync(join(dir,'.plany-private','consent.sqlite'),{readOnly:true});
    const row=db.prepare('SELECT * FROM receipts JOIN versions USING(version)').get();
    assert.equal(row.id,id);assert(row.revoked>=row.granted);
    for(const name of ['consent','policy'])assert.equal(row[name],readFileSync(join(root,name==='policy'?'privacy.html':'consent.html'),'utf8'));
    db.close();console.log('PASS: PHP grant, revoke, SQLite timestamps, archived documents');
  }finally{server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
