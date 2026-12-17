import {FilesetResolver,PoseLandmarker} from '@mediapipe/tasks-vision';
import {bench} from './exercises/bench';
import type {Exercise} from './analysis/types';
import {analyze} from './analysis';
import {selectPerson} from './analysis/processing';
import type {Frame,Point} from './analysis/types';
const local=(path:string)=>new URL(import.meta.env.BASE_URL+path,document.baseURI).href;
function event(target:HTMLVideoElement,name:string,signal:AbortSignal){return new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>done(new Error('Video decoding timed out. Try a shorter Safari-compatible clip.')),20000);const done=(error?:unknown)=>{clearTimeout(timer);target.removeEventListener(name,success);target.removeEventListener('error',failure);signal.removeEventListener('abort',abort);error?reject(error):resolve();};const success=()=>done(),failure=()=>done(new Error('This video could not be decoded. Try H.264 MP4 or open on Safari for iPhone MOV.')),abort=()=>done(new DOMException('Cancelled','AbortError'));target.addEventListener(name,success,{once:true});target.addEventListener('error',failure,{once:true});signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();});}
export async function analyzeFile(file:File,signal:AbortSignal,onProgress:(current:number,total:number)=>void=()=>{},exercise:Exercise=bench){
 const url=URL.createObjectURL(file),video=document.createElement('video');video.playsInline=true;video.muted=true;video.preload='auto';video.style.cssText='position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';document.body.append(video);
 let pose:PoseLandmarker|undefined;
 try{
 const ready=event(video,'loadeddata',signal);video.src=url;video.load();await ready;
 if(!Number.isFinite(video.duration)||video.duration<=0)throw new Error('Cannot read video duration. Try exporting the clip as MP4.');
 const scale=640/Math.max(video.videoWidth,video.videoHeight),canvas=document.createElement('canvas');canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);const ctx=canvas.getContext('2d')!;
 onProgress(0,Math.ceil(video.duration*15));
 const wasm=await FilesetResolver.forVisionTasks(local('mediapipe/wasm'));
 const create=(delegate:'GPU'|'CPU')=>PoseLandmarker.createFromOptions(wasm,{baseOptions:{modelAssetPath:local('models/pose_landmarker_lite.task'),delegate},runningMode:'VIDEO',numPoses:3,minPoseDetectionConfidence:.5,minTrackingConfidence:.5,minPosePresenceConfidence:.5});
 try{pose=await create('GPU');}catch{pose=await create('CPU');}
 const frames:Frame[]=[],total=Math.ceil(video.duration*15);let previous:Point|null=null;
 for(let i=0;i<total;i++){
 signal.throwIfAborted();const time=Math.min(i/15,video.duration-.001);
 if(Math.abs(video.currentTime-time)>.0001){const sought=event(video,'seeked',signal);video.currentTime=time;await sought;}
 ctx.drawImage(video,0,0,canvas.width,canvas.height);
 const result=pose.detectForVideo(canvas,i*1000/15),landmarks=selectPerson(result.landmarks,previous);
 if(landmarks[23]&&landmarks[24])previous={x:(landmarks[23].x+landmarks[24].x)/2,y:(landmarks[23].y+landmarks[24].y)/2,visibility:1};
 frames.push({time,landmarks:Array.from({length:33},(_,j)=>landmarks[j]||null)});onProgress(i+1,total);await new Promise(r=>setTimeout(r,0));
 }
 const analysis=analyze(frames,canvas.width,canvas.height,exercise);return {analysis,rawFrames:frames,width:canvas.width,height:canvas.height};
 }finally{pose?.close();video.removeAttribute('src');video.load();video.remove();URL.revokeObjectURL(url);}
}
