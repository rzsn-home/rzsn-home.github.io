import {buildVsLongTermReport,vsDayState} from './native-vs-overview.js';

const activeWeek=weeks=>weeks.find(week=>week.state==='final'&&Array.isArray(week.members))||weeks[0]||null;
const activeAbsences=(operations,id)=>((operations?.absences||[]).filter(item=>item.member_id===id&&item.start_date&&item.end_date));

export function buildActionCenter(weeks,operations={},range='4'){
 weeks=[...weeks].sort((a,b)=>b.week.localeCompare(a.week)).slice(0,range==='8'?8:Number(range)||4);
 const analysisRange=range==='8'?'all':range;
 const report=buildVsLongTermReport(weeks,{range:analysisRange});
 const never=new Map(report.neverPerfect.map(item=>[item.id,item]));
 const coaching=report.repeated.map(item=>({id:item.id,name:item.name,lowWeeks:item.lowWeeks,lowDays:item.lowDays,bestMet:never.get(item.id)?.bestMet??null,absences:activeAbsences(operations,item.id)}));
 for(const item of report.neverPerfect)if(!coaching.some(entry=>entry.id===item.id))coaching.push({id:item.id,name:item.name,lowWeeks:0,lowDays:0,bestMet:item.bestMet,absences:activeAbsences(operations,item.id)});
 coaching.sort((a,b)=>b.lowDays-a.lowDays||b.lowWeeks-a.lowWeeks||a.name.localeCompare(b.name));
 const latest=activeWeek(weeks);
 const clarify=(latest?.members||[]).filter(person=>person?.former!==true&&
  (Number(person.unknownDays)>0||person.weekly_points_complete===false)).map(person=>({id:person.id,name:person.name,unknownDays:Number(person.unknownDays)||0,absences:activeAbsences(operations,person.id)}));
 return {coaching,clarify,improved:report.improved.map(item=>({...item,absences:activeAbsences(operations,item.id)}))};
}

export function renderActionCenter(weeks,operations,{range='4',language='de',esc=String,numberText=String}={}){
 const en=language==='en',text=(de,english)=>en?english:de,e=esc,n=numberText;
 const groups=buildActionCenter(weeks,operations,range);
 const reason=item=>{
  const parts=[];
  if(item.lowWeeks)parts.push(n(item.lowWeeks)+text(' Problemwochen',' problem weeks'));
  if(item.lowDays)parts.push(n(item.lowDays)+text(' Tage unter Ziel',' days below goal'));
  if(item.bestMet!==null&&item.bestMet!==undefined)parts.push(text('bester Wert ','best result ')+n(item.bestMet)+'/5');
  if(item.absences.length)parts.push(n(item.absences.length)+text(' Abwesenheit(en)',' absence(s)'));
  return parts.join(text(' · ',' · '));
 };
 const person=item=>'<article class="native-action-person"><div><strong>'+e(item.name)+'</strong><small>'+e(reason(item))+'</small></div><div class="native-action-person-links"><button type="button" data-native-member="'+e(item.id)+'">'+text('Belege','Evidence')+'</button><button type="button" data-native-action-task="'+e(item.id)+'">'+text('Aufgabe','Create task')+'</button></div></article>';
 const section=(key,title,items,empty)=>items.length?'<section class="native-action-group"><h4>'+e(title)+'</h4>'+items.slice(0,12).map(person).join('')+(items.length>12?'<p class="native-muted">'+n(items.length-12)+text(' weitere über Filter/Spielerliste',' more via filters/player list')+'</p>':'')+'</section>':'<section class="native-action-group"><h4>'+e(title)+'</h4><p class="native-muted">'+e(empty)+'</p></section>';
 const uncertainty=item=>({id:item.id,name:item.name,lowWeeks:0,lowDays:0,bestMet:null,unknownDays:item.unknownDays,absences:item.absences});
 const clarifyPerson=item=>'<article class="native-action-person"><div><strong>'+e(item.name)+'</strong><small>'+n(item.unknownDays)+text(' unbestätigte Tage',' unconfirmed days')+(item.absences.length?text(' · ',' · ')+n(item.absences.length)+text(' Abwesenheit(en)',' absence(s)'):'')+'</small></div><div class="native-action-person-links"><button type="button" data-native-member="'+e(item.id)+'">'+text('Belege','Evidence')+'</button><button type="button" data-native-action-task="'+e(item.id)+'">'+text('Aufgabe','Create task')+'</button></div></article>';
 return '<details class="native-fold native-action-center"><summary><span>'+text('Handlungsbedarf','Action required')+'</span><small>'+n(groups.coaching.length+groups.clarify.length)+text(' zu prüfen · Entscheidungshilfe, keine Sanktion',' to review · decision support, no sanction')+'</small></summary><div class="native-fold-body">'+
  section('coaching',text('Mo–Fr · Nachbesprechung','Mon–Fri · Follow-up'),groups.coaching,text('Keine akuten Coaching-Gründe im gewählten Zeitraum.','No acute coaching reasons in the selected period.'))+
  '<section class="native-action-group"><h4>'+text('Daten klären','Clarify data')+'</h4>'+(groups.clarify.length?groups.clarify.slice(0,12).map(clarifyPerson).join(''):'<p class="native-muted">'+text('Keine unbestätigten Tageswerte in der neuesten finalen Woche.','No unconfirmed daily values in the latest final week.')+'</p>')+'</section>'+
  section('improved',text('Positive Entwicklung','Positive progress'),groups.improved,text('Noch keine positive Entwicklung belegt.','No positive progress evidenced yet.'))+
  '<p class="native-muted">'+text('Zeitraum: '+(range==='8'?'8 Wochen bzw. alle verfügbaren Aufnahmen':range+' Wochen')+'. Unbekannte Werte sind weder 0 noch Zielverfehlungen.','Period: '+(range==='8'?'8 weeks or all available recordings':range+' weeks')+'. Unknown values are neither zero nor goal failures.')+'</p></div></details>';
}

