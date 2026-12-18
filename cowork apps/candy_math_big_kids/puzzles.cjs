// Candy Math puzzle generator + solver. Mirrors the game: 5x6, 8-way chains, pair first then equal/double,
// merge = sum rounded up to a power of 2 at the LAST tile, columns fall, refill from a seeded rng.
const COLS=5,ROWS=6,POOL=[2,4,8,16];
function rngNext(s){ // mulberry32 step: returns [value, newState]
  s=(s+0x6D2B79F5)>>>0; let t=s; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return [((t^(t>>>14))>>>0)/4294967296,s]; }
const ru2=n=>{let r=2;while(r<n)r*=2;return r};
function chains(g){ // all distinct outcomes: {cells, last, sum}
  const out=new Map();
  const dfs=(path,sum)=>{ const L=path[path.length-1], v=g[L];
    if(path.length>=2){ const key=[...path].sort((a,b)=>a-b).join(',')+'>'+L; if(!out.has(key)) out.set(key,{path:path.slice(),sum}); }
    if(path.length>=10) return;
    const r=Math.floor(L/COLS),c=L%COLS;
    for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){ if(!dr&&!dc)continue; const rr=r+dr,cc=c+dc; if(rr<0||cc<0||rr>=ROWS||cc>=COLS)continue;
      const q=rr*COLS+cc; if(path.includes(q))continue; const w=g[q];
      if(w===v||(path.length>=2&&w===v*2)){ path.push(q); dfs(path,sum+w); path.pop(); } } };
  for(let i=0;i<30;i++) dfs([i],g[i]);
  return [...out.values()];
}
function apply(g,s,ch){ // returns [newGrid,newState,res]
  const n=g.slice(),last=ch.path[ch.path.length-1],res=ru2(ch.sum);
  ch.path.forEach(p=>{ if(p!==last) n[p]=null; }); n[last]=res;
  for(let c=0;c<COLS;c++){ const col=[]; for(let r=ROWS-1;r>=0;r--) if(n[r*COLS+c]!=null) col.push(n[r*COLS+c]);
    const miss=ROWS-col.length; for(let i=0;i<miss;i++){ let v; [v,s]=rngNext(s); col.push(POOL[Math.floor(v*POOL.length)]); }
    for(let r=ROWS-1,i=0;r>=0;r--,i++) n[r*COLS+c]=col[i]; }
  return [n,s,res];
}
function solve(g,s,target,maxD){ // BFS: fewest moves to make a candy >= target; returns list of chains
  let front=[{g,s,moves:[]}]; const seen=new Set([g.join()+'|'+s]);
  for(let d=1;d<=maxD;d++){ const next=[];
    for(const st of front){ for(const ch of chains(st.g)){ const [n,s2,res]=apply(st.g,st.s,ch);
        const mv=st.moves.concat([ch.path]);
        if(Math.max(...n)>=target) return {d,moves:mv};
        const k=n.join()+'|'+s2; if(seen.has(k))continue; seen.add(k); next.push({g:n,s:s2,moves:mv}); }
      if(next.length>60000) break; }
    front=next; if(!front.length) return null; }
  return null;
}
function board(seed){ let s=seed>>>0, g=[]; for(let i=0;i<30;i++){ let v; [v,s]=rngNext(s); g.push(POOL[Math.floor(v*POOL.length)]); } return g; }
module.exports={chains,apply,solve,board,rngNext,ru2};
if(require.main===module){
  const want=[[16,2],[16,2],[32,2],[32,3],[32,3],[64,3],[64,3],[64,4],[128,4],[128,4]];
  const res=[]; let seed=1000;
  for(const [target,N] of want){
    for(;;seed++){ const g=board(seed*7919); if(Math.max(...g)>=target/2) continue;   // no head start
      const t0=Date.now(); const sol=solve(g,seed,target,N);
      if(sol&&sol.d===N){ res.push({target,moves:N,grid:g,seed,sol:sol.moves}); console.error('ok',target,N,'seed',seed,Date.now()-t0+'ms'); seed++; break; } }
  }
  require('fs').writeFileSync('puzzles.json',JSON.stringify(res));
}
