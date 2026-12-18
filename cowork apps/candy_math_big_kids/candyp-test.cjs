const {chromium}=require('C:/Users/tokka/Claude Local/cowork apps/node_modules/playwright');
const base=process.argv[2]||'file:///C:/Users/tokka/Claude%20Local/cowork%20apps/kids_apps/';
const SOLS=JSON.parse(require('fs').readFileSync(__dirname+'/puz-sols.json'));
let pass=0,fail=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);c?pass++:fail++};
(async()=>{const b=await chromium.launch({args:['--mute-audio']});
for(const [w,h] of [[375,667],[844,390],[320,568]]){
const ctx=await b.newContext({viewport:{width:w,height:h},hasTouch:true});const p=await ctx.newPage();
await p.addInitScript(()=>{try{if(!sessionStorage.getItem('k')){localStorage.clear();sessionStorage.setItem('k',1)}}catch(e){};window.speechSynthesis&&(window.speechSynthesis.speak=()=>{})});
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(base+'2026-10-27-amigos-candy-math.html');await p.waitForTimeout(400);
await p.click('.modes button[data-mode=puzzle]');
const pk=await p.evaluate(()=>{const bs=[...document.querySelectorAll('.puzzles button')];return{n:bs.length,fit:bs.every(x=>{const r=x.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&x.scrollWidth<=x.clientWidth+2&&r.height>=44}),bq:!!document.getElementById('bigQBtn')}});
ok(pk.n===10&&pk.fit,`${w}x${h}: 10 puzzle buttons, all fit and big enough`);ok(!pk.bq,'no Big-kid questions switch in Puzzles');
const play=async(i)=>{await p.evaluate(i=>{document.querySelector('.puzzles button[data-puz="'+i+'"]')?.click();},i);
  await p.evaluate(()=>document.getElementById('ovBtn').click());await p.waitForFunction(()=>state==='play'&&!settling,null,{timeout:8000});await p.waitForTimeout(300)};
const move=async(path)=>{await p.evaluate(path=>{chain=path.map(q=>({r:Math.floor(q/5),c:q%5}));resolveChain()},path);await p.waitForFunction(()=>!settling,null,{timeout:8000});await p.waitForTimeout(150)};
const which=w===375?[0,1,2,3,4,5,6,7,8,9]:[0,9];
for(const i of which){ await p.evaluate(()=>{state='title';showOverlay('title')});await play(i);
  const st=await p.evaluate(()=>({clock:document.getElementById('clock').textContent,undo:document.getElementById('btnShuffle').disabled,lvl:document.getElementById('lvlText').textContent}));
  if(i===which[0])ok(/🧩 Make an? \d+ · \d moves/.test(st.clock)&&st.undo&&/Puzzle \d+ of 10/.test(st.lvl),'puzzle bar: '+st.clock+' / '+st.lvl);
  for(const path of SOLS[i]) await move(path);
  await p.waitForTimeout(1300);
  const end=await p.evaluate(()=>({st:state,won:puzWon,card:document.getElementById('card').innerText.replace(/\s+/g,' '),star:puzSolved.includes(puz)}));
  ok(end.st==='over'&&end.won&&/Solved/i.test(end.card)&&end.star,'puzzle '+(i+1)+' solved by the computer\'s moves: '+(end.card.match(/You made[^!]*!/)||[''])[0]);
}
// Next puzzle button advances
await p.evaluate(()=>{puz=0;state='over';puzWon=true;showOverlay('over')});
ok(/Next puzzle/.test(await p.textContent('#ovBtn')),'"Next puzzle" on the solved card');
await p.evaluate(()=>document.getElementById('ovBtn').click());await p.waitForTimeout(600);
ok(await p.evaluate(()=>puz===1&&state==='play'),'Next puzzle goes to puzzle 2');
// Undo: a move, undo, board and falling candies restored, then the solution still works
await p.waitForFunction(()=>!settling);const before=await p.evaluate(()=>JSON.stringify([grid.map(r=>r.map(t=>t.v)),puzSeed,puzLeft]));
const legal=await p.evaluate(()=>{for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]){const R=r+dr,C=c+dc;if(R<ROWS&&C>=0&&C<COLS&&grid[R][C].v===grid[r][c].v)return [r*5+c,R*5+C]}});
await move(legal);ok(await p.evaluate(()=>!document.getElementById('btnShuffle').disabled&&/Undo/.test(document.getElementById('btnShuffle').textContent)),'Undo button ready after a move');
await p.click('#btnShuffle');await p.waitForTimeout(400);
ok(await p.evaluate(()=>JSON.stringify([grid.map(r=>r.map(t=>t.v)),puzSeed,puzLeft]))===before,'Undo puts the board, moves and falling candies back exactly');
for(const path of SOLS[1]) await move(path);await p.waitForTimeout(1300);
ok(await p.evaluate(()=>state==='over'&&puzWon),'after Undo the puzzle still solves the same way');
// failing: wrong moves until out -> So Close; second fail shows the hint
const failOnce=async(retry)=>{if(retry){await p.evaluate(()=>document.getElementById('ovBtn').click());await p.waitForFunction(()=>state==='play'&&!settling,null,{timeout:8000});await p.waitForTimeout(300)}else{await p.evaluate(()=>{state='title';showOverlay('title')});await play(4);}
  for(let k=0;k<5;k++){const st=await p.evaluate(()=>state);if(st!=='play')break;
    const pth=await p.evaluate(()=>{let best=null;for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]]){const R=r+dr,C=c+dc;if(R<ROWS&&C>=0&&C<COLS&&grid[R][C].v===grid[r][c].v&&(!best||grid[r][c].v<best[2]))best=[r*5+c,R*5+C,grid[r][c].v]}return best&&best.slice(0,2)});
    if(!pth)break;await move(pth);}
  await p.waitForTimeout(1300);return p.evaluate(()=>({st:state,won:puzWon,card:document.getElementById('card').innerText.replace(/\s+/g,' '),btn:document.getElementById('ovBtn').textContent}))};
const f1=await failOnce();ok(f1.st==='over'&&!f1.won&&/So Close/i.test(f1.card)&&/Try again/.test(f1.btn)&&!/Try making/.test(f1.card),'out of moves: "So Close!", Try again, no hint yet');
const f2=await failOnce(true);ok(/💡 Try making an? \d+ first/.test(f2.card),'second try: '+(f2.card.match(/💡[^.]*\./)||[''])[0]);
ok(await p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('candymath-puzSolved'));return Array.isArray(s)&&s.length>=2}),'solved puzzles remembered');
await p.evaluate(()=>{state='title';showOverlay('title')});ok(/⭐/.test(await p.textContent('.puzzles')),'solved puzzles get a ⭐ on the list');
const sw=await p.evaluate(()=>document.documentElement.scrollWidth);ok(sw<=w,'no sideways scroll');
ok(!errs.length,'no page errors '+errs.join('|'));await ctx.close()}
await b.close();console.log(`${pass} passed, ${fail} failed`)})();