// Compare the selected completed week with earlier completed weeks by persistent ID.
function weekSpan(key){
 const match=/^(\d{4})-W(\d{2})$/.exec(key);
 if(!match)return null;
 const jan4=new Date(Date.UTC(+match[1],0,4));
 const start=+jan4+((+match[2]-1)*7-(jan4.getUTCDay()+6)%7)*86400000;
 return [start,start+6*86400000].map(ms=>new Date(ms).toISOString().slice(0,10));
}
function uniqueRows(list=[]){
 const byId=new Map();
 for(const row of list){
  if(!row?.id||row.former||['archived','former'].includes(row.lifecycle))continue;
  byId.set(row.id,byId.has(row.id)?null:row);
 }
 return byId;
}
export function memberSignals(weeks,donations,ops,through,windowSize=4){
 const final=[...new Map((weeks||[]).filter(w=>w.week<=through&&w.state==='final'&&!w.weeklyFallback)
  .map(w=>[w.week,w])).values()].sort((a,b)=>b.week.localeCompare(a.week)).slice(0,windowSize===8?8:4);
 const periods=final.map(w=>{
  const d=donations?.weeks?.find(x=>x.week===w.week&&[true,1].includes(x.is_complete));
  return {week:w.week,threshold:w.threshold,span:weekSpan(w.week),people:uniqueRows([...(w.members||[]),...(w.missingMembers||[])]),gifts:uniqueRows(d?.members)};
 });
 const rows=[];
 for(const [id,player] of periods[0]?.people||[]){
  if(!player)continue;
  const samples=periods.map(({people,span,threshold,gifts})=>{
   const person=people.get(id),gift=gifts.get(id);
   if(!person)return null;
   const days=Array.from({length:6},(_,day)=>vsDayState(person,day,threshold));
   const absent=span&&ops?.absences?.some(a=>a.member_id===id&&a.start_date<=span[1]&&a.end_date>=span[0]);
   const met=days.filter(d=>d.kind==='met').length;
   const complete=days.every(d=>['met','low'].includes(d.kind));
   const points=Number.isSafeInteger(gift?.points)&&gift.points>=0&&['met','below'].includes(gift.status)?gift.points:null;
   return {met,complete,points,gift:points===null?null:gift.status,absent,joined:days.some(d=>d.kind==='joined')};
  });
  const now=samples[0],previous=samples[1];
  const evidence=samples.filter(x=>x?.complete&&!x.absent&&x.gift);
  const repeated=evidence.filter(x=>x.met<=3&&x.gift==='below').length;
  const delta=previous?.complete&&!previous.absent&&now.complete&&!now.absent?now.met-previous.met:null;
  let kind='steady';
  if(now.absent)kind='absent';
  else if(now.joined)kind='new';
  else if(!now.complete||!now.gift||!Array.isArray(ops?.absences))kind='review';
  else if(now.met<=3&&now.gift==='below'&&repeated>=2)kind='support';
  else if(delta>=2)kind='up';
  else if(delta<=-2)kind='down';
  else if(now.met===6&&now.gift==='met')kind='top';
  rows.push({id,name:player.name,kind,delta,repeated,...now});
 }
 return {rows,week:periods[0]?.week,count:periods.length};
}

