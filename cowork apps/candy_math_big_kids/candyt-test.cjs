const {chromium}=require('C:/Users/tokka/Claude Local/cowork apps/node_modules/playwright');
const base=process.argv[2]||'file:///C:/Users/tokka/Claude%20Local/cowork%20apps/kids_apps/';
let pass=0,fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);c?pass++:fail++};
const FIND=`(want,maxLen)=>{let found=null;const go=(path,sum)=>{if(found)return;const L=path[path.length-1],v=grid[L.r][L.c].v;
  if(path.length>=2&&want(sum,path))return found=path.slice();if(path.length>=maxLen)return;
  for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){const r=L.r+dr,c=L.c+dc;if((!dr&&!dc)||r<0||c<0||r>=ROWS||c>=COLS||path.some(q=>q.r===r&&q.c===c))continue;
  const w=grid[r][c].v;if(canStep(v,w,path.length)){path.push({r,c});go(path,sum+w);path.pop()}}};
  for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)go([{r,c}],grid[r][c].v);return found}`;
(async()=>{const b=await chromium.launch({args:['--mute-audio']});
for(const [w,h] of [[375,667],[844,390],[320,568]]){
const ctx=await b.newContext({viewport:{width:w,height:h},hasTouch:true});const p=await ctx.newPage();
await p.addInitScript(()=>{try{localStorage.clear()}catch(e){};window.speechSynthesis&&(window.speechSynthesis.speak=()=>{})});
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(base+'2026-10-27-amigos-candy-math.html');await p.waitForTimeout(400);
const tb=p.locator('.modes button[data-mode=target]');ok(await tb.count()===1,`${w}x${h}: 🎯 Target mode button`);
const fitT=await p.evaluate(()=>[...document.querySelectorAll('.modes button')].every(x=>{const r=x.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&x.scrollWidth<=x.clientWidth+2}));
ok(fitT,'all mode buttons fit, no clipped labels');
await tb.click();ok(/exactly the 🎯 number/.test(await p.textContent('#card')),'Target explained on the title card');
await p.evaluate(()=>document.getElementById('ovBtn').click());await p.waitForTimeout(1800);
const g=await p.evaluate(()=>({goal,clock:document.getElementById('clock').textContent,reach:chainSums().has(goal)}));
ok(g.goal>=6&&g.clock==='🎯 Make '+g.goal&&g.reach,'target shown and makeable on this board: '+g.clock);
// preview while building: "N more" then exactly
const pv=await p.evaluate(`(()=>{const F=${FIND};const path=F((s)=>s===goal,6);if(!path)return null;chain=path.slice(0,2);updatePreview();const a=document.getElementById('preview').textContent;
  chain=path;updatePreview();const b2=document.getElementById('preview').textContent;chain=[];return{a,b:b2,path}})()`);
ok(pv&&/🎯 \d+ more/.test(pv.a)&&new RegExp('🎯 '+g.goal+'!').test(pv.b),'sum line: "'+(pv&&pv.a.split('·')[1])+'" then "'+(pv&&pv.b.split('·')[1])+'"');
// play the exact chain: bonus + new target
const hit=await p.evaluate(`(()=>{const F=${FIND};const path=F((s)=>s===goal,6);const g0=goal,s0=score,b0=bulls;chain=path;const sum=chainSum();resolveChain();
  return{g0,sum,gain:score-s0,bulls:bulls-b0,newGoal:goal,reach:chainSums().has(goal),toast:document.getElementById('toast').textContent}})()`);
ok(hit.bulls===1&&hit.gain>=hit.sum+2*hit.g0-1,'exact chain: bullseye, bonus '+(hit.gain)+' for target '+hit.g0);
ok(hit.newGoal!==hit.g0&&hit.reach,'new target '+hit.newGoal+', makeable');
await p.waitForTimeout(1500);
// overshoot: no bonus, preview says too much
const ov=await p.evaluate(`(()=>{const F=${FIND};const path=F((s)=>s>goal,8);if(!path)return null;chain=path;updatePreview();const t=document.getElementById('preview').textContent;
  const b0=bulls;resolveChain();return{t,b:bulls-b0}})()`);
ok(ov===null||(/too much/.test(ov.t)&&ov.b===0),'over the target: "too much", no bullseye'+(ov===null?' (no overshoot chain on this board)':''));
await p.waitForTimeout(1500);
// a target that can't be made gets swapped
const sw=await p.evaluate(`(()=>{goal=99999;const F=${FIND};const path=F(()=>true,2);chain=path;resolveChain();return{goal,reach:chainSums().has(goal),toast:document.getElementById('toast').textContent}})()`);
ok(sw.goal!==99999&&sw.reach&&/New target/.test(sw.toast),'impossible target replaced: '+sw.goal);
// end card counts bullseyes
await p.waitForTimeout(1200);await p.evaluate(()=>{state='over';showOverlay('over')});
ok(/Bullseyes: 1/.test(await p.textContent('#card')),'end card: 🎯 Bullseyes: 1');
// Classic has no target
await p.evaluate(()=>{setMode('classic');showOverlay('title');document.getElementById('ovBtn').click()});await p.waitForTimeout(1500);
ok(await p.evaluate(()=>document.getElementById('clock').textContent==='' && !/🎯/.test(document.getElementById('preview').textContent)),'Classic: no target anywhere');
const sw2=await p.evaluate(()=>document.documentElement.scrollWidth);ok(sw2<=w,'no sideways scroll');
ok(!errs.length,'no page errors '+errs.join('|'));await ctx.close()}
await b.close();console.log(`${pass} passed, ${fail} failed`)})();
