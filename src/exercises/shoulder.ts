import type {Exercise,Frame,Point,Rep} from '../analysis/types';
import {angle,distance,median,percentile,persistent,segment} from '../analysis/processing';
// 2D starting thresholds, not clinical measurements. All distances use torso length.
// Front component: shoulder width/TL >= .32; side component <= .60.
// Lockout: top wrist < .65 TL above shoulder AND elbow <150°; depth:
// bottom wrist >.40 TL above shoulder AND elbow >.15 TL above shoulder.
// Symmetry .30 TL; flare elbow beyond shoulder .70 TL; fore/aft .60 TL;
// dynamic lean +12° and absolute >20°; lowering <.65s; wrist path .45 TL.
// Every geometric fault needs >=3 consecutive frames AND a robust percentile.
const view=(fs:Frame[],tl:number)=>{const ratio=median(fs.flatMap(f=>{const a=f.landmarks[11],b=f.landmarks[12];return a&&b?[distance(a,b)/tl]:[];}));const paired=fs.filter(f=>[11,12,13,14,15,16].every(j=>f.landmarks[j])).length>=fs.length*.7;return {front:ratio>=.32&&paired,side:ratio<=.60,ratio};};
// Reuse bench hysteresis/gap/terminal handling. Begin at bottom when the
// clip starts there; top-start clips retain their first lowering/pressing cycle.
export function segmentShoulder(frames:Frame[],signal:(number|null)[],tl:number){
 // Resting hands in the lap are setup, not a pressing bottom. Acquire a
 // sustained overhead visit and keep a two-second lead-in for the first press.
 let overhead=-1;for(let i=2;i<signal.length;i++)if(signal.slice(i-2,i+1).every(x=>x!==null&&x<-.5*tl)){overhead=i-2;break;}
 signal=signal.map((x,i)=>x!==null&&(x>.35*tl||(overhead>=0&&frames[i].time<frames[overhead].time-2))?null:x);
 const valid=signal.filter((x):x is number=>x!==null),lo=percentile(valid,.05),hi=percentile(valid,.95);
 const pressingFirst=median(valid.slice(0,8))>(lo+hi)/2;
 return segment(frames,pressingFirst?signal.map(x=>x===null?null:-x):signal,tl).map(r=>({...r,pressingFirst}));
}
export function shoulderNotes(fs:Frame[],tl:number){tl=tl||1;const v=view(fs,tl),notes:string[]=['This mode assumes simultaneous two-arm pressing; single-arm and alternating clips are not supported.'];if([13,14,15,16].some(j=>fs.filter(f=>!f.landmarks[j]).length>fs.length*.3))notes.push('One arm is frequently hidden; symmetry is not measurable and visible-arm measurements are used.');if(!v.front)notes.push('Wrist symmetry and sideways elbow flare are not measurable from this angle.');if(!v.side)notes.push('Leaning back and forward/back elbow drift are not measurable from this angle.');
 const paired=fs.flatMap(f=>{const a=f.landmarks[15],b=f.landmarks[16];return a&&b?[(a.y-b.y)/tl]:[];});if(paired.filter(x=>x>.45).length>paired.length*.12&&paired.filter(x=>x<-.45).length>paired.length*.12)notes.push('Possible alternating or single-arm press: this mode supports simultaneous two-arm pressing only; counts and scores may be unreliable.');return notes;}
