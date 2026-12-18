const {chromium}=require('C:/Users/tokka/Claude Local/cowork apps/node_modules/playwright');
const base=process.argv[2]||'file:///C:/Users/tokka/Claude%20Local/cowork%20apps/kids_apps/';
let pass=0,fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);c?pass++:fail++};
(async()=>{const b=await chromium.launch({args:['--mute-audio']});
for(const [w,h] of [[375,667],[844,390],[320,568]]){
const ctx=await b.newContext({viewport:{width:w,height:h},hasTouch:true});const p=await ctx.newPage();
await p.addInitScript(()=>{try{localStorage.clear()}catch(e){};window.speechSynthesis&&(window.speechSynthesis.speak=()=>{})});
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(base+'2026-10-27-amigos-candy-math.html');await p.waitForTimeout(400);
const bt=p.locator('#bigQBtn');ok(await bt.count()===1&&/off/.test(await bt.textContent()),`${w}x${h}: Big-kid questions switch on the title card, off`);
if(w===375){ // the generator, checked 2000 times
  const r=await p.evaluate(()=>{const bad=[],kinds={};lastVals=[2,2,2,4,4,8];for(let i=0;i<2000;i++){const q=bigQuestion();kinds[q.kind]=(kinds[q.kind]||0)+1;
    const t=q.q.replace(/<br>/g,' ');let m,ans;
    if(m=t.match(/(\d+) \+ \? = (\d+)/))ans=m[2]-m[1];else if(m=t.match(/(\d+) × (\d+) = \?/))ans=m[1]*m[2];else if(m=t.match(/(\d+) \+ (\d+) = \?/))ans=+m[1]+ +m[2];
    if(ans!==q.ans||q.ans<1||q.ans>40)bad.push(t+' ans '+q.ans);
    if(q.kind==='bigAdd'&&(q.ans<11||q.ans>20))bad.push('add range '+t);if(q.kind==='bigMiss'&&(q.ans<2))bad.push('miss '+t);
    if(q.kind==='bigTimes'&&!/You made (3 twos|2 fours)/.test(t))bad.push('times '+t)}return{bad:bad.slice(0,5),kinds}});
  ok(!r.bad.length,'2000 questions all add up: '+JSON.stringify(r.kinds)+' '+r.bad.join('|'));
  ok(Object.keys(r.kinds).length===4,'all four kinds appear');
  const r2=await p.evaluate(()=>{lastVals=[2,4,8];const k=new Set();for(let i=0;i<300;i++)k.add(bigQuestion().kind);return[...k]});
  ok(!r2.includes('bigTimes'),'no times question when the chain had no repeats');
  const r3=await p.evaluate(()=>{lastVals=[16,16,16,16];const k=new Set();for(let i=0;i<300;i++)k.add(bigQuestion().kind);lastVals=[2,2,2,2,2,2,2,2,2];let mx=0;for(let i=0;i<300;i++){const q=bigQuestion();if(q.kind==='bigTimes')mx=Math.max(mx,q.ans)}return{k:[...k],mx}});
  ok(!r3.k.includes('bigTimes')&&r3.mx===0,'no times questions for 16s or runs longer than 6 (kept to 48 at most)');
}
await bt.click();ok(/on/.test(await p.locator('#bigQBtn').textContent()),'switch turns on');
ok(await p.evaluate(()=>localStorage.getItem('candymath-bigq'))==='true','remembered');
await p.evaluate(()=>document.getElementById('ovBtn').click());await p.waitForTimeout(1500);
await p.evaluate(()=>{lastVals=[4,4,4];askCoach()});await p.waitForTimeout(600);
const q=await p.evaluate(()=>{const bb=document.getElementById('bubble');const r=bb.getBoundingClientRect();return{t:bb.querySelector('p').innerText,pics:!!bb.querySelector('.pics'),n:bb.querySelectorAll('.choices button').length,top:r.top,bot:r.bottom,left:r.left,right:r.right}});
ok(/[?]/.test(q.t)&&!q.pics&&q.n>=2,'big question shows, no pictures: '+q.t.replace(/\n/g,' '));
ok(q.top>=0&&q.bot<=h+1&&q.left>=0&&q.right<=w+1,'bubble fits the screen');
const fitAll=await p.evaluate(async()=>{const orig=bigQuestion,bad=[];lastVals=[8,8,8,8,8,8];for(const k of ['bigTimes','bigDouble','bigMiss','bigAdd']){closeCoach();let q;do{q=orig()}while(q.kind!==k);bigQuestion=()=>q;state='play';askCoach();await new Promise(r=>setTimeout(r,500));
  const r=document.getElementById('bubble').getBoundingClientRect();if(r.top<0||r.bottom>innerHeight+1)bad.push(k+' '+Math.round(r.top)+'..'+Math.round(r.bottom))}bigQuestion=orig;closeCoach();return bad});
ok(!fitAll.length,'every kind of question fits: '+fitAll.join(' '));
await p.waitForTimeout(800);await p.evaluate(()=>{lastVals=[4,4,4];askCoach()});await p.waitForTimeout(600);
// a wrong choice greys out, the right one scores
const ans=await p.evaluate(()=>{const t=document.querySelector('#bubble p').innerText.replace(/\n/g,' ');let m;
  if(m=t.match(/(\d+) \+ \? = (\d+)/))return m[2]-m[1];if(m=t.match(/(\d+) × (\d+)/))return m[1]*m[2];m=t.match(/(\d+) \+ (\d+)/);return +m[1]+ +m[2]});
await p.waitForTimeout(500);
const wrong=p.locator('#bubble .choices button:not([data-v="'+ans+'"])').first();await wrong.click();
ok(await wrong.isDisabled(),'a wrong choice greys out');
ok((await p.textContent('#bubble .qhint')).length>0,'gentle try-again line: '+await p.textContent('#bubble .qhint'));
const s0=await p.evaluate(()=>score);await p.click('#bubble .choices button[data-v="'+ans+'"]');await p.waitForTimeout(300);
ok(await p.evaluate(()=>score)>s0,'right answer gives the bonus');
// switch off: the little picture questions come back
await p.evaluate(()=>{bigQ=false;state='play';});await p.waitForTimeout(3000);
await p.evaluate(()=>askCoach());await p.waitForTimeout(400);
ok(await p.evaluate(()=>!!document.querySelector('#bubble .pics')),'switch off: picture questions as before');
ok(!errs.length,'no page errors '+errs.join('|'));await ctx.close()}
await b.close();console.log(`${pass} passed, ${fail} failed`)})();
