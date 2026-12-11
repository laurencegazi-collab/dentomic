import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createRecordingGateway} from '../operations/working/integrated-staging/recording_gateway.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DENTOMIC_PLAYWRIGHT);
const api='https://abcdefghij.execute-api.eu-west-2.amazonaws.com';
const root=path.resolve(process.argv[2]);
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}
  const type={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)];
  try{const data=await readFile(file);res.writeHead(200,{'content-type':type||'application/octet-stream'}).end(data);}
  catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const site='http://127.0.0.1:'+server.address().port;
const owner='11111111-1111-4111-8111-111111111111';
const jwt='fictional.'+Buffer.from(JSON.stringify({sub:owner,email:'fictional@example.invalid',email_verified:true,exp:2100000000})).toString('base64url')+'.fictional';
const spoken='Fictional examination: the clinician discussed a referral and the patient is undecided.';
const browser=await chromium.launch({executablePath:process.env.DENTOMIC_EDGE,headless:true,chromiumSandbox:true,
  args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try{
  const context=await browser.newContext({serviceWorkers:'block',permissions:['microphone']});
  await context.addInitScript(()=>sessionStorage.setItem('dn_rt','fictional-refresh'));
  let reservation,finished,issued=0,sockets=0,frames=0;
  const checks=[];
  const gateway=createRecordingGateway({
    mode:'fictional-staging',expiry:Date.now()+180_000,authorise:event=>event.owner?{sub:event.owner}:null,
    entitlement:subject=>subject===owner,credential:async()=> 'fictional-server-key',
    transport:async url=>{
      assert.equal(url,'https://api.eu.soniox.com/v1/auth/temporary-api-key');issued++;
      return {ok:true,json:async()=>({api_key:'fictional-client-key',expires_at:new Date(Date.now()+30_000).toISOString()})};
    },
    journal:{
      admit:async input=>{if(reservation)return false;reservation=input;return true;},
      finish:async input=>{assert.equal(input.owner,reservation.owner);assert.equal(input.sessionId,reservation.sessionId);finished=input;return true;},
    },
  });
  await context.routeWebSocket('**/*',socket=>{
    assert.equal(socket.url(),'wss://stt-rt.eu.soniox.com/transcribe-websocket');
    sockets++;
    socket.onMessage(message=>{
      if(typeof message!=='string'){
        frames++;
        if(frames===1)socket.send(JSON.stringify({tokens:[{text:'UR6',is_final:false}]}));
        if(frames===2)socket.send(JSON.stringify({tokens:[{text:'UR7',is_final:false}]}));
        if(frames===3)socket.send(JSON.stringify({tokens:[{text:'UR7',is_final:true,start_ms:0,end_ms:500},
          {text:' referred',is_final:false}]}));
        return;
      }
      if(message===''){
        socket.send(JSON.stringify({finished:true,tokens:[{text:' '+spoken,is_final:true,speaker:'1',start_ms:500,end_ms:1000}]}));
      }else assert.equal(JSON.parse(message).model,'stt-rt-v6');
    });
  });
  await context.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin===api){
      const cors={'access-control-allow-origin':site,'access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
      const match=u.pathname.match(/^\/staging\/recordings\/([^/]+)\/([^/]+)$/);
      if(match){
        const response=await gateway({owner:req.headers().authorization==='Bearer '+jwt?owner:null,
          pathParameters:{sessionId:match[1],operation:match[2]},body:req.postData()});
        checks.push([match[2],response.statusCode]);
        return route.fulfill({status:response.statusCode,headers:{...response.headers,...cors},body:response.body});
      }
      return route.fulfill({json:{docs:[]},headers:cors});
    }
    if(u.origin!==site)return route.abort();
    if(u.pathname==='/js/aws-config.js')return route.fulfill({contentType:'text/javascript',
      body:'window.DENTOMIC_AWS='+JSON.stringify({authDomain:site,apiUrl:api,aiUrl:api+'/ai',clientId:'fictional',fictionalMicrophone:true})});
    if(u.pathname==='/oauth2/token')return route.fulfill({json:{access_token:jwt,id_token:jwt}});
    return route.continue();
  });
  const page=await context.newPage();
  await page.goto(site);
  await page.evaluate(()=>window.dentomicAuth.ready());
  await page.waitForFunction(()=>document.querySelector('#recLabel')?.textContent?.includes('Ready'));
  await page.evaluate(()=>{
    accessBlocked=()=>false;
    const start=dict.start;
    dict.start=()=>start().catch(error=>{window.testRecordingError=error.code||error.name+':'+error.message;throw error;});
    recStartOrResume();
  });
  await page.waitForFunction(()=>rec.state==='recording'||window.testRecordingError,{},{timeout:15000});
  assert.equal(await page.evaluate(()=>window.testRecordingError),undefined,JSON.stringify({checks,issued,sockets,frames}));
  await page.waitForFunction(()=>document.querySelector('#sonioxProvisional')?.textContent===' referred');
  assert.equal(await page.locator('#sonioxConfirmed').textContent(),'UR7');
  assert.equal(await page.locator('#transcript').inputValue(),'');
  // Stop without invoking draft generation, which has a separate rehearsal suite.
  await page.evaluate(()=>recStop(true));
  assert.match(await page.locator('#transcript').inputValue(),/patient is undecided/);
  assert.equal(finished?.text,'UR7 '+spoken);
  assert.equal(await page.locator('#sonioxLiveTranscript').isHidden(),true);
  assert.equal(finished?.complete,true);
  assert.equal(issued,1);assert.equal(sockets,1);assert.ok(frames>0);
  console.log('PASS full clinician controls, browser fake microphone PCM, scoped simulated EU WebSocket, finalised draft source');
}finally{await browser.close();server.close();}