export const shoulder:Exercise={id:'shoulder',name:'Shoulder Press',joints:[[11,13,15,23],[12,14,16,24]],rules:[
 ['lockout',15,'Finish extending your arms overhead on {reps}'],['depth',20,'Short range at the bottom on {reps}; lower your hands toward shoulder level'],['symmetry',15,'Keep both wrists at a similar height on {reps}'],['flare',10,'Elbows drift far sideways on {reps}; keep them under your wrists'],['elbowPath',10,'Elbows drift forward or back on {reps}; keep them under the load'],['lean',20,'Leaning back during {reps}; keep your ribs stacked over your hips'],['tempo',15,'Lower more slowly and under control on {reps}'],['path',10,'Keep your wrists travelling more directly up and down on {reps}']
 ].map(([id,weight,cue])=>({id:String(id),weight:Number(weight),cue:String(cue)})),
 signal(p){const values=[0,1].flatMap(s=>{const w=p[15+s],sh=p[11+s];return w&&sh?[w.y-sh.y]:[];});return values.length?values.reduce((a,b)=>a+b,0)/values.length:null;},
 evaluate(frames,spans,s,tl){const v=view(frames.slice(spans[0].start,spans[spans.length-1].end+1),tl);return spans.map((r,index):Rep=>{
 const fs=frames.slice(r.start,r.end+1),signals=fs.map(f=>this.signal(f.landmarks,s)),valid=signals.filter((x):x is number=>x!==null),lo=percentile(valid,.1),hi=percentile(valid,.9),range=hi-lo;
 const faults:string[]=[];const check=(id:string,values:(number|null)[],threshold:number)=>{const xs=values.filter((x):x is number=>x!==null);if(xs.length>=3&&percentile(xs,.75)>threshold&&persistent(values.map(x=>x!==null&&x>threshold)))faults.push(id);};
 const top=fs.map((_,i)=>signals[i]!==null&&signals[i]!<=lo+.25*range),bottom=fs.map((_,i)=>signals[i]!==null&&signals[i]!>=hi-.25*range);
 const each=(f:Frame,fn:(sh:Point,el:Point,w:Point,h:Point)=>number)=>{const vals=[0,1].flatMap(side=>{const [sh,el,w,h]=[11,13,15,23].map(j=>f.landmarks[j+side]);return sh&&el&&w&&h?[fn(sh,el,w,h)]:[];});return vals.length?median(vals):null;};
 check('lockout',fs.map((f,i)=>top[i]?each(f,(sh,e,w)=>w.y-sh.y>-.65*tl&&angle(sh,e,w)<150?1:0):null),.5);
 check('depth',fs.map((f,i)=>bottom[i]?each(f,(sh,e,w)=>w.y-sh.y<-.40*tl&&e.y-sh.y<-.15*tl?1:0):null),.5);
 if(v.front){check('symmetry',fs.map(f=>{const a=f.landmarks[15],b=f.landmarks[16];return a&&b?Math.abs(a.y-b.y)/tl:null;}),.30);check('flare',fs.map((f,i)=>bottom[i]?each(f,(sh,e)=>Math.abs(e.x-sh.x)/tl):null),.70);}
 const leans=fs.map(f=>each(f,(sh,_e,_w,h)=>Math.atan2(Math.abs(sh.x-h.x),Math.abs(sh.y-h.y))*180/Math.PI)),baseline=percentile(leans.filter((x):x is number=>x!==null),.15);
 if(v.side){check('elbowPath',fs.map((f,i)=>bottom[i]?each(f,(sh,e)=>Math.abs(e.x-sh.x)/tl):null),.60);check('lean',leans.map(x=>x!==null&&x>20?x-baseline:0),12);}
 const drift=fs.map(f=>each(f,(sh,_e,w)=>Math.abs((w.x-sh.x)-median(fs.flatMap(g=>{const a=g.landmarks[11+s],b=g.landmarks[15+s];return a&&b?[b.x-a.x]:[];})))/tl));check('path',drift,.45);
 const first=frames[r.bottom].time-frames[r.start].time,last=frames[r.end].time-frames[r.bottom].time,lowering=r.pressingFirst?last:first,pressing=r.pressingFirst?first:last;if(lowering<.65&&r.bottom-r.start>=3)faults.push('tempo');
 return {number:index+1,pressingFirst:r.pressingFirst,top:frames[r.pressingFirst?r.bottom:r.start].time,start:frames[r.start].time,bottom:frames[r.pressingFirst?r.start:r.bottom].time,end:frames[r.end].time,endEstimated:r.endEstimated,faults,score:Math.max(0,100-faults.reduce((n,id)=>n+this.rules.find(x=>x.id===id)!.weight,0)),metrics:{lowering,pressing,range:range/tl,hipRise:0,drift:percentile(drift.filter((x):x is number=>x!==null),.75),failures:faults.length,footMotion:0,flareAngle:0,shakyRms:0,lockoutHeight:-lo/tl,lean:percentile(leans.filter((x):x is number=>x!==null),.9)}};
 });}
};
