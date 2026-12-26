// Usage: see README. Prints levels at a few moments and saves screenshots to build/.
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch({args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-audio-capture='+(process.env.MIC_WAV||'')+'','--autoplay-policy=no-user-gesture-required']});
const c=await b.newContext({viewport:{width:390,height:700},deviceScaleFactor:2,permissions:['microphone']});const p=await c.newPage();
p.on('console',m=>console.log('LOG',m.text()));p.on('pageerror',e=>console.log('ERR',e.message));p.on('requestfailed',r=>console.log('FAIL',r.url()));
await p.goto(''+(process.env.URL||'http://localhost:8123/')+'');await p.waitForTimeout(900);await p.screenshot({path:'build/'+(process.env.TAG||'')+'a.png'});
await p.click('#hp');await p.waitForTimeout(500);
await p.evaluate(()=>{const c=__k.ctx,m=n=>{const a=c.createAnalyser();a.fftSize=8192;n.connect(a);return a};window.M={me:m(__k.bus.me),lead:m(__k.bus.lead),choir:m(__k.bus.choir),band:m(__k.bus.band),master:m(__k.bus.master)};window.rms=()=>Object.fromEntries(Object.entries(M).map(([k,a])=>{const d=new Float32Array(8192);a.getFloatTimeDomainData(d);return[k,+Math.sqrt(d.reduce((x,y)=>x+y*y,0)/8192).toFixed(3)]}))});
const st=async l=>console.log(l,JSON.stringify(await p.evaluate(()=>({...__k.s,...rms()}))));
await p.waitForTimeout(9000);await st('call');await p.waitForTimeout(17500);await st('resp');await p.screenshot({path:'build/'+(process.env.TAG||'')+'b.png'});
await p.evaluate(()=>0);await st('resp2');
await p.click('#rounds button:nth-child(12)');await p.waitForTimeout(6500);await st('peak');await p.screenshot({path:'build/'+(process.env.TAG||'')+'c.png'});
await p.click('#mixb');await p.click('#go');await p.waitForTimeout(400);await st('paused');await p.screenshot({path:'build/'+(process.env.TAG||'')+'d.png'});await p.click('#go');await p.waitForTimeout(1500);await st('resumed');
await b.close()})();
