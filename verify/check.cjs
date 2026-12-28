'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const P=require('../reference/core.js');
const cases=require('../inputs/cases.json');
function make(o){return P.plan(o.goal,o.saved,o.begin,o.end)}
for(const x of cases){
  const p=make(x),rows=p.items;
  assert.deepEqual(rows.map(d=>d.value),x.expectedCents,x.case);
  assert.equal(rows[0].date,x.begin);
  assert.equal(rows.at(-1).date,x.end);
  assert.equal(new Set(rows.map(d=>d.date)).size,rows.length);
  for(let i=1;i<rows.length;i++)assert.equal(Date.parse(rows[i].date)-Date.parse(rows[i-1].date),86400000);
  console.log(x.case,rows.length,'days, cents:',p.total);
}
const ex=make(cases[1]), done=new Set([ex.begin]);
assert.deepEqual(P.summary(ex,done),{marked:1,paid:3334,balance:3334,left:6666});
done.add(ex.begin);assert.equal(P.summary(ex,done).left,6666);
const file=fs.readFileSync(path.join(__dirname,'../inputs/leap-first.csv'),'utf8').trim();
const csv=P.csv(ex,done);
assert.ok(csv.startsWith('\ufeff')&&csv.endsWith('\r\n'));
assert.equal(csv.trim().replaceAll('\r\n','\n'),file.replaceAll('\r\n','\n'));
done.delete(ex.begin);assert.equal(P.summary(ex,done).left,10000);
const invalid=[
  ...['',' ','-1','+1','1e3','3.142','1000000.00','02','.5','8.','1,000','NaN'].map(goal=>({goal})),
  {saved:'-1'},{saved:''},{begin:'2027-02-29'},{begin:'1900-02-29'},
  {begin:'2028-02-30'},{begin:'2028-02-00'},{end:'2028-02-26'},
  {end:'2028-03-29'},{begin:''},{begin:'0000-01-01'},{end:'2028-04-31'}
];
for(const delta of invalid)assert.throws(()=>make({...cases[1],...delta}),Error,JSON.stringify(delta));
assert.equal(P.dayIndex('2000-02-29')+1,P.dayIndex('2000-03-01'));
let checks=0;
for(let n=1;n<=31;n++){
  const end='2028-01-'+String(n).padStart(2,'0');
  for(let total=0;total<=1000;total++){
    const p=P.plan((total/100).toFixed(2),'0','2028-01-01',end);
    const a=p.items.map(x=>x.value);
    assert.equal(a.length,n);assert.equal(a.reduce((a,b)=>a+b,0),total);
    assert.ok(a.every((x,i)=>Number.isInteger(x)&&x>=0&&(!i||x<=a[i-1])));
    assert.ok(Math.max(...a)-Math.min(...a)<=1);
    const selected=new Set(p.items.filter((_,i)=>i%2===0).map(x=>x.date));
    const s=P.summary(p,selected);
    assert.equal(s.left+s.paid,total);
    assert.equal(s.paid,a.reduce((sum,x,i)=>sum+(i%2===0?x:0),0));
    selected.clear();assert.equal(P.summary(p,selected).left,total);
    checks++;
  }
}
assert.equal(checks,31031);
console.log('PASS:',cases.length,'fixtures;',invalid.length,'invalid inputs;',checks,'combinations; CSV and toggle invariants');

