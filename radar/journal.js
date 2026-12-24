import {eventLongVersion,usesIndependentLong} from './engine.js?v=a94f9e964931';

export const eventDay=e=>e.tradeDate||e.time?.slice(0,10)||'';
// Older records without a strategy tag belong to the original short rules.
export const matchesShortVersion=(event,version='classic')=>event.type!=='short'||(event.shortVersion||'classic')===version;
export function hasLongVersions(event,assetType){
 return event.type==='long'&&usesIndependentLong(event.assetType||event.snapshot?.assetType||event.replay?.assetType||assetType,eventDay(event));
}
export function versionEvents(events,version='classic',holdings=[]){
 const types=new Map(holdings.map(h=>[h.code,h.assetType]));
 return events.filter(event=>matchesShortVersion(event,version)&&(!hasLongVersions(event,types.get(event.code))||eventLongVersion(event)===version));
}
export function versionJournalDetails(journal,version='classic'){
 if(!journal)return null;
 if(version==='classic')return journal;
 return journal.shortVersions?.[version]||null;
}
export function hasVersionedLongDetail(row,assetType,day,version){
 return version!=='no-profit'||!usesIndependentLong(row?.assetType||assetType,day)||row?.longVersion==='no-profit';
}
// Closing verdicts must be explicit; intraday episodes and their last known
// state are not proof that a signal was still satisfied at the close.
export function closingJournalSummary(journal,version,day,holdings=[],code=''){
 const data=versionJournalDetails(journal,version),coverage=data?.coverage||{},closing=data?.closing||{};
 const codes=[...new Set([...Object.keys(coverage),...Object.keys(closing)])];
 const expected=codes.length?codes:holdings.filter(h=>h.monitorMode!=='price-only'&&(!h.monitorStartDate||h.monitorStartDate<=day)).map(h=>h.code);
 const rows=expected.filter(c=>!code||c===code).map(c=>{
  const h=holdings.find(h=>h.code===c),snapshot=closing[c];
  const closeComplete=snapshot?.complete===true&&snapshot.shortVersion===version&&snapshot.time?.slice(0,16)===day+'T15:00';
  const verified=closeComplete&&hasVersionedLongDetail(snapshot,h?.assetType||coverage[c]?.assetType,day,version);
  const shortClose=snapshot?.shortClose,hasShortClose=shortClose?.complete===true&&shortClose.time?.slice(0,16)===day+'T15:00';
  const shortDetail=hasShortClose?shortClose.short:snapshot?.short,shortComplete=closeComplete||hasShortClose;
  const shortApplicable=shortDetail?.applicable??!(h?.poolType==='watch'&&!h.accounts?.length||h?.monitorMode==='price-only');
  return {code:c,name:snapshot?.name||coverage[c]?.name||h?.name||c,price:closeComplete?snapshot.price:hasShortClose?shortClose.price:null,verified,
   long:verified?snapshot.long?.value??null:null,
   short:shortComplete?shortDetail?.value??null:null,
   shortApplicable,shortVerified:shortComplete&&shortApplicable,
   shortBlocked:shortComplete&&shortDetail?.reason==='t-plus-one',
   shortTitles:shortComplete?shortDetail?.titles||[]:[]};
 });
 const group=type=>({matches:rows.filter(r=>r[type]===true),pending:rows.filter(r=>(type!=='short'||r.shortApplicable&&!r.shortBlocked)&&r[type]===null).length,blocked:type==='short'?rows.filter(r=>r.shortBlocked).length:0});
 return {rows,verified:rows.filter(r=>r.verified).length,shortVerified:rows.filter(r=>r.shortVerified).length,long:group('long'),short:group('short')};
}
export function triggeredToday(events,day){
 const result=new Map();for(const e of events){if(!['long','short'].includes(e.type)||e.supersededBy||e.transition==='invalidated'||eventDay(e)!==day)continue;
  const prior=result.get(e.code)||{latest:'',directions:new Set()};prior.latest=prior.latest>e.time?prior.latest:e.time;prior.directions.add(e.type);
  if(e.type==='long'&&e.time>(prior.latestLong||''))prior.latestLong=e.time;
  result.set(e.code,prior);
 }return result;
}
export function sortByTodaySignals(holdings,events,day){
 return sortPoolRows(holdings,triggeredToday(events,day));
}
export function sortPoolRows(holdings,hits,quotes,order='none',statuses){
 const scale=order==='descending'?-1:order==='ascending'?1:0;
 return [...holdings].sort((a,b)=>{
  if(order==='long'){
   const left=statuses.get(a.code),right=statuses.get(b.code);
   const activeA=!!left?.longActive,activeB=!!right?.longActive;
   if(activeA!==activeB)return activeA?-1:1;
   // Active rows use the start of the current episode, never a later short alert.
   const timeA=activeA?left.longSince:hits.get(a.code)?.latestLong;
   const timeB=activeB?right.longSince:hits.get(b.code)?.latestLong;
   if(activeA||timeA||timeB)return (timeB||'').localeCompare(timeA||'');
  }
  if(scale){
   const left=quotes.get(a.code)?.change,right=quotes.get(b.code)?.change;
   const hasLeft=Number.isFinite(left),hasRight=Number.isFinite(right);
   if(hasLeft!==hasRight)return hasLeft?-1:1;
   if(hasLeft&&left!==right)return (left-right)*scale;
  }
  const aHit=hits.get(a.code),bHit=hits.get(b.code);
  if(aHit&&bHit)return String(bHit.latest).localeCompare(String(aHit.latest));
  return Number(!!bHit)-Number(!!aHit);
 });
}
export function journalRecords(events,day,code=''){return events.filter(e=>!e.supersededBy&&eventDay(e)===day&&(!code||e.code===code)).sort((a,b)=>String(b.time||'').localeCompare(String(a.time||''))||a.id.localeCompare(b.id))}
