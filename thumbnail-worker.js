'use strict';
self.onmessage=async({data})=>{
 const {id,file}=data;let bitmap,canvas;
 try{
  bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  const width=bitmap.width,height=bitmap.height;if(!width||!height)throw Error('Invalid image');
  const scale=Math.min(1,480/Math.max(width,height));canvas=new OffscreenCanvas(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();bitmap=null;
  const thumb=await canvas.convertToBlob({type:'image/webp',quality:.78});if(!thumb.size)throw Error('Empty thumbnail');
  self.postMessage({id,ratio:width/height,thumb});
 }catch{self.postMessage({id,failed:true});}finally{bitmap?.close();if(canvas){canvas.width=1;canvas.height=1;}}
};
