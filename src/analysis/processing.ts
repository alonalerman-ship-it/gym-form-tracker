import type {Frame,Point} from './types';
export const median=(a:number[])=>percentile(a,.5);
export function percentile(a:number[],q:number){const s=[...a].sort((a,b)=>a-b);return s.length?s[Math.min(s.length-1,Math.floor(q*(s.length-1)))]:0;}
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
export function angle(a:Point,b:Point,c:Point){const u={x:a.x-b.x,y:a.y-b.y},v={x:c.x-b.x,y:c.y-b.y};return Math.acos(Math.max(-1,Math.min(1,(u.x*v.x+u.y*v.y)/(Math.hypot(u.x,u.y)*Math.hypot(v.x,v.y)||1))))*180/Math.PI;}
export function clean(input:Frame[],width:number,height:number):Frame[]{
 const frames=input.map(f=>({time:f.time,landmarks:f.landmarks.map(p=>p&&p.visibility>=.5?{...p,x:p.x*width,y:p.y*height}:null)}));
 for(let j=0;j<33;j++){let last=-1;for(let i=0;i<frames.length;i++){if(frames[i].landmarks[j]){if(last>=0&&i-last<=4)for(let k=last+1;k<i;k++){const a=frames[last].landmarks[j]!,b=frames[i].landmarks[j]!,t=(k-last)/(i-last);frames[k].landmarks[j]={...a,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};}last=i;}}}
 return frames.map((f,i)=>({...f,landmarks:f.landmarks.map((p,j)=>{if(!p)return null;const window=frames.slice(Math.max(0,i-2),i+3).map(f=>f.landmarks[j]).filter((p):p is Point=>!!p);return {...p,x:median(window.map(p=>p.x)),y:median(window.map(p=>p.y))};})}));
}
export function selectPerson(poses:Point[][],previous:Point|null):Point[]{
 const hip=(p:Point[])=>({x:(p[23].x+p[24].x)/2,y:(p[23].y+p[24].y)/2,visibility:1});
 return [...poses].sort((a,b)=>{const rank=(p:Point[])=>{const visible=p.filter(p=>p.visibility>=.5);if(!visible.length)return 0;const area=(Math.max(...visible.map(p=>p.x))-Math.min(...visible.map(p=>p.x)))*(Math.max(...visible.map(p=>p.y))-Math.min(...visible.map(p=>p.y)));return area*visible.reduce((s,p)=>s+p.visibility,0)/33/(previous?1+10*distance(hip(p),previous):1);};return rank(b)-rank(a);})[0]||[];
}
export function persistent(values:boolean[],n=3){let run=0;return values.some(v=>{run=v?run+1:0;return run>=n;});}
export function segment(frames:Frame[],signal:(number|null)[],tl:number){
 const valid=signal.filter((v):v is number=>v!==null),lo=percentile(valid,.05),hi=percentile(valid,.95);if(hi-lo<.15*tl)return [];
 const spans:{start:number;bottom:number;end:number;endEstimated?:boolean}[]=[];let state='waiting',start=0,bottom=0,lastValid=-1;
 for(let i=0;i<signal.length;i++){const v=signal[i];if(v===null)continue;if(lastValid>=0&&frames[i].time-frames[lastValid].time> .3)state='waiting';lastValid=i;const n=(v-lo)/(hi-lo);
 if(state==='waiting'&&n<.3){start=i;bottom=i;state='near';}
 else if(state==='near'){if(n<.3&&v<=signal[start]!)start=i;if(n>.7){bottom=i;state='far';}}
 else if(state==='far'){if(v>signal[bottom]!)bottom=i;if(frames[i].time-frames[start].time>8){state='waiting';continue;}if(n<.3){const duration=frames[i].time-frames[start].time;if(duration>=.8&&duration<=8)spans.push({start,bottom,end:i});start=i;state='near';}}
 }
 // A cropped final press may not reach the global top band. Preserve it only
 // after a full bottom visit and a >=45% return, with normal duration/range.
 if(state==='far'&&lastValid>bottom&&frames[frames.length-1].time-frames[lastValid].time<=.2){const end=lastValid,duration=frames[end].time-frames[start].time;
 if(duration>=.8&&duration<=8&&signal[bottom]!-signal[end]!>=.45*(hi-lo)&&signal[bottom]!-signal[end]!>=.15*tl)spans.push({start,bottom,end,endEstimated:true});}
 return spans;
}
export function repNames(ns:number[]){const chunks:string[]=[];for(let i=0;i<ns.length;i++){let end=i;while(ns[end+1]===ns[end]+1)end++;chunks.push(end>i?`${ns[i]}–${ns[end]}`:`${ns[i]}`);i=end;}return `rep${ns.length>1?'s':''} ${chunks.join(' and ')}`;}
