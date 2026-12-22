import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {memberCohortStats,summarizeCohort,renderCohortCompare} from '../assets/officer-cohort-compare.js';

const data={
 members:[{id:'a',name:'Alpha',rank:'R3',status:'active',power:100,kills:0},{id:'b',name:'Bravo',rank:'R2',status:'active',power:300,kills:null},{id:'f',name:'Former',status:'former',power:999,kills:999}],
 vs:{weeks:[{week:'W1',state:'final',threshold:100,members:[
  {id:'a',days:[{verified:true,points:100},{verified:true,points:0}]},
  {id:'b',days:[{verified:true,points:100},{verified:false,points:0}]},
  {id:'f',former:true,days:[{verified:true,points:100}]}
 ]}]},
 donations:{weeks:[{week:'W1',members:[{id:'a',points:0,status:'below'},{id:'b',points:20000,status:'met'},{id:'f',points:20000,status:'met'}]}]}
};

test('Cohort metrics preserve zeroes, exclude former and keep unknown denominators out',()=>{
 assert.equal(memberCohortStats('a',data).vsKnown,2);assert.equal(memberCohortStats('a',data).vsMet,1);
 const group=summarizeCohort(['a','b','f'],data);
 assert.equal(group.size,2);assert.equal(group.vs.known,3);assert.equal(group.vs.met,2);assert.equal(group.vs.percent,67);
 assert.equal(group.donations.known,2);assert.equal(group.donations.met,1);assert.equal(group.power.total,400);assert.equal(group.kills.known,1);assert.equal(group.kills.total,0);
});

test('Cohort view renders accessible A/B choices, member evidence and small-group warning',()=>{
 const html=renderCohortCompare(data,{A:['a'],B:['b'],sort:'problem'},{numberText:String}),dom=new JSDOM(html),doc=dom.window.document;
 assert.equal(doc.querySelectorAll('[data-cohort-pick]').length,4);assert.equal(doc.querySelector('[data-cohort-pick="A:a"]').getAttribute('aria-pressed'),'true');
 assert.equal(doc.querySelectorAll('.native-cohort-summary [data-native-member]').length,2);assert.match(doc.body.textContent,/Kleine Gruppe/);
 assert.doesNotMatch(html,/Former|undefined|NaN/);dom.window.close();
});

test('Player comparison keeps blank ISO weeks, confirmed zeroes and independent sample sizes',async()=>{
 const {playerSeries}=await import('../assets/officer-cohort-compare.js');
 const week='2027-W01',profile={stats:[{week,captured_at:'d',metric:'power',quality:'observed',value:0}]};
 const trends={weeks:[{week,captured_at:'d',metrics:{power:{total:150,verified:2}}}]};
 const days=Array.from({length:6},(_,weekday)=>({weekday,verified:true,points:0}));
 const vs={weeks:[{state:'final',week,members:[{id:'p',days},{id:'q',days:days.slice(1)}]}]};
 const rows=playerSeries('p',profile,trends,vs,8);
 assert.equal(rows.length,8);assert.equal(rows.at(-2).week,'2026-W53');
 assert.equal(rows.at(-2).power.value,null);
 assert.deepEqual(rows.at(-1).power,{value:0,mean:75,n:2});
 assert.deepEqual(rows.at(-1).vs,{value:0,mean:0,n:1});
 vs.weeks[0].members.push({id:'p',days});
 assert.equal(playerSeries('p',profile,trends,vs).at(-1).vs.value,null);
});
