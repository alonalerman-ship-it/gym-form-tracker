import type {Analysis,Exercise,Frame} from './types';
import {clean,distance,median,repNames,segment} from './processing';
import {segmentShoulder,shoulderNotes} from '../exercises/shoulder';
import {bench} from '../exercises/bench';
export const scoreLabel=(n:number)=>n>=85?'Good':n>=65?'Needs work':'Fix this';
export function analyze(input:Frame[],width:number,height:number,exercise:Exercise=bench):Analysis{
 const frames=clean(input,width,height);
 const visibility=exercise.joints.map(js=>input.reduce((sum,f)=>sum+js.reduce((s,j)=>s+(f.landmarks[j]?.visibility||0),0),0));const side=visibility[1]>visibility[0]?1:0;
 const tl=median(frames.map(f=>{const a=f.landmarks[11+side],b=f.landmarks[23+side];return a&&b?distance(a,b):0;}).filter(v=>v>0));
 const noseOffset=median(frames.flatMap(f=>{const n=f.landmarks[0],e=f.landmarks[7+side];return n&&e?[n.x-e.x]:[];}));
 const signal=frames.map(f=>exercise.signal(f.landmarks,side));
 const base:Analysis={exercise:exercise.id,notes:exercise.id==='shoulder'?shoulderNotes(frames,tl):[],signal:signal.map(v=>v===null?null:v/tl),ok:false,reps:[],score:0,label:'Fix this',cues:[],fatigue:'Not enough reps to compare early and late.',frames,side:side?'right':'left',facing:noseOffset>=0?'right':'left',torsoLength:tl};
 const names=['shoulder','elbow','wrist','hip','knee','ankle','foot','ear','nose'];
 const missing=exercise.joints[side].findIndex(j=>input.filter(f=>!f.landmarks[j]||f.landmarks[j]!.visibility<.5).length>input.length*.3);
 if(!input.length||missing>=0||!tl)return {...base,reason:missing>=0?`Your ${names[missing]} was hidden in more than 30% of frames.`:'No clear body landmarks were found.'};
 const spans=exercise.id==='shoulder'?segmentShoulder(frames,signal,tl):segment(frames,signal,tl);
 if(spans.length<2)return {...base,reason:spans.length?'Only one complete rep was found. Film at least two complete reps.':'No complete reps found. Keep your wrists visible throughout each rep.'};
 if(exercise.id==='shoulder')base.notes=shoulderNotes(frames.slice(spans[0].start,spans[spans.length-1].end+1),tl);
 const reps=exercise.evaluate(frames,spans,side,tl),score=Math.round(reps.reduce((s,r)=>s+r.score,0)/reps.length);
 const cues=exercise.rules.slice().sort((a,b)=>b.weight-a.weight).flatMap(rule=>{const ns=reps.filter(r=>r.faults.includes(rule.id)).map(r=>r.number);return ns.length>=2||(ns.length===1&&rule.weight>=15)?[{rule:rule.id,text:rule.cue.replace('{reps}',repNames(ns)),reps:ns}]:[];});
 let fatigue=base.fatigue;
 if(reps.length>=6){const n=Math.floor(reps.length/3),early=reps.slice(0,n),late=reps.slice(-n);const mean=(rs:typeof reps,key:keyof typeof reps[number]['metrics'])=>rs.reduce((s,r)=>s+r.metrics[key],0)/rs.length;const changes:string[]=[];
 for(const key of ['lowering','pressing'] as const){const a=mean(early,key),b=mean(late,key);if(a>0&&Math.abs(b-a)/a>=.2)changes.push(`${key} was ${b>a?'slower':'faster'}`);}
 if(exercise.id==='shoulder'){if(mean(late,'lockoutHeight')<mean(early,'lockoutHeight')-.12)changes.push('overhead lockout height dropped');if(mean(late,'lean')>mean(early,'lean')+10&&base.notes?.every(n=>!n.startsWith('Leaning')))changes.push('torso lean increased');}
 if(mean(late,'range')<=mean(early,'range')*.9)changes.push('range of motion dropped');
 if(late.reduce((s,r)=>s+r.faults.length,0)-early.reduce((s,r)=>s+r.faults.length,0)>=2)changes.push('more form faults appeared');
 fatigue=changes.length?`Compared with your first ${n} reps, ${changes.join(' and ')} in your last ${n} reps.`:'Your form held up well from first to last rep.';
 }return {...base,ok:true,reps,score,label:scoreLabel(score),cues,fatigue};
}
