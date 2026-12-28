/* Pure integer/date model shared by browser and Node. */
(function (root) {
  'use strict';
  function error(field, message) {
    throw Object.assign(new Error(message), { field });
  }
  function cents(text, field='goal') {
    const match = /^(0|[1-9]\d{0,5})(?:\.(\d{1,2}))?$/.exec(String(text).trim());
    if (!match) error(field, '请输入 0 至 999999.99 的金额，最多两位小数，不加千分位或前导零。');
    return Number(match[1])*100 + Number((match[2]||'').padEnd(2,'0'));
  }
  function dayIndex(text,field='begin') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text.startsWith('0000')) error(field,'请填写完整的公历日期。');
    const ms=Date.parse(text+'T00:00:00Z');
    if (!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==text) error(field,'日期不存在，请检查月份和闰年。');
    return ms / 86400000;
  }
  function iso(index){return new Date(index * 86400000).toISOString().slice(0,10)}
  function money(x){return Math.floor(x/100)+'.'+String(x%100).padStart(2,'0')}
  function plan(goal,saved,begin,end) {
    const target=cents(goal),initial=cents(saved,'saved');
    const start=dayIndex(begin),n=dayIndex(end,'end')-start+1;
    if (n<1) error('end','结束日期不能早于开始日期。');
    if (n>31) error('end','含首尾最多 31 天，请缩短日期范围。');
    const total=Math.max(0,target-initial), q=Math.floor(total/n), r=total%n;
    const items=Array.from({length:n},(_,i)=>({date:iso(start+i),value:q+Number(i<r)}));
    return {target,initial,begin,end,total,items};
  }
  function summary(p,done){
    let marked=0,paid=0;
    for(const item of p.items) if(done.has(item.date)){marked++;paid+=item.value}
    return {marked,paid,balance:p.initial+paid,left:p.total-paid};
  }
  function csv(p,done){
    const s=summary(p,done);
    const lines=[['日期','计划金额(元)','本期已存(元)','本期待存(元)','状态']];
    for(const {date,value} of p.items){
      const yes=done.has(date);
      lines.push([date,money(value),money(yes?value:0),money(yes?0:value),yes?'已存':'待存']);
    }
    lines.push(['合计',money(p.total),money(s.paid),money(s.left),s.marked+'/'+p.items.length+' 天']);
    return '\ufeff'+lines.map(line=>line.join(',')).join('\r\n')+'\r\n';
  }
  const api={cents,dayIndex,iso,money,plan,summary,csv};
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  else root.Pocket=api;
})(this);

