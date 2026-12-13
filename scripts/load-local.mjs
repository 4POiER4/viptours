import assert from "node:assert/strict";
const url=new URL(process.argv[2]??"http://127.0.0.1:5188");
assert(url.protocol==="http:"&&["127.0.0.1","localhost"].includes(url.hostname));
const pages=["/","/tours","/hotels","/agents","/bus-tours","/excursions","/contacts","/visas"];
const samples=[];
let errors=0;
const start=performance.now();
await Promise.all(Array.from({length:4},async (_,i)=>{
  for(let n=0;n<20;n++){
    const t=performance.now();
    try{
      const res=await fetch(new URL(pages[(n+i)%pages.length],url),{redirect:"manual",signal:AbortSignal.timeout(10000)});
      if(!res.ok||!(await res.text()).includes("<h1"))errors++;
    }catch{errors++;}
    samples.push(Math.round(performance.now()-t));
  }
}));
samples.sort((a,b)=>a-b);
console.log(JSON.stringify({requests:samples.length,concurrency:4,errors,medianMs:samples[39],p95Ms:samples[75],maxMs:samples.at(-1),elapsedMs:Math.round(performance.now()-start)}));
assert.equal(errors,0);
