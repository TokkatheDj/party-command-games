const P=require('./puzzles.cjs');
const best1=g=>P.chains(g).reduce((m,c)=>Math.max(m,P.ru2(c.sum)),g.reduce((a,b)=>Math.max(a,b),0));
function kids(st){ return P.chains(st.g).map(ch=>{const [g,s,res]=P.apply(st.g,st.s,ch);return {g,s,moves:st.moves.concat([ch.path])}}); }
function dedupe(a){const m=new Map();for(const x of a){const k=x.g.join()+'|'+x.s;if(!m.has(k))m.set(k,x)}return [...m.values()]}
const out=[]; const plan=(process.argv[2]||'2,2,2,2,3,3,3,3,3,3').split(',').map(Number); let seed=+(process.argv[3]||1); const file=process.argv[4]||'puzzles.json';
for(const N of plan){
  for(;;seed++){
    const g0=P.board(seed*7919), st0={g:g0,s:seed,moves:[]};
    if(!P.chains(g0).length) continue;
    const b1=best1(g0); if(b1>64) continue;                       // keep numbers kid-sized
    const L1=dedupe(kids(st0)); if(L1.length>3000) continue;
    // best after 2 moves, from every first move
    let b2=0,arg2=null; const scored=[];
    for(const a of L1){ const b=best1(a.g); scored.push([b,a]); if(b>b2){b2=b;arg2=a;} }
    let target,sol;
    if(N===2){ target=b2; if(target<=b1) continue;
      const a=arg2; const ch=P.chains(a.g).find(c=>P.ru2(c.sum)>=target); sol=a.moves.concat([ch.path]); }
    else { // N=3: target above the 2-move best, found from the most promising second boards
      scored.sort((x,y)=>y[0]-x[0]); let b3=0,best=null;
      for(const [,a] of scored.slice(0,25)){ for(const b of dedupe(kids(a)).sort((x,y)=>Math.max(...y.g)-Math.max(...x.g)).slice(0,40)){
          const v=best1(b.g); if(v>b3){b3=v;best=b;} } }
      target=b3; if(target<=b2||target>512) continue;
      const ch=P.chains(best.g).find(c=>P.ru2(c.sum)>=target); sol=best.moves.concat([ch.path]); }
    out.push({moves:N,target,grid:g0,seed,sol}); console.log('puzzle',out.length,'make',target,'in',N,'(1-move best',b1+', 2-move best',b2+') seed',seed);
    require('fs').writeFileSync(file,JSON.stringify(out)); seed++; break;
  }
}
