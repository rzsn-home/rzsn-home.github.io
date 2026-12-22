import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {buildActionCenter,renderActionCenter,memberSignals,renderMemberSignals} from '../assets/officer-action-center.js';

const person=(id,name,points,extra={})=>({id,name,days:points.map((value,weekday)=>({weekday,verified:Number.isSafeInteger(value),points:Number.isSafeInteger(value)?value:null,quality:Number.isSafeInteger(value)?'observed':'inferred'})),...extra});
const week=(label,members)=>({week:label,state:'final',members});
const lowWeek=(label,id='repeat',name='Repeat')=>week(label,[person(id,name,[0,2000000,3000000,8000000,9000000,0])]);
const weeks=[
 lowWeek('2026-W46'),lowWeek('2026-W45'),
 week('2026-W44',[
  person('repeat','Repeat',[4000000,4000000,4000000,4000000,4000000,9000000]),
  person('never','Never',[4000000,4000000,4000000,4000000,0,9000000]),
  person('better','Better',[0,0,4000000,4000000,4000000,9000000]),
  {...person('former','Former',[0,0,0,0,0,0]),former:true}
 ]),
 week('2026-W43',[
  person('never','Never',[4000000,4000000,4000000,4000000,0,9000000]),
  person('better','Better',[0,0,0,4000000,4000000,9000000])
 ]),
 week('2026-W42',[
  person('never','Never',[4000000,4000000,4000000,4000000,0,9000000]),
  person('better','Better',[0,0,0,0,4000000,9000000])
 ]),
 week('2026-W41',[person('better','Better',[0,0,0,0,4000000,9000000])])
];
weeks[0].members.push(person('better','Better',[4000000,4000000,4000000,4000000,4000000,0]));
weeks[0].members.push(person('never','Never',[4000000,4000000,4000000,4000000,0,0]));
weeks[0].members.push({...person('unclear','Unclear',[0,0,4000000,4000000,4000000,0]),unknownDays:2,weekly_points_complete:false});

test('Action center reuses permanent IDs, excludes former and separates coaching, proof gaps and progress',()=>{
 const groups=buildActionCenter(weeks,{absences:[{member_id:'repeat',start_date:'2026-11-20',end_date:'2026-11-21'}]},'8');
 assert.deepEqual(new Set(groups.coaching.map(item=>item.id)),new Set(['repeat','never','better']));
 assert.equal(groups.coaching.find(item=>item.id==='repeat').lowDays,6);
 assert.equal(groups.coaching.find(item=>item.id==='repeat').absences.length,1);
 assert.equal(groups.coaching.find(item=>item.id==='never').bestMet,4);
 assert.deepEqual(groups.clarify.map(item=>item.id),['unclear']);
 assert.equal(groups.improved.find(item=>item.id==='better').metDelta,4);
 assert.ok(!JSON.stringify(groups).includes('Former'));
});

test('Action center renders evidence links and task actions without automatic sanctions',()=>{
 const html=renderActionCenter(weeks,{absences:[]},{range:'8',numberText:String});
 const dom=new JSDOM(html),doc=dom.window.document;
 assert.equal(doc.querySelectorAll('[data-native-action-task]').length>0,true);
 assert.equal(doc.querySelector('[data-native-action-task="repeat"]').textContent,'Aufgabe');
 assert.equal(doc.querySelector('[data-native-member="unclear"]').textContent,'Belege');
 assert.match(doc.body.textContent,/Entscheidungshilfe, keine Sanktion/);
 assert.match(doc.body.textContent,/2 unbestätigte Tage/);
 assert.equal(doc.querySelectorAll('.native-action-person').length>3,true);
 assert.doesNotMatch(html,/Former|undefined/);
 dom.window.close();
});

test('Joint comparison checks six days, member IDs, absences and missing donations',()=>{
 const periods=['2026-W51','2026-W50'].map((key,i)=>({...week(key,[
  person('a',i?'Old name':'Current',[0,0,0,0,0,0]),person('b','B',[0,0,0,0,0,null]),
  person('c','C',[0,0,0,0,0,0]),person('d','D',[0,0,0,0,0,0]),
  person('e','E',Array(6).fill(i?0:4000000)),
  person('f','F',Array(6).fill(4000000)),
  person('g','G',[0,0,0,0,0,0],{former:true})
 ]),threshold:3600000}));
 const gifts={weeks:periods.map(w=>({week:w.week,is_complete:true,members:w.members.filter(m=>m.id!=='d').map(m=>({id:m.id,status:m.id==='f'?'met':'below',points:m.id==='f'?20000:0}))}))};
 const ops={absences:[{member_id:'c',start_date:'2026-12-16',end_date:'2026-12-18'}]};
 const calls=(d,o)=>memberSignals(periods,d,o,'2026-W51').rows;
 const rows=calls(gifts,ops);
 assert.deepEqual(rows.map(x=>x.kind),['support','review','absent','review','up','top']);
 assert.equal(rows[0].name,'Current');assert.equal(rows[0].points,0);
 assert.equal(rows[1].complete,false);assert.equal(rows[3].points,null);
 assert.equal(calls(gifts,null)[0].kind,'review');
 assert.equal(calls({weeks:gifts.weeks.slice(1)},ops)[0].kind,'review');
 const html=renderMemberSignals(periods,gifts,ops,'2026-W51',{language:'de',esc:String});
 const doc=new JSDOM(html).window.document;
 assert.equal(doc.querySelectorAll('[data-cc-message]').length,3);
 assert.match(doc.querySelector('[data-cc-message]').dataset.ccMessage,/Hey Current/);
 assert.equal(memberSignals(periods,gifts,ops,'2026-W49').rows.length,0);
});
test('Eight weeks does not include earlier performance',()=>{
 const data=Array.from({length:10},(_,i)=>week('2026-W'+(50-i),[]));
 assert.equal(memberSignals(data,null,null,'2026-W50',8).count,8);
 assert.equal(memberSignals(data,null,null,'2026-W50',4).count,4);
});
