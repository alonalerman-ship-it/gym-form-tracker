import type {Exercise,Frame,Point,Rep} from '../analysis/types';
import {angle,distance,median,persistent} from '../analysis/processing';
export const bench:Exercise={id:'bench',name:'Flat Bench Press',joints:[[11,13,15,23,25,27,31,7,0],[12,14,16,24,26,28,32,8,0]],
 rules:[['face',20,'Bar drifting toward your face on {reps}'],['hipsPath',20,'Bar drifting toward your hips on {reps}'],['flare',8,'Elbows may be flaring on {reps}; tuck them a little'],['lockout',8,'Not locking out at the top on {reps}'],['depth',20,'Short reps: bring the bar lower on {reps}'],['tempo',15,'Dropping the bar on {reps}; lower it slower'],['bounce',15,'Bouncing at the bottom on {reps}'],['hips',20,'Hips lifting off the bench on {reps}'],['feet',15,'Feet moving on {reps}'],['head',8,'Keep your head down on the bench on {reps}'],['shaky',8,'Bar looks shaky on {reps}']].map(([id,weight,cue])=>({id:String(id),weight:Number(weight),cue:String(cue)})),
 signal:(p,s)=>p[15+s]&&p[11+s]?p[15+s]!.y-p[11+s]!.y:null,
 evaluate(frames,spans,s,tl){
 const point=(f:Frame,j:number)=>f.landmarks[j===0?0:j+s];
 const baseline=(j:number)=>{const p=frames.slice(0,15).map(f=>point(f,j)).filter((p):p is Point=>!!p);return p.length?{x:median(p.map(p=>p.x)),y:median(p.map(p=>p.y)),visibility:1}:null;};
 const hipBase=baseline(23),footBase=baseline(31),ankleBase=baseline(27),headBase=baseline(7);
 const ranges=spans.map(r=>{const a=frames.slice(r.start,r.end+1).map(f=>this.signal(f.landmarks,s)).filter((x):x is number=>x!==null);return Math.max(...a)-Math.min(...a);});const deepest=Math.max(...ranges);
 return spans.map((r,index):Rep=>{
 const fs=frames.slice(r.start,r.end+1),top=point(frames[r.start],15)!;
 const shoulder=point(frames[r.start],11)!,hip=point(frames[r.start],23)!;
 const faceDirection=Math.sign(shoulder.x-hip.x)||-1;
 const signals=fs.map(f=>this.signal(f.landmarks,s));const peak=Math.max(...signals.filter((v):v is number=>v!==null));
 const faults:string[]=[];const fail=(id:string,values:boolean[])=>{if(persistent(values))faults.push(id);};
 const drift=fs.map(f=>{const w=point(f,15);return w?(w.x-top.x)*faceDirection/tl:0;});
 fail('face',drift.map(x=>x>.35));fail('hipsPath',drift.map(x=>x<-.5));
 fail('flare',fs.map((f,i)=>{const sh=point(f,11),el=point(f,13),h=point(f,23);return signals[i]!==null&&signals[i]!>=peak-.15*ranges[index]&&!!sh&&!!el&&!!h&&angle(el,sh,h)>75;}));
 const topAngles=fs.map((f,i)=>{const sh=point(f,11),el=point(f,13),w=point(f,15);return signals[i]!==null&&signals[i]!<peak-.7*ranges[index]&&sh&&el&&w?angle(sh,el,w):null;}).filter((v):v is number=>v!==null);
 if(topAngles.length>=3&&Math.max(...topAngles)<155)faults.push('lockout');
 if(ranges[index]<.85*deepest)faults.push('depth');
 const lowering=frames[r.bottom].time-frames[r.start].time,pressing=frames[r.end].time-frames[r.bottom].time;
 if(lowering<1)faults.push('tempo');
 const bottomTime=signals.filter(v=>v!==null&&v>=peak-.05*ranges[index]).length/15;
 // Aggregate duration/range rules require a phase with at least three tracked frames.
 if(fs.length>=3&&bottomTime<.1&&ranges[index]/tl/Math.max(.01,Math.min(lowering,pressing))>1)faults.push('bounce');
 const hipRises=fs.map(f=>{const p=point(f,23);return p&&hipBase?(hipBase.y-p.y)/tl:0;});fail('hips',hipRises.map(v=>v>.1));
 fail('feet',fs.map(f=>{const foot=point(f,31),ankle=point(f,27);return !!((foot&&footBase&&distance(foot,footBase)>.15*tl)||(ankle&&ankleBase&&distance(ankle,ankleBase)>.15*tl));}));
 fail('head',fs.map(f=>{const p=point(f,7);return !!(p&&headBase&&(headBase.y-p.y)>.15*tl);}));
 const residual=fs.map((f,i)=>{const prev=point(fs[Math.max(0,i-1)],15),next=point(fs[Math.min(fs.length-1,i+1)],15),p=point(f,15);return prev&&next&&p?distance(p,{x:(prev.x+next.x)/2,y:(prev.y+next.y)/2,visibility:1})/tl:0;});
 fail('shaky',residual.map((_,i)=>Math.sqrt(residual.slice(Math.max(0,i-2),i+3).reduce((a,b)=>a+b*b,0)/residual.slice(Math.max(0,i-2),i+3).length)>.04));
 return {number:index+1,start:frames[r.start].time,bottom:frames[r.bottom].time,end:frames[r.end].time,faults,score:Math.max(0,100-faults.reduce((sum,id)=>sum+this.rules.find(rule=>rule.id===id)!.weight,0)),metrics:{lowering,pressing,range:ranges[index]/tl,hipRise:Math.max(...hipRises),drift:Math.max(...drift.map(Math.abs)),failures:faults.length}};
 });
 }};
