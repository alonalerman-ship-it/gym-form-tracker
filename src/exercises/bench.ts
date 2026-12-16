import type {Exercise,Frame,Point,Rep} from '../analysis/types';
import {angle,distance,median,percentile,persistent} from '../analysis/processing';
export const bench:Exercise={id:'bench',name:'Flat Bench Press',joints:[[11,13,15,23,25,27,31,7,0],[12,14,16,24,26,28,32,8,0]],
 rules:[['face',20,'Bar drifting toward your face on {reps}'],['hipsPath',20,'Bar drifting toward your hips on {reps}'],['flare',8,'Elbows may be flaring on {reps}; tuck them a little'],['lockout',8,'Not locking out at the top on {reps}'],['depth',20,'Short reps: bring the bar lower on {reps}'],['tempo',15,'Dropping the bar on {reps}; lower it slower'],['bounce',15,'Bouncing at the bottom on {reps}'],['hips',20,'Hips lifting off the bench on {reps}'],['feet',15,'Feet moving on {reps}'],['head',8,'Keep your head down on the bench on {reps}'],['shaky',8,'Bar looks shaky on {reps}']].map(([id,weight,cue])=>({id:String(id),weight:Number(weight),cue:String(cue)})),
 signal:(p,s)=>p[15+s]&&p[11+s]?p[15+s]!.y-p[11+s]!.y:null,
 evaluate(frames,spans,s,tl){
 const point=(f:Frame,j:number)=>f.landmarks[j===0?0:j+s];
 const baseline=(j:number)=>{const p=frames.slice(0,15).map(f=>point(f,j)).filter((p):p is Point=>!!p);return p.length?{x:median(p.map(p=>p.x)),y:median(p.map(p=>p.y)),visibility:1}:null;};
 const footBase=baseline(31),ankleBase=baseline(27),headBase=baseline(7);
 const ranges=spans.map(r=>{const a=frames.slice(r.start,r.end+1).map(f=>this.signal(f.landmarks,s)).filter((x):x is number=>x!==null);return Math.max(...a)-Math.min(...a);});const deepest=Math.max(...ranges);
 return spans.map((r,index):Rep=>{
 const fs=frames.slice(r.start,r.end+1),top=point(frames[r.start],15)!;
 const shoulder=point(frames[r.start],11)!,hip=point(frames[r.start],23)!;
 const faceDirection=Math.sign(shoulder.x-hip.x)||-1;
 const signals=fs.map(f=>this.signal(f.landmarks,s));const peak=Math.max(...signals.filter((v):v is number=>v!==null));
 const faults:string[]=[];const fail=(id:string,values:boolean[])=>{if(persistent(values))faults.push(id);};
 const drift=fs.map(f=>{const w=point(f,15);return w?(w.x-top.x)*faceDirection/tl:0;});
 fail('face',drift.map(x=>x>.35));fail('hipsPath',drift.map(x=>x<-.5));
 // Side-view flare proxy: median bottom angle plus three-frame persistence.
 // 100 degrees avoids treating a perpendicular upper arm as true lateral flare.
 const flareAngles=fs.map((f,i)=>{const sh=point(f,11),el=point(f,13),h=point(f,23);return signals[i]!==null&&signals[i]!>=peak-.15*ranges[index]&&sh&&el&&h?angle(el,sh,h):null;});
 const flareAngle=median(flareAngles.filter((v):v is number=>v!==null));
 if(flareAngle>100)fail('flare',flareAngles.map(v=>v!==null&&v>100));
 const topAngles=fs.map((f,i)=>{const sh=point(f,11),el=point(f,13),w=point(f,15);return signals[i]!==null&&signals[i]!<peak-.7*ranges[index]&&sh&&el&&w?angle(sh,el,w):null;}).filter((v):v is number=>v!==null);
 if(topAngles.length>=3&&Math.max(...topAngles)<155)faults.push('lockout');
 if(ranges[index]<.85*deepest)faults.push('depth');
 const lowering=frames[r.bottom].time-frames[r.start].time,pressing=frames[r.end].time-frames[r.bottom].time;
 if(lowering<1)faults.push('tempo');
 const bottomTime=signals.filter(v=>v!==null&&v>=peak-.05*ranges[index]).length/15;
 // Aggregate duration/range rules require a phase with at least three tracked frames.
 if(fs.length>=3&&bottomTime<.1&&ranges[index]/tl/Math.max(.01,Math.min(lowering,pressing))>1)faults.push('bounce');
 // Seven-frame medians reject brief pose snaps. Use a set-wide planted
 // baseline (75th y percentile), avoiding a noisy/cropped first second.
 const stable=(f:Frame,j:number)=>{const i=frames.indexOf(f),ps=frames.slice(Math.max(0,i-3),i+4).map(f=>point(f,j)).filter((p):p is Point=>!!p);return ps.length>=4?{x:median(ps.map(p=>p.x)),y:median(ps.map(p=>p.y)),visibility:1}:null;};
 const hipFloor=percentile(frames.flatMap(f=>{const p=point(f,23);return p?[p.y]:[];}),.75);
 const hipRises=fs.map(f=>{const p=stable(f,23);return p?(hipFloor-p.y)/tl:0;});
 // 0.20 TL exceeds observed 0.14–0.15 TL hip localization drift.
 fail('hips',hipRises.map(v=>v>.20));
 const footDisplacements=fs.map(f=>{const foot=stable(f,31),ankle=stable(f,27);return foot&&footBase&&ankle&&ankleBase?Math.min(distance(foot,footBase),distance(ankle,ankleBase))/tl:0;});
 const footMotion=median(footDisplacements);
 // Require corroborated ankle AND foot displacement sustained over most of a rep.
 if(footMotion>.15)fail('feet',footDisplacements.map(v=>v>.15));
 fail('head',fs.map(f=>{const p=point(f,7);return !!(p&&headBase&&(headBase.y-p.y)>.15*tl);}));
 // Residual from a seven-frame median trend removes smooth press motion.
 // Seven-frame median trend; 75th percentile needs sustained lateral wobble.
 const residual=fs.map(f=>{const p=point(f,15),trend=stable(f,15);return p&&trend?distance(p,trend)/tl:0;});
 const rms=residual.map((_,i)=>{const w=residual.slice(Math.max(0,i-2),i+3);return Math.sqrt(w.reduce((sum,v)=>sum+v*v,0)/w.length);});
 const shakyRms=percentile(rms,.75);
 if(shakyRms>.04)fail('shaky',rms.map(v=>v>.04));
 return {number:index+1,endEstimated:r.endEstimated,start:frames[r.start].time,bottom:frames[r.bottom].time,end:frames[r.end].time,faults,score:Math.max(0,100-faults.reduce((sum,id)=>sum+this.rules.find(rule=>rule.id===id)!.weight,0)),metrics:{lowering,pressing,range:ranges[index]/tl,hipRise:Math.max(...hipRises),drift:Math.max(...drift.map(Math.abs)),footMotion,flareAngle,shakyRms,failures:faults.length}};
 });
 }};