export function renderMemberSignals(weeks,donations,ops,through,{language,esc,windowSize=4}){
 const {rows,week,count}=memberSignals(weeks,donations,ops,through,windowSize);
 if(!week||!rows.length)return '';
 const de=language==='de',t=(a,b)=>de?a:b,e=esc;
 const groups=[
  ['support',t('Unterstützung anbieten','Offer support')],['down',t('Rückgang prüfen','Check decline')],
  ['up',t('Fortschritt loben','Recognise progress')],['top',t('Beide Ziele erreicht','Both targets met')],
  ['review',t('Daten prüfen','Check data')],['new',t('Neu dabei','New members')],['absent',t('Abwesend','Absent')],['steady',t('Weitere Spieler','Other members')]
 ];
 const draft=x=>{
  const greeting='Hey '+x.name+'! ';
  if(x.kind==='support')return greeting+'Would you like a hand with VS or weekly donations? We can go through it together 💛';
  if(x.kind==='up')return greeting+'You reached the VS goal on '+x.delta+' more days in '+week+' than in the previous recorded week. Love the progress 💛';
  if(x.kind==='top')return greeting+'All six VS targets and the weekly donation goal in '+week+'! Thank you for showing up for the team 💛';
  if(x.kind==='down')return greeting+'How did VS feel this week? Let me know if you want to plan the next one together 💛';
  return '';
 };
 const names=groups.map(([key,title])=>{
  const people=rows.filter(x=>x.kind===key).sort((a,b)=>b.repeated-a.repeated||String(a.name).localeCompare(String(b.name)));
  if(!people.length)return '';
  return '<details><summary>'+title+' · '+people.length+'</summary>'+people.map(x=>{
   const detail=['VS '+(x.complete?x.met+'/6':'—'),t('Spenden ','Donations ')+(x.points===null?'—':x.points.toLocaleString(de?'de-DE':'en-US'))];
   if(x.kind==='support')detail.push(x.repeated+t(' Wochen unter beiden Zielen',' weeks below both targets'));
   if(['up','down'].includes(x.kind))detail.push((x.delta>0?'+':'')+x.delta+t(' Zieltage',' goal days'));
   const message=draft(x);
   return '<div class="cc-person"><button type="button" data-native-member="'+e(x.id)+'"><strong data-native-no-translate>'+e(x.name)+'</strong><small>'+e(detail.join(' · '))+'</small></button>'+
    (message?'<button type="button" class="cc-copy" data-cc-message="'+e(message)+'" aria-label="'+e(t('Englischen Text kopieren für ','Copy English text for ')+x.name)+'">'+t('Kopieren','Copy')+'</button>':'')+'</div>';
  }).join('')+'</details>';
 }).join('');
 return '<section class="cc-signals"><h3>'+t('VS & Spenden','VS & donations')+' · '+e(week)+'</h3><div class="cc-period">'+[4,8].map(n=>'<button type="button" data-cc-window="'+n+'" aria-pressed="'+(windowSize===n)+'">'+n+t(' Wochen',' weeks')+'</button>').join('')+'</div><p>'+
  t('Vergleich über ','Comparing ')+count+t(' abgeschlossene Wochen. Hilfe bei mindestens zwei Wochen mit je drei oder mehr verfehlten Tagen und zu wenig Spenden. Trend ab zwei Zieltagen Unterschied.',' completed weeks. Offer help after two weeks with at least three missed days and low donations each. Trends require a change of two goal days.')+
  '</p>'+names+'</section>';
}
