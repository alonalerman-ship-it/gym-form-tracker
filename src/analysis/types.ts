export type Point = { x:number; y:number; z?:number; visibility:number };
export type Frame = { time:number; landmarks:(Point|null)[] };
export type Rule = { id:string; weight:number; cue:string };
export type Metrics = { lowering:number; pressing:number; range:number; hipRise:number; drift:number; failures:number; footMotion:number; flareAngle:number; shakyRms:number; [key:string]:number };
export type Rep = { number:number; top?:number; start:number; bottom:number; end:number; score:number; faults:string[]; pressingFirst?:boolean;endEstimated?:boolean; metrics:Metrics };
export type Analysis = { ok:boolean; exercise?:string; notes?:string[]; signal?:(number|null)[]; reason?:string; reps:Rep[]; score:number; label:string; cues:{text:string; reps:number[]; rule:string}[]; fatigue:string; frames:Frame[]; side:string; facing:string; torsoLength:number };
export type Exercise = { id:string; name:string; joints:number[][]; rules:Rule[]; signal:(p:(Point|null)[],side:number)=>number|null; evaluate:(frames:Frame[], spans:{start:number;bottom:number;end:number;pressingFirst?:boolean;endEstimated?:boolean}[],side:number,tl:number)=>Rep[] };
