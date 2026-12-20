'use strict';
// Local, low-resolution visual saliency. No network or original-file changes.
(function(root){
 const center=()=>({x:.5,y:.5});
 function analyzePixels(data,w,h){
  if(w<3||h<3||!data||data.length<w*h*4)return center();
  const n=w*h,l=new Float32Array(n),a=new Float32Array(n),b=new Float32Array(n),scores=new Float32Array(n);
  let ml=0,ma=0,mb=0,count=0;
  for(let i=0;i<n;i++){
   const j=i*4,r=data[j],g=data[j+1],bl=data[j+2];
   l[i]=.2126*r+.7152*g+.0722*bl;a[i]=r-g;b[i]=bl-g;
   if(data[j+3]>127){ml+=l[i];ma+=a[i];mb+=b[i];count++}
  }
  if(!count)return center();ml/=count;ma/=count;mb/=count;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   const i=y*w+x;if(data[i*4+3]<128)continue;
   let edge=0;for(const j of [i-1,i+1,i-w,i+w])edge+=Math.abs(l[i]-l[j])+.35*(Math.abs(a[i]-a[j])+Math.abs(b[i]-b[j]));
   const contrast=Math.abs(l[i]-ml)*.4+(Math.abs(a[i]-ma)+Math.abs(b[i]-mb))*.35;
   const prior=1-.28*Math.hypot((x+.5)/w-.5,(y+.5)/h-.5);
   scores[i]=(edge*.25+contrast)*prior;
  }
  const radius=Math.max(2,Math.round(Math.min(w,h)*.13));let best=0,bx=0,by=0;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
   let total=0,k=0;for(let yy=Math.max(1,y-radius);yy<=Math.min(h-2,y+radius);yy+=2)for(let xx=Math.max(1,x-radius);xx<=Math.min(w-2,x+radius);xx+=2){total+=scores[yy*w+xx];k++}
   const value=total/k;if(value>best){best=value;bx=x;by=y}
  }
  if(best<5)return center();
  let sum=0,sx=0,sy=0;
  for(let y=Math.max(1,by-radius);y<=Math.min(h-2,by+radius);y++)for(let x=Math.max(1,bx-radius);x<=Math.min(w-2,bx+radius);x++){
   const v=scores[y*w+x];sum+=v;sx+=(x+.5)*v;sy+=(y+.5)*v;
  }
  return sum?{x:sx/sum/w,y:sy/sum/h}:center();
 }
 async function suggest(img){
  const iw=img.naturalWidth,ih=img.naturalHeight;if(!iw||!ih)return null;
  try{
   const canvas=document.createElement('canvas'),s=Math.min(1,80/Math.max(iw,ih));
   canvas.width=Math.max(1,Math.round(iw*s));canvas.height=Math.max(1,Math.round(ih*s));
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const p=analyzePixels(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
   if(typeof root.FaceDetector==='function'){
    try{
     const detector=new root.FaceDetector({fastMode:true,maxDetectedFaces:5}),faces=await detector.detect(img);
     let weight=0,x=0,y=0;
     for(const face of faces){const r=face.boundingBox,v=Math.sqrt(r.width*r.height);weight+=v;x+=(r.x+r.width/2)*v;y+=(r.y+r.height/2)*v}
     if(weight)return {x:Math.max(0,Math.min(1,x/weight/iw)),y:Math.max(0,Math.min(1,y/weight/ih))};
    }catch{}
   }
   return p;
  }catch{return null}
 }
 if(typeof module==='object'&&module.exports)module.exports={analyzePixels};
 else root.BildraumFocusSaliency={suggest};
})(typeof window==='undefined'?globalThis:window);
