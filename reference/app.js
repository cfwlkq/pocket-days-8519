'use strict';
const $=id=>document.getElementById(id);
const {money,plan,iso,dayIndex,summary,csv}=Pocket;
const fields=['goal','saved','begin','end'];
const demo=fields.map(k=>$(k).defaultValue);
const leap=['100.00','0.00','2028-02-27','2028-02-29'];
const narrow=matchMedia('(max-width:720px)');
let p, done=new Set(),month,dirty=false,asList=narrow.matches,action=null;
const fmt=n=>money(n).replace(/\B(?=(\d{3})+\.)/g,',');
const yen=n=>'¥'+fmt(n);
const monthOf=date=>date.slice(0,7);
const startMonth=()=>monthOf(p.begin),endMonth=()=>monthOf(p.end);
const names='一二三四五六日'.split('');
const dayOfWeek=idx=>(idx+3)%7<0?(idx+3)%7+7:(idx+3)%7;
function el(tag,cls,text){
  const obj=document.createElement(tag);obj.className=cls;obj.textContent=text;return obj;
}
function icon(){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  const use=document.createElementNS(ns,'use');use.setAttribute('href','#ok');
  svg.setAttribute('aria-hidden','true');svg.append(use);return svg;
}
$('week').replaceChildren(...names.map(n=>el('span','','周'+n)));
function updateSummary(){
  const s=summary(p,done);
  const pct=p.target===0||!s.left?100:Math.floor(1000*s.balance/p.target)/10;
  $('period').textContent=p.begin.slice(5).replace('-','.')+' – '+p.end.slice(5).replace('-','.')+'  ·  '+p.items.length+' 天';
  $('caption').textContent=s.left?'还需存入':'目标达成 · 还需存入';
  $('remain').replaceChildren(el('small','','¥'),document.createTextNode(fmt(s.left)));
  $('balance').textContent=yen(s.balance);
  $('target').textContent=yen(p.target);
  $('fill').style.width=pct+'%';$('percent').textContent=pct+'%';
  $('breakdown').textContent='已勾选 '+s.marked+' / '+p.items.length+' 天　·　本期已存 '+yen(s.paid);
  $('clear').disabled=!done.size;
}
function styleDay(btn,item){
  const checked=done.has(item.date);
  btn.classList.toggle('paid',checked);
  btn.setAttribute('aria-pressed',String(checked));
  const status=btn.querySelector('.status');
  status.replaceChildren();
  if(checked)status.append(icon(),'已存');
  else if(asList)status.textContent='待存';
  btn.setAttribute('aria-label',item.date+' 应存 '+money(item.value)+' 元，'+(checked?'已存，按下撤销':'待存，按下标记'));
}
function dayButton(item){
  const {date,value}=item;
  const btn=el('button','day','');
  btn.type='button';btn.dataset.date=date;btn.classList.toggle('wide',value>=1000000);btn.title=date+' · '+yen(value);
  const label=asList?date+'  周'+names[dayOfWeek(dayIndex(date))]:String(+date.slice(-2));
  btn.append(el('span','date',label),el('span','amount',yen(value)),el('span','status',''));
  styleDay(btn,item);
  btn.addEventListener('click',()=>{
    if (dirty) return;
    if (done.has(date)) done.delete(date); else done.add(date);
    styleDay(btn,item);updateSummary();
    $('dayText').textContent=date+'　'+yen(value)+(done.has(date)?' 已存':' 待存');
  });
  btn.addEventListener('focus',()=>{$('dayText').textContent=date+'　应存 '+yen(value)});
  return btn;
}
function showDays(){
  const days=$('days');
  $('gridView').setAttribute('aria-pressed',String(!asList));
  $('listView').setAttribute('aria-pressed',String(asList));
  $('month').textContent=asList?'全部日期':month.slice(0,4)+' 年 '+Number(month.slice(-2))+' 月';
  for(const key of ['prev','next'])$(key).hidden=asList;
  $('prev').disabled=month===startMonth();$('next').disabled=month===endMonth();
  $('week').hidden=asList;
  days.classList.toggle('list',asList);
  days.replaceChildren();days.scrollTop=0;
  const first=p.items.find(item=>asList||monthOf(item.date)===month);
  $('dayText').textContent=first?first.date+'　应存 '+yen(first.value):'';
  if (asList){ days.append(...p.items.map(dayButton));return; }
  const table=new Map(p.items.map(x=>[x.date,x]));
  const from=dayIndex(month+'-01'),offset=dayOfWeek(from);
  for(let i=0;i<42;i++){
    const date=iso(from-offset+i),inMonth=monthOf(date)===month;
    if(i>offset&&!inMonth&&i%7===0)break;
    if(inMonth&&table.has(date))days.append(dayButton(table.get(date)));
    else days.append(el('span','ghost',inMonth?String(+date.slice(-2)):''));
  }
}
function resetErrors(){
  $('error').hidden=true;
  fields.forEach(k=>$(k).removeAttribute('aria-invalid'));
}
function readPlan(){return plan(...fields.map(k=>$(k).value.trim()))}
function preview(){
  dirty=true;resetErrors();
  $('result').hidden=true;$('placeholder').hidden=false;
  $('placeholder').textContent='设置有变动。请生成新计划，或放弃更改返回原计划。';
  $('revert').hidden=false;
  for(const id of ['period','remain','balance','target','percent'])$(id).textContent='—';
  $('caption').textContent='等待生成计划';$('fill').style.width='0';
  for(const id of ['download','gridView','listView'])$(id).disabled=true;
  try{readPlan()}catch(err){$('error').textContent=err.message;$('error').hidden=false;$(err.field).setAttribute('aria-invalid','true')}
}
function restore(){
  dirty=false;resetErrors();
  [money(p.target),money(p.initial),p.begin,p.end].forEach((v,i)=>$(fields[i]).value=v);
  $('result').hidden=false;$('placeholder').hidden=true;$('revert').hidden=true;
  for(const id of ['download','gridView','listView'])$(id).disabled=false;
  updateSummary();showDays();
}
function confirmClear(title,fn){
  if(!done.size){fn();return}
  $('question').textContent=title;
  $('warning').textContent='继续将清除原计划的 '+done.size+' 天勾选。取消可保留原计划和打卡记录。';
  action=fn;$('confirm').showModal();$('cancel').focus();
}
function generate(next){
  confirmClear('重新生成计划？',()=>{
    p=next;month=startMonth();done.clear();restore();
  });
}
function cancelChange(){
  action=null;
  $('confirm').close();
  restore();
}
$('cancel').onclick=cancelChange;
$('confirm').addEventListener('cancel',event=>{event.preventDefault();cancelChange()});
$('accept').onclick=()=>{const fn=action;action=null;$('confirm').close();fn()};
fields.forEach(k=>$(k).addEventListener('input',preview));
$('settings').onsubmit=event=>{
  event.preventDefault();
  try {generate(readPlan())} catch(err){preview();$(err.field).focus()}
};
$('revert').onclick=restore;
$('reset').onclick=()=>generate(plan(...demo));
$('leap').onclick=()=>generate(plan(...leap));
$('clear').onclick=()=>confirmClear('清除所有勾选？',()=>{done.clear();restore()});
function moveMonth(delta){
  const [y,m]=month.split('-').map(Number);
  const idx=y*12+m-1+delta;
  month=String(Math.floor(idx/12)).padStart(4,'0')+'-'+String(idx%12+1).padStart(2,'0');
  showDays();
}
$('prev').onclick=()=>moveMonth(-1);
$('next').onclick=()=>moveMonth(1);
$('gridView').onclick=()=>{asList=false;showDays()};
$('listView').onclick=()=>{asList=true;showDays()};
narrow.addEventListener('change',event=>{asList=event.matches;if(!dirty)showDays()});
$('download').onclick=()=>{
  if(dirty)return;
  const blob=new Blob([csv(p,done)],{type:'text/csv;charset=utf-8'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download='分袋日历_'+p.begin+'_'+p.end+'.csv';
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(link.href),1500);
};
generate(plan(...demo));

