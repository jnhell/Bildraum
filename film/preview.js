'use strict';
function startFilm(film,photos81,delivery=null,filmId=null){
 if(!film||!Array.isArray(photos81)||!photos81.length||photos81.length>36)return;
 const count81=photos81.length,last81=count81-1;
 let holo=null,lastHoloPhoto=null,lastHoloRating=-1,negativeMode=false,negativeTaps=0,negativeTimer=0;
 const holoCore=window.BildraumHoloCore;
 document.querySelector('header span').textContent='FILM-LABOR　/　'+count81;
 document.querySelector('#print').setAttribute('aria-label','Kontaktbogen mit '+count81+(count81===1?' Foto':' Fotos'));
 const store81=new Map(),session81={
  getItem(k){try{if(filmId)return sessionStorage.getItem('bildraum-film:'+filmId+':'+k)??store81.get(k)??null}catch{}return store81.get(k)??null},
  setItem(k,v){store81.set(k,v);try{if(filmId)sessionStorage.setItem('bildraum-film:'+filmId+':'+k,v)}catch{}}
 };

const $=s=>document.querySelector(s), stage=$('main');
const names=['Schmidt','Fischer','Weber','Sommer','Hoffmann','Klein'], target=3;
const numbers=['5870 33','6341 77','6129 04','6086 66','5963 29','6140 12'];
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const page=document.createElement('canvas');
stage.append(page);
function image(url){
 return new Promise((resolve,reject)=>{
  const img=new Image();
  let done=false;const finish=(error)=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;if(error)reject(error);else resolve(img)};
  const timer=setTimeout(()=>finish(Error('Bild konnte nicht geladen werden.')),20000);
  img.onload=()=>finish();img.onerror=()=>finish(Error('Bild konnte nicht geladen werden.'));
  img.src=url;
  if(img.complete&&img.naturalWidth)finish()
 })
}
function paint(h,draw){
 const c=document.createElement('canvas'),scale=/iPhone|iPod/.test(navigator.userAgent)?.625:.85;c.width=Math.round(1024*scale);c.height=Math.round(h*scale);
 const ctx=c.getContext('2d');ctx.scale(c.width/1024,c.height/h);draw(ctx);return c
}
let closedBack;
function receipt(img){
 const ticket=paint(186,c=>{
  c.drawImage(img,0,0,1024,180,0,0,1024,180);
  c.fillStyle='#24201e';c.font='72px monospace';c.fillText(numbers[target],640,136);
  for(let x=0;x<1024;x+=34)c.clearRect(x,175,18,8)
 });
 $('#receipt').append(ticket)
}
function front(img,i){
 return paint(1536,c=>{
  c.drawImage(img,0,0,1024,1536);
  c.drawImage(img,605,66,368,89,0,0,1024,180);
  c.fillStyle='#af2923';c.fillRect(0,0,1024,10);
  c.font='bold 44px sans-serif';c.fillText('Auftrags-Nr.',50,106);
  c.fillStyle='#24201e';c.font='84px monospace';c.fillText(numbers[i],602,119);
  for(let x=0;x<1024;x+=34)c.clearRect(x,0,18,6);
  if(i!==target){c.drawImage(img,660,82,290,64,726,1452,194,44);c.font='40px monospace';c.fillText(numbers[i],746,1484)}
  c.fillStyle=['#202451','#2e437a','#26376b'][i%3];
  c.font='65px Hand,cursive';c.fillText(new Date().toLocaleDateString('de-DE'),706,598,240);
  c.translate(160,460);c.rotate([-.028,.013,-.012,-.018,.017,-.02][i]);
  c.transform(1,0,(i%3-1)*.15,1,0,0);c.font='102px Hand,cursive';c.fillText(names[i],0,0,792);
 })
}
function paper(c,h){
 c.fillStyle='#ecd8ba';c.fillRect(0,0,1024,h);
 let pix=c.getImageData(0,0,c.canvas.width,c.canvas.height),d=pix.data;
 for(let i=0;i<d.length;i+=4){let noise=(Math.random()-.5)*23;for(let j=0;j<3;j++)d[i+j]+=noise}
 c.putImageData(pix,0,0);
 const shade=c.createLinearGradient(0,0,1024,0);
 for(let [x,v] of [[0,.32],[.01,.03],[.025,.12],[.03,0],[.85,.02],[.97,.1],[.99,0],[1,.4]])shade.addColorStop(x,'rgba(61,30,10,'+v+')');
 c.fillStyle=shade;c.fillRect(0,0,1024,h)
}
function reverse(img,print){
 return paint(1536,c=>{
  paper(c,1536);
  c.fillStyle='#af2923';c.fillRect(0,0,1024,28);
  c.shadowColor='#351802ac';c.shadowBlur=18;c.shadowOffsetY=-10;
  c.fillStyle='#ebd9c0';c.fillRect(0,237,1024,44);c.shadowBlur=0;c.shadowOffsetY=0;
  c.drawImage(img,22,203,954,135,32,383,728,103);
  c.fillStyle='#ac2b21';c.font='bold italic 49px sans-serif';c.fillText('Nachbestellung von Bildern',49,537);
  c.strokeStyle=c.fillStyle;c.lineWidth=2;c.font='bold 27px sans-serif';
  for(let i=0;i<6;i++){
   c.fillText(i%2?'Anzahl':'Nr.',64+154*i,598);
   for(let j=0;j<10;j++)c.strokeRect(48+154*i,553+j*65,154,65)
  }
  c.font='italic 31px sans-serif';c.fillText('Bitte gewünschte Bildnummern und Anzahl eintragen.',48,1269);
  c.drawImage(img,50,1350,905,150,48,1320,916,152)
 })
}
function lid(img,inside){
 return paint(368,c=>{
  paper(c,368);
  if(inside){c.fillStyle='#af2822';c.fillRect(0,334,1024,34);return}
  c.fillStyle='#b92821';c.fillRect(0,0,1024,368);
  c.fillStyle='#fff4df';c.font='bold italic 56px sans-serif';c.fillText('Fotoentwicklung',40,114);
  c.drawImage(img,619,69,354,75,610,44,378,108);
  c.fillStyle='#291e17';c.font='64px monospace';c.fillText(numbers[target],654,130);
  c.drawImage(img,26,206,966,127,23,190,978,132);
  // A lifted paper corner and its cast shadow.
  c.save();
  c.shadowColor='#250a09bb';c.shadowBlur=22;c.shadowOffsetY=9;
  const corner=c.createLinearGradient(981,323,1017,358);
  corner.addColorStop(0,'#fff6dc');corner.addColorStop(.55,'#d7c6ad');corner.addColorStop(1,'#856955');
  c.fillStyle=corner;c.beginPath();c.moveTo(922,368);
  c.quadraticCurveTo(967,354,951,295);c.quadraticCurveTo(1001,311,1024,266);
  c.lineTo(1024,368);c.closePath();c.fill();c.restore()
 })
}
// Tessellated paper, perspective and a hinged flap. Draw from back to front.
function renderer(forcePlain=false){
 const gl=forcePlain?null:page.getContext('webgl',{alpha:true,antialias:true});
 if(!gl){
  page.hidden=true;
  const layers=new Map();
  return {begin(){for(let c of layers.values())c.hidden=true},
   draw(src,x,y,w,h,angle,turn,fold,light,alpha){
    if(!layers.has(src)){stage.append(src);layers.set(src,src)}
    Object.assign(src.style,{width:w+'px',height:h+'px',left:x-w/2+'px',top:y-h/2+'px',opacity:alpha,
     transformOrigin:fold===null?'center':'center top',filter:'brightness('+light+') drop-shadow(0 6px 9px #0009)',
     transform:'rotate('+angle+'rad) rotateY('+turn+'rad) rotateX('+(-(fold||0))+'rad)'});
    src.hidden=false;stage.append(src)
   },forget(src){src.remove();layers.delete(src)}}
 }
 const program=gl.createProgram();
 function shader(type,source){
  const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s)
 }
 shader(gl.VERTEX_SHADER,`
 attribute vec2 uv;
 uniform vec4 rect,rot;
 uniform vec2 screen;
 varying vec2 st;
 varying float shade;
 void main(){
  st=uv;
  float a=rot.x,t=rot.y,f=rot.z;
  vec2 p=(uv-.5)*rect.zw;
  float bend=sin(uv.x*3.14159);
  float z=rect.z*(.018*bend+.006*sin(uv.y*8.+uv.x*3.));
  if(f>=0.){
   float theta=f+.14*sin(f)*uv.y;
   float len=rect.w*uv.y;
   p.y=cos(theta)*len-.5*rect.w;
   z+=sin(theta)*len;
  }
  float depth=z*cos(t)-p.x*sin(t);
  p.x=p.x*cos(t)+z*sin(t);
  float q=1.-depth/(rect.z*3.8);
  p=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
  vec2 pos=(rect.xy*2./screen-1.)*q+2.*p/screen;
  gl_Position=vec4(pos.x,-pos.y,0.,q);
  shade=rot.w*(.95+.07*bend-.055*uv.y-.18*abs(sin(t))-.32*sin(max(f,0.)));
 }`);
 shader(gl.FRAGMENT_SHADER,`
 precision mediump float;
 varying vec2 st;varying float shade;
 uniform sampler2D tex;uniform float opacity,shadowLine,gleam;
 void main(){
  vec2 d=min(st,1.-st);
  if(length(max(vec2(.012)-d,0.))>.012)discard;
  vec3 c=texture2D(tex,st).rgb; c*=1.-.33*exp(-abs(shadowLine-st.y)*26.);
  c+=vec3(.13,.12,.10)*exp(-pow(abs(st.x+.32*st.y-gleam)*4.5,2.));
  float edge=smoothstep(.0,.004,min(d.x,d.y));
  gl_FragColor=vec4(mix(vec3(.79,.68,.56),c*shade,edge),opacity);
 }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const data=[],N=24;
 for(let y=0;y<N;y++)for(let x=0;x<N;x++)for(let i of [0,1,2,2,1,3])data.push((x+(i&1))/N,(y+(i>>1))/N);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
 const u=gl.getAttribLocation(program,'uv');gl.enableVertexAttribArray(u);gl.vertexAttribPointer(u,2,gl.FLOAT,false,0,0);
 const loc=name=>gl.getUniformLocation(program,name),rect=loc('rect'),rot=loc('rot'),screen=loc('screen'),opacity=loc('opacity'),shadow=loc('shadowLine'),gleam=loc('gleam');
 gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 const textures=new Map();
 return {
  begin(){gl.viewport(0,0,page.width,page.height);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform2f(screen,W,H)},
  forget(src){if(textures.has(src))gl.deleteTexture(textures.get(src));textures.delete(src)},
  draw(src,x,y,w,h,angle,turn,fold,light,alpha){
   if(!textures.has(src)){
    textures.set(src,gl.createTexture());gl.bindTexture(gl.TEXTURE_2D,textures.get(src));
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
    for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
   }
   gl.bindTexture(gl.TEXTURE_2D,textures.get(src));
   gl.uniform4f(rect,x,y,w,h);gl.uniform4f(rot,angle,turn,fold??-1,light);
   gl.uniform1f(gleam,(src===fronts[target]||src===closedBack)&&index===target&&gloss ? glint+lean*3+flipSign*Math.sin(clamp(phase-1)*pi)*.72 : -4);
   gl.uniform1f(shadow,src===back?.24*Math.max(0,Math.cos((phase-2)*Math.PI)):src===fronts[index]&&index>0?(.53+.98*clamp(phase)):1.5);gl.uniform1f(opacity,alpha);gl.drawArrays(gl.TRIANGLES,0,data.length/2)
  }
 }
}
let W,H,width,draw,fronts,back,flaps,art,index=0,step=0,pos=0,phase=0,drag=null,raf=0,last=0;
const pi=Math.PI,reduce=matchMedia('(prefers-reduced-motion: reduce)');
// The demo source is a photographed sheet. Sample only the photograph areas;
// typeset the order and all frame numbers independently at double resolution.
async function buildPrint(img,source){
 const sheet=document.createElement('canvas');
 sheet.width=1800;sheet.height=1200;
 const c=sheet.getContext('2d');c.scale(.75,.75);
 c.fillStyle='#faf9f7';c.fillRect(0,0,2400,1600);
 c.drawImage(source,115,74,399,67,48,30,534,89);
 c.drawImage(img,68,1364,367,90,1920,24,425,100);
 c.fillStyle='#1e1a1b';c.font='54px monospace';c.fillText(numbers[target],1610,92);
 c.textAlign='center';c.font='bold 27px sans-serif';
 const cols=Math.ceil(Math.sqrt(count81)),rows=Math.ceil(count81/cols);
 const cellW=2316/cols,cellH=1374/rows;
 for(const [i,blob] of photos81.entries()){
  const row=Math.floor(i/cols),inRow=Math.min(cols,count81-row*cols);
  const x=42+(i%cols+(cols-inRow)/2)*cellW,y=148+row*cellH;
  const wMax=cellW-12,hMax=cellH-41;
  const url=URL.createObjectURL(blob);
  try{
   const photo=await image(url),holder=document.createElement('div'),tile=document.createElement('canvas');
   const w=photo.naturalWidth,h=photo.naturalHeight,scale=Math.min(wMax/w,hMax/h);
   c.drawImage(photo,x+(cellW-w*scale)/2,y+(hMax-h*scale)/2,w*scale,h*scale);
   c.fillText(String(i+1).padStart(2,'0'),x+cellW/2,y+hMax+29);
   const previewScale=Math.min(1,420/Math.max(w,h));
   holder.className='photo';tile.width=Math.max(1,Math.round(w*previewScale));tile.height=Math.max(1,Math.round(h*previewScale));
   tile.getContext('2d').drawImage(photo,0,0,tile.width,tile.height);
   photoSources.push({key:String(i),ratio:w/h,url,thumb:tile.toDataURL('image/jpeg',.78),width:w,height:h,fullReady:!delivery,previewUrl:url});
   if(delivery?.full[i])upgradeOriginal(i,delivery.full[i],false);
   photo.removeAttribute('src');
   holder.append(tile);prints.push(holder);$('#pile').append(holder)
  }catch(error){URL.revokeObjectURL(url);throw error}
 }
 c.translate(2400,1600);c.rotate(Math.PI);
 c.drawImage(source,115,74,399,67,60,14,310,52);
 c.font='30px monospace';c.fillText('B 274    /    '+count81,2090,50);
 $('#print').append(sheet)
}
let zoom=1,panX=0,panY=0,lastTap=null,pinch=null,gloss=true,tiltEnabled=holoCore.choice()===true,tilted=false,motionPermission=false,origin=null;
const touches=new Map();
const sheetWidth=()=>Math.min(W*.955,Math.max(150,H-(H<501?105:186))*1.5,1100);
function boundPan(){
 const w=sheetWidth()*zoom;
 const x=Math.max(0,(w-W)/2+22),y=Math.max(0,(w*2/3-H)/2+132);
 panX=clamp(panX,-x,x);panY=clamp(panY,-y,y);
 if(zoom===1)panX=panY=0;
}
function zoomTo(value,x=W/2,y=H/2-14,dx=0,dy=0){
 const z=clamp(value,1,6),factor=z/zoom;
 panX+=(x-W/2-panX)*(1-factor)+dx;
 panY+=(y-H/2+14-panY)*(1-factor)+dy;
 zoom=z;boundPan();update()
}
function place(el,x,y,w,angle,clip,opacity){
 const s=el.style;
 s.width=w+'px';s.height=w*2/3+'px';
 s.transform='translate3d('+(x-w/2)+'px,'+y+'px,0) rotate('+angle+'deg)';
 s.clipPath=clip>=1?'none':'inset(0 0 '+(100-100*clamp(clip))+'% 0)';
 s.opacity=opacity
}
function walletBox(){
 const open=clamp(phase-2), pull=clamp(phase-3);
 const w=width*(1-.19*open);
 const y=H/2-14+width*.105*open+pull*H*.62;
 return {w,y,top:y-.75*w,lip:y-.75*w+237*w/1024}
}
// One reversible path per print. A fractional cursor is a print in flight.
const prints=[],photoSources=[];
window.addEventListener('pagehide',event=>{if(!event.persisted)for(const photo of photoSources){URL.revokeObjectURL(photo.url);if(photo.previewUrl!==photo.url)URL.revokeObjectURL(photo.previewUrl)}});
let current=0,cursor=0,packing=false;
// The demo film has its own local rating store, separate from album metadata.
const ratingsKey='film-labor.sommer98.sterne.v1';
const votes=Array(count81).fill(0);
 for(const i of film.featured||[])if(Number.isInteger(i)&&i>=0&&i<count81)votes[i]=5;
try{
 const saved=JSON.parse(session81.getItem(ratingsKey));
 if(Array.isArray(saved))saved.slice(0,count81).forEach((n,i)=>{if(Number.isInteger(n)&&n>=0&&n<=5)votes[i]=n})
}catch{}
const starIcon=controlIcon('<path d="M12 2.4 15 8.6l6.9 1-5 4.8 1.2 6.8-6.1-3.25-6.1 3.25 1.2-6.8-5-4.8 6.9-1Z"/>');
$('#prev').innerHTML=controlIcon('<path d="m15 6-6 6 6 6"/>');
$('#next').innerHTML=controlIcon('<path d="m9 6 6 6-6 6"/>');
$('#contact').onclick=act;
function showStars(){
 paintStars($('#stars'),votes[current]);
 for(const b of $('#stars').children)b.innerHTML=starIcon;syncCollector()
}
createStarButtons($('#stars'),n=>{
 votes[current]=votes[current]===n?0:n;
 showStars();
 try{session81.setItem(ratingsKey,JSON.stringify(votes))}catch{}
});
function miniature(selector,source,w,h){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 canvas.getContext('2d').drawImage(source,0,0,w,h);
 $(selector).replaceChildren(canvas)
}
function updateDock(){
 miniature('#contact',fronts[target],180,270);
 const envelope=$('#contact canvas');
 miniature('#contact',$('#print canvas'),420,280);
 $('#contact').prepend(envelope);
 for(const c of document.querySelectorAll('#dock canvas')){const copy=c.cloneNode();copy.getContext('2d').drawImage(c,0,0);$('#wallet').append(copy)}
}
// Use ordinary img elements for the three active frames, keeping a preview visible
// even if WebKit evicts decoded images or the high-resolution decode is delayed.
const frames=Array.from({length:3},()=>{
 // All glows live on their own lower stacking layer, never on top of any photo.
 const ambientFrame=document.createElement('div');ambientFrame.className='exposure film-ambient-frame';
 ambientFrame.innerHTML='<div class="negative film-ambient-box"><span class="shared-ambilight film-ambient"><img alt=""></span></div>';
 ambientFrame.hidden=true;$('#rail').append(ambientFrame);
 const item=document.createElement('div');item.className='exposure film-photo-frame';
 item.innerHTML='<div class="negative lit"><img class="detail-preview" alt=""><img class="detail-original" alt=""></div>';
 item.hidden=true;item.ambientFrame=ambientFrame;item.ambientImage=ambientFrame.querySelector('img');
 $('#rail').append(item);return item
});
let landingCover=-1,ready81=false;
function upgradeOriginal(i,blob,refresh=true){
 const p=photoSources[i];if(!p||p.fullReady)return;
 p.url=URL.createObjectURL(blob);p.fullReady=true;
 if(!refresh||!ready81)return;
 for(const item of frames)if(item.frame===i)releaseDetailFrame(item);
 if(step===5&&!overview.open)wake();
 if(overview.open&&mode==='Feed')updateFeedImages();
 if(landingCover===i)refreshCover();
 holo?.updateSource();syncCollector();
}
if(delivery){
 delivery.onPhoto=(i,blob)=>upgradeOriginal(i,blob);
 delivery.onStatus=()=>{if(ready81){detailStatus();refreshCover()}};
}
function refreshCover(){
 const p=photoSources[landingCover];if(!p)return;
 const button=$('#titlePhoto'),status=$('#coverLoading');
 let preview=button.querySelector('.cover-preview'),original=button.querySelector('.cover-original');
 if(!preview){
  preview=new Image();original=new Image();preview.className='cover-preview';original.className='cover-original';
  for(const img of [preview,original]){img.alt='';img.decoding='async';window.BildraumFocusCore?.set(img,film.focus?.[landingCover])}
  button.replaceChildren(preview,original);
 }
 if(preview.getAttribute('src')!==p.thumb){preview.src=p.thumb;original.removeAttribute('src');original.classList.remove('loaded')}
 const loaded=()=>{original.classList.add('loaded');status.hidden=true};
 if(p.fullReady&&original.getAttribute('src')!==p.url){
  original.onload=loaded;original.onerror=()=>{original.classList.remove('loaded');status.hidden=true};
  original.src=p.url;if(original.complete&&original.naturalWidth)loaded();
 }
 status.hidden=!delivery||delivery.failed||original.classList.contains('loaded');
 $('#coverRetry').hidden=!delivery?.failed;
}
function detailStatus(){
 const item=frames.find(frame=>!frame.hidden&&frame.frame===current);
 const loading=photoSources[current]?.fullReady===false&&!delivery?.failed;
 const message=item?.failed?'Vorschau wird angezeigt · Bild konnte nicht vollständig dargestellt werden.':loading?'Bild wird geschärft …':photoSources[current]?.fullReady===false?'Vorschau · Verbindung unterbrochen':'';
 const status=$('#filmImageStatus');
 if(status.textContent!==message)status.textContent=message;
 status.hidden=!message;
 if(status.classList)status.classList.toggle('film-loading',loading);
}
function releaseDetailFrame(item){
 clearTimeout(item.decodeTimer);
 item.frame=undefined;item.failed=false;item.ambientImage.removeAttribute('src');item.ambientFrame.hidden=true;
 for(const img of item.querySelectorAll('img')){img.onload=img.onerror=null;img.removeAttribute('src')}
 item.querySelector('.detail-original').classList.remove('loaded');
}
function renderDetail(slide){
 const panel=$('#detail');
 panel.hidden=slide<=0;
 if(panel.hidden){
  for(const item of frames)if(item.frame!==undefined)releaseDetailFrame(item);
  return;
 }
 panel.style.opacity=slide;
 panel.style.transform='translateY('+((1-slide)*12)+'%)';
 const middle=Math.round(cursor);
 for(let i=middle-1;i<=middle+1;i++){
  const item=frames[(i+3)%3];
  item.hidden=i<0||i>last81;
  item.ambientFrame.hidden=item.hidden;
  item.style.display=item.hidden?'none':'grid';
  if(item.hidden){if(item.frame!==undefined)releaseDetailFrame(item);continue;}
  if(item.frame!==i){
   releaseDetailFrame(item);
   const source=photoSources[i],preview=item.querySelector('.detail-preview'),original=item.querySelector('.detail-original');
   item.frame=i;
   item.firstElementChild.style.setProperty('--ratio',source.width/source.height);
   preview.onload=()=>holo?.updateSource();preview.src=source.thumb;
   item.ambientFrame.firstElementChild.style.setProperty('--ratio',source.width/source.height);
   item.ambientImage.src=source.thumb;
   const loaded=()=>{
    if(item.frame!==i)return;
    clearTimeout(item.decodeTimer);item.failed=false;
    original.classList.add('loaded');detailStatus();holo?.updateSource()
   };
   const failed=()=>{
    if(item.frame!==i)return;
    clearTimeout(item.decodeTimer);item.failed=true;
    original.classList.remove('loaded');detailStatus()
   };
   if(source.fullReady!==false){
   original.onload=loaded;original.onerror=failed;
   item.decodeTimer=setTimeout(()=>{if(item.frame===i&&!original.classList.contains('loaded')){item.failed=true;detailStatus()}},6500);
   original.decoding='async';original.src=source.url;
   if(original.complete&&original.naturalWidth)loaded();
   }
  }
  item.style.transform='translate3d('+((i-cursor)*104)+'%,0,0)';
  item.style.opacity=clamp(1-Math.abs(i-cursor)*.6);
  const light=clamp(1-Math.abs(i-cursor));
  item.ambientFrame.hidden=light<=0;
  item.ambientFrame.style.transform=item.style.transform;
  item.ambientFrame.style.opacity=String(light);
 }
 detailStatus();syncCollector();
}

function stackLayout(w,slide){
 const portrait=H>W*1.1;
 const travel=portrait?w*.68:Math.min(w*.93,(W+w)/2-w*.17);
 const rise=portrait?Math.min(w*.43,(H-w*2/3)*.33):w*.045;
 const split=clamp(cursor)*slide;
 const shift=split*Math.min(w*.098,(W-w)*.27);
 const top=Math.floor(cursor);
 const part=cursor-top;
 for(let i=0;i<prints.length;i++){
  const el=prints[i],s=el.style;
  const f=clamp(cursor-i),moving=f>0&&f<1;
  const left=f===1;
  const depth=left?top-i-1:i-top-(part>0?1:0);
  // Only expose the upper papers. The compressed edges represent the rest.
  el.hidden=(!moving&&depth>3)||(left&&slide===0);
  if(el.hidden)continue;
  const lift=Math.sin(f*Math.PI);
  const x=shift-f*travel*slide;
  const y=split*rise*.38-f*rise*slide-lift*w*.08;
  const n=left?top:count81-Math.ceil(cursor);
  const layers=Math.max(0,depth);
  const angle=(Math.sin(i*17.3)*(.85+layers*.55)-f*7-lift*9)*slide;
  s.zIndex=moving?100:left?i+1:80-i;
  s.transform='translate3d('+x+'px,'+(y+layers*w*.006)+'px,0) perspective('+(w*3)+'px) rotateZ('+angle+'deg) rotateY('+(lift*13)+'deg) rotateX('+(-lift*6)+'deg) scale('+(1+.055*lift)+')';
  const edge=layers===Math.min(n-1,3)&&!moving?Math.max(0,(n-4)*w*.00115):0;
  s.setProperty('--edge',edge+'px');
  s.setProperty('--sweep',(-lift*26)+'%');
  el.classList.toggle('lit',moving||depth===0);
  s.boxShadow=moving?'0 16px 24px #0009':'0 2px 4px #0007';
 }
}
// End-of-film overview. The grid filters the original frame numbers.
const overview=$('#overview'),grid=$('#filmGrid');
const views=$('#views'),feed=$('#feed'),preferences=$('#preferences');
let threshold=null,gridVisited=false,gridScroll=0,mode='Detail',lastScroll=0;
$('#toGrid').innerHTML=controlIcon('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>');
$('#toFeed').innerHTML=controlIcon('<rect x="5" y="3" width="14" height="7" rx="1"/><rect x="5" y="14" width="14" height="7" rx="1"/>');
$('#prefs').innerHTML=controlIcon('<path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>');
$('#filmPrefs').innerHTML=$('#prefs').innerHTML;
const landing=$('#landing'),allFrames=votes.map((_,i)=>i);
let landingY=0,eventFilter=null,reviewBatch=null;
if(typeof film.recipient==='string'&&film.recipient.trim()&&film.recipient.length<=26){
 const original=names[target];
 names[target]=film.recipient.trim();
 names.forEach((name,i)=>{if(i!==target&&name.toLowerCase()===names[target].toLowerCase())names[i]=original})
}
function photoCanvas(i,w=450){
 const c=document.createElement('canvas');c.width=w;c.height=w*prints[i].firstElementChild.height/prints[i].firstElementChild.width;
 c.getContext('2d').drawImage(prints[i].firstElementChild,0,0,w,c.height);window.BildraumFocusCore?.set(c,film.focus?.[i]);return c
}
function element(tag,parent,text){
 const node=document.createElement(tag);if(text!==undefined)node.textContent=text;parent.append(node);return node
}
function showSelection(stars=null,event=null){
 eventFilter=event;threshold=stars;gridScroll=0;openOverview('Grid')
}
$('#toLanding').innerHTML=controlIcon('<path d="M3 10 12 3l9 7v10H15v-7H9v7H3z"/>');
$('#toLanding').onclick=()=>openOverview('Landing');
$('#allPhotos').prepend($('#toGrid svg').cloneNode(true));
$('#allPhotos').onclick=()=>showSelection();
$('#clearEvent').onclick=()=>showSelection();
function filmPreview(i){
 const img=new Image();img.alt='';img.decoding='async';img.src=photoSources[i].thumb;window.BildraumFocusCore?.set(img,film.focus?.[i]);return img
}
function renderCollections(){
 const list=$('#albumRated'),left=list.scrollLeft;
 list.replaceChildren();
 for(let n=5;n>=1;n--){
  const ids=allFrames.filter(i=>votes[i]===n);
  if(!ids.length)continue;
  const card=element('button',list),copy=element('span',card);
  card.className='album-card';copy.className='album-card-copy';
  const stars=element('strong',copy,'★'.repeat(n));stars.className='album-stars';stars.setAttribute('aria-hidden','true');
  element('small',copy,(n===1?'1 Stern':n+' Sterne')+' · '+(ids.length===1?'1 Bild':ids.length+' Bilder'));
  const art=element('span',card);art.className='album-card-art album-photos-row';
  for(const id of ids.slice(0,3)){
   const img=filmPreview(id);img.style.setProperty('--photo-tilt',((id*17+5)%15-7)+'deg');art.append(img)
  }
  card.onclick=()=>showSelection(n)
 }
 $('#albumRatedSection').hidden=!list.children.length;
 list.scrollLeft=left;
 $('#albumReviewCount').textContent=votes.filter(Boolean).length+' von '+count81+' bewertet'
}
function renderReview(){
 const pending=allFrames.filter(i=>!votes[i]);
 if(!reviewBatch)reviewBatch={photos:pending.slice(0,5).map(i=>({i,name:'Bild '+(i+1),ratio:1.5})),index:0};
 const panel=$('#albumReview');
 const carousel=reviewCarousel(reviewBatch);
 panel.replaceChildren(carousel);
 carousel.restoreReviewPosition()
}
function renderFilmMockup(){
 const display=$('#phoneGrid');if(display.children.length)return;
 for(const i of [...new Set([3,12,16,2,9,10,19,25,29,30,7,23,...allFrames])].filter(i=>i<count81).slice(0,12))display.append(photoCanvas(i,150));
 for(const id of ['toLanding','toGrid','toFeed','prefs'])$('#phoneBar').append($('#'+id+' svg').cloneNode(true))
}
function celebrateAlbumRound(card){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const confetti=document.createElement('span');
 const colors=['#ffc86b','#ff938e','#9fdfc0','#a4bdff'];
 confetti.className='review-confetti';
 confetti.setAttribute('aria-hidden','true');
 for(let i=0;i<24;i++){
  const piece=document.createElement('i');
  piece.style.left=(Math.random()*98).toFixed(2)+'%';
  piece.style.background=colors[Math.floor(Math.random()*colors.length)];
  piece.style.animationDelay=(Math.random()*.38).toFixed(3)+'s';
  piece.style.animationDuration=(.95+Math.random()*.6).toFixed(3)+'s';
  piece.style.setProperty('--drift',Math.round(Math.random()*124-62)+'px');
  piece.style.setProperty('--spin',Math.round((Math.random()-.5)*1400)+'deg');
  piece.style.setProperty('--fall',Math.round(Math.max(320,card.clientHeight)*(.65+Math.random()*.4))+'px');
  confetti.append(piece);
 }
 card.append(confetti);
 setTimeout(()=>confetti.remove(),2050);
}

// Film adapter for Bildraum's five-photo review carousel.
function reviewCarousel(batch){
 const previews=batch.photos;
 const wrapper=document.createElement('div'),track=document.createElement('div'),dots=document.createElement('div'),controls=document.createElement('div');
 wrapper.className='review-carousel';track.className='review-track';dots.className='review-dots';controls.className='review-stars';
 controls.setAttribute('role','group');
 const done=document.createElement('div'),copy=document.createElement('div'),title=document.createElement('strong'),status=document.createElement('p'),nextRound=document.createElement('button');
 done.className='review-done';
 copy.className='review-done-copy';
 status.setAttribute('role','status');
 nextRound.type='button';
 copy.append(title,status,nextRound);
 done.append(copy);
 const glows=[];
 let selected=-1;
 function go(index,smooth=true){
  track.scrollTo({left:index*track.clientWidth,behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
 }
 function updateDone(visible=false){
  const open=previews.filter(photo=>!votes[photo.i]).length;
  nextRound.hidden=!!open;
  if(open){
   title.textContent=open===1?'Noch ein Foto':'Noch '+open+' Fotos';
   status.textContent='Wenn du alle Fotos dieser Runde bearbeitet hast, kannst du weitere laden.';
   return;
  }
  const count=Math.min(5,votes.filter(n=>!n).length);
  if(previews.length){
   title.textContent='Runde geschafft!';
   if(visible&&!batch.celebrated){
    batch.celebrated=true;
    celebrateAlbumRound(done);
   }
  }else title.textContent='Alles bewertet!';
  status.textContent=count?'Bereit für eine weitere Runde?':'Alle Fotos haben eine Bewertung.';
  nextRound.hidden=!count;
  nextRound.textContent=count===1?'1 weiteres Foto laden':count+' weitere Fotos laden';
 }
 function paintControls(photo){
  controls.setAttribute('aria-label','Sternebewertung für '+photo.name);
  paintStars(controls,votes[photo.i]);
 }
 function select(index){
  selected=clamp(index,0,previews.length);
  batch.index=selected;
  [...dots.children].forEach((dot,i)=>dot.setAttribute('aria-current',String(i===selected)));
  const photo=previews[selected];
  controls.hidden=!photo;
  if(photo)paintControls(photo);
  else updateDone(true);
 }
 createStarButtons(controls,n=>{
  const photo=previews[selected];
  if(!photo)return;
  votes[photo.i]=votes[photo.i]===n?0:n;
  try{session81.setItem(ratingsKey,JSON.stringify(votes))}catch{}
  const before=wrapper.getBoundingClientRect().top;
  paintControls(photo);updateDone();renderCollections();
  overview.scrollTop+=wrapper.getBoundingClientRect().top-before;
  lastScroll=overview.scrollTop;
 });
 nextRound.onclick=()=>{if(previews.every(p=>votes[p.i])){reviewBatch=null;renderReview()}};
 function appendDot(index,label){
  const dot=document.createElement('button');
  dot.type='button';
  dot.setAttribute('aria-label',label);
  dot.onclick=()=>go(index);
  dots.append(dot);
 }
 previews.forEach((photo,i)=>{
  const slide=document.createElement('button'),art=document.createElement('span'),image=filmPreview(photo.i),glow=filmPreview(photo.i);
  slide.className='review-slide';
  slide.type='button';
  art.className='review-art';
  art.style.setProperty('--review-ratio',String(prints[photo.i].firstElementChild.width/prints[photo.i].firstElementChild.height));
  slide.setAttribute('aria-label',photo.name+' in Detailansicht öffnen');
  glow.className='review-glow';
  glow.style.setProperty('--review-light-visibility',i===batch.index?1:0);
  glow.setAttribute('aria-hidden','true');
  glows.push(glow);
  art.append(glow,image);
  slide.append(art);
  slide.onclick=()=>{batch.index=i;detail(photo.i)};
  appendDot(i,'Bild '+(i+1)+' von '+previews.length);
  track.append(slide);
 });
 if(previews.length)appendDot(previews.length,'Rundenabschluss');
 track.append(done);
 dots.hidden=!previews.length;
 track.onscroll=()=>{
  if(!track.isConnected)return;
  const position=track.scrollLeft/Math.max(1,track.clientWidth);
  for(const [index,glow] of glows.entries()){
   const visible=1-Math.abs(position-index);
   glow.style.setProperty('--review-light-visibility',clamp(visible*2.5,0,1));
  }
  const index=Math.round(position);
  if(index!==selected)select(index);
 };
 updateDone();
 select(batch.index);
 wrapper.append(dots,track,controls);
 wrapper.restoreReviewPosition=()=>go(batch.index,false);
 return wrapper;
}
function renderLanding(){
 $('#filmTitle').textContent=film.title;
 const portraits=photoSources.flatMap((p,i)=>p.height>p.width?[i]:[]);
 const pool=portraits.length?portraits:allFrames;
 const cover=pool.includes(landingCover)?landingCover:pool.includes(film.cover)?film.cover:pool[Math.floor(Math.random()*pool.length)];
 landingCover=cover;
 $('#message81').hidden=!film.message;$('#message81').textContent=film.message;
 refreshCover();$('#titlePhoto').onclick=()=>detail(cover);
 renderCollections();renderReview();$('.invite').hidden=film.cta!==true;if(film.cta===true)renderFilmMockup();
 $('#events').replaceChildren();$('#moments').hidden=!film.events.length;
 for(const e of film.events){
  const card=element('button',$('#events'));card.className='timeline-teaser';
  const art=element('span',card);art.className='timeline-teaser-art';const glow=filmPreview(e.frames[0]);glow.className='timeline-photo-glow';art.append(glow,filmPreview(e.frames[0]));
  const copy=element('span',card);copy.className='timeline-teaser-copy';
  element('strong',copy,e.title).className='timeline-teaser-title';
  element('span',copy,e.description).className='timeline-note-excerpt';
  element('small',copy,e.frames.length===1?'1 Foto':e.frames.length+' Fotos');
  card.onclick=()=>showSelection(null,e)
 }
}
function focusPhoto(on){
 document.body.classList.toggle('focusPhoto',on);syncCollector()
}
function navigation(next){
 if(next!=='Detail'||step!==5||views.hidden)focusPhoto(false);
 mode=next;
 syncCollector();
 if(next!=='Feed')updateFeedImages();
 if(next!=='Detail')renderDetail(0);
 views.hidden=step!==5;
 document.body.classList.toggle('explore',!views.hidden);
 for(const key of ['Landing','Grid','Feed'])$('#to'+key).setAttribute('aria-current',String(mode===key));
 overview.classList.remove('away');
 const parent=overview.open?overview:document.body;
 if(views.parentNode!==parent)parent.append(views);
 savePosition()
}
function detail(i){
 if(mode==='Landing')landingY=overview.scrollTop;
 if(mode==='Grid')gridScroll=overview.scrollTop;
 current=cursor=i;step=phase=5;
 if(overview.open)overview.close();
 navigation('Detail');update();updateFeedImages();showObjects()
}
function buildTiles(container){
 if(container.children.length)return;
 photoSources.forEach((source,i)=>{
  const tile=document.createElement('button'),badge=document.createElement('span'),img=new Image();
  img.alt='';img.width=source.width;img.height=source.height;
  img.loading='lazy';img.decoding='async';img.src=source.thumb;
  // Feed images can upgrade only when close to the focused photo.
  if(container===feed)tile.style.aspectRatio=source.width+' / '+source.height;
  tile.append(img);badge.className='score';tile.append(badge);
  tile.onclick=()=>detail(i);
  container.append(tile)
 })
}
function updateFeedImages(){
 const tiles=feed.children;
 for(let i=0;i<tiles.length;i++){
  const img=tiles[i].firstElementChild,source=photoSources[i];
  const wanted=overview.open&&mode==='Feed'&&Math.abs(i-current)<=1?source.url:source.thumb;
  if(img.getAttribute('src')===wanted)continue;
  img.onerror=()=>{img.onerror=null;img.src=source.thumb};
  img.src=wanted;
 }
}
function filterGrid(reset=true){
 const container=mode==='Feed'?feed:grid;
 let count=0;
 for(const [i,tile] of Array.from(container.children).entries()){
  const n=votes[i];
  tile.hidden=container===grid&&((eventFilter&&!eventFilter.frames.includes(i))||(threshold!==null&&n!==threshold));
  if(tile.hidden)continue;
  count++;
  tile.setAttribute('aria-label','Bild '+(i+1)+' · '+(n===0?'Ohne Sterne':n===1?'1 Stern':n+' Sterne'));
  const badge=tile.lastElementChild;
  badge.style.display=n?'flex':'none';
  badge.innerHTML=n+starIcon
 }
 for(const b of $('#gridRatingPicks').children)b.setAttribute('aria-pressed',String(Number(b.dataset.value)===threshold));
 $('#filmEmpty').hidden=count>0;
 if(mode==='Grid')layoutFilm();
 if(reset){overview.scrollTop=lastScroll=gridScroll=0;overview.classList.remove('away')}
}
function openOverview(next='Landing'){
 if(packing||step!==5)return;
 if(overview.open&&mode==='Grid')gridScroll=overview.scrollTop;
 if(overview.open&&mode==='Landing')landingY=overview.scrollTop;
 gridVisited=true;
 landing.hidden=next!=='Landing';
 if(!landing.hidden){
  grid.hidden=feed.hidden=$('#gridTools').hidden=$('#filmEmpty').hidden=true;
  overview.classList.remove('snapping');
  renderLanding();
  if(!overview.open)overview.showModal();
  navigation(next);overview.scrollTop=landingY;lastScroll=overview.scrollTop;
  overview.focus({preventScroll:true});return
 }
 $('#clearEvent').hidden=!eventFilter;
 $('#clearEvent').textContent=eventFilter?eventFilter.title+' ×':'';
 const snapping=next==='Feed';
 buildTiles(snapping?feed:grid);
 grid.hidden=$('#gridTools').hidden=snapping;feed.hidden=!snapping;
 overview.classList.toggle('snapping',snapping);
 if(!overview.open)overview.showModal();
 navigation(next);filterGrid(false);
 if(snapping){
  centerFeed()
 }else overview.scrollTop=gridScroll;
 lastScroll=overview.scrollTop;
 overview.focus({preventScroll:true})
}
for(let n=0;n<=5;n++){
 const b=document.createElement('button');b.dataset.value=n;
 b.innerHTML=n?n+starIcon:'Ohne Sterne';
 b.setAttribute('aria-label',n===0?'Ohne Sterne':n===1?'1 Stern':n+' Sterne');
 b.onclick=()=>{threshold=threshold===n?null:n;filterGrid()};
 $('#gridRatingPicks').append(b)
}
$('#showAll').onclick=()=>{threshold=null;filterGrid()};
$('#toGrid').onclick=()=>mode==='Grid'?showSelection():openOverview('Grid');
$('#toFeed').onclick=()=>openOverview('Feed');
overview.oncancel=e=>{e.preventDefault();detail(current)};
// Use the shortest column while keeping film order in the DOM.
function layoutFilm(){
 const gap=Number(photoGap.value),width=(grid.clientWidth-gap)/2,heights=[0,0];
 for(const [i,tile] of Array.from(grid.children).entries()){
  if(tile.hidden)continue;
  const col=heights[0]<=heights[1]?0:1,photo=photoSources[i];
  const height=width*photo.height/photo.width;
  Object.assign(tile.style,{width:width+'px',height:height+'px',left:col*(width+gap)+'px',top:heights[col]+'px'});
  heights[col]+=height+gap
 }
 grid.style.height=Math.max(0,...heights.map(y=>y-gap))+'px'
}
const menuScrollDistance=36,feedDim=.54;
let scrollFrame=0,litFrames=[];
function center(tile){
 const box=tile.getBoundingClientRect();
 return (box.top+box.bottom)/2
}
function centerFeed(){
 const tiles=feed.children;
 if(!tiles.length)return;
 const mid=overview.clientHeight/2;
 feed.style.setProperty('--first-space',Math.max(0,mid-tiles[0].offsetHeight/2)+'px');
 feed.style.setProperty('--last-space',Math.max(0,mid-feed.lastElementChild.offsetHeight/2)+'px');
 overview.scrollTop+=center(tiles[current])-mid;
 focusFeed()
}
function focusFeed(){
 const tiles=feed.children,mid=overview.clientHeight/2;
 if(!tiles.length)return;
 let lo=0,hi=tiles.length;
 while(lo<hi){
  const m=(lo+hi)>>1;
  if(center(tiles[m])<mid)lo=m+1;else hi=m
 }
 const prev=tiles[lo-1],next=tiles[lo];
 const before=prev?mid-center(prev):Infinity,after=next?center(next)-mid:Infinity;
 for(const tile of litFrames)if(tile!==prev&&tile!==next)tile.style.removeProperty('--feed-shade');
 litFrames=[prev,next].filter(Boolean);
 const progress=prev&&next?clamp(before/(before+after)):prev?0:1;
 if(prev)prev.style.setProperty('--feed-shade',feedDim*progress);
 if(next)next.style.setProperty('--feed-shade',feedDim*(1-progress));
 if(Math.abs(center(tiles[current])-mid)>Math.min(before,after)+18)current=cursor=before<=after?lo-1:lo;
 updateFeedImages()
}
function scrollFilm(){
 scrollFrame=0;
 if(!overview.open)return;
 if(mode==='Feed')focusFeed();
 const y=clamp(overview.scrollTop,0,overview.scrollHeight-overview.clientHeight);
 const visible=!overview.classList.contains('away');
 if(y<=8){overview.classList.remove('away');lastScroll=y;return}
 lastScroll=visible?Math.min(lastScroll,y):Math.max(lastScroll,y);
 if(Math.abs(y-lastScroll)>=menuScrollDistance){
  overview.classList.toggle('away',visible);lastScroll=y
 }
}
overview.onscroll=()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(scrollFilm)};
overview.onfocusin=e=>{
 if(e.target.matches(':focus-visible')){overview.classList.remove('away');lastScroll=overview.scrollTop}
};
$('#wallet').onclick=()=>{
 if(overview.open){
  if(mode==='Grid')gridScroll=overview.scrollTop;
  overview.close()
 }
 act()
};
try{$('#ambient').checked=session81.getItem('film-labor.licht')!=='aus'}catch{}
function light(){document.body.classList.toggle('noLight',!$('#ambient').checked)}
light();
$('#ambient').onchange=()=>{
 light();
 try{session81.setItem('film-labor.licht',$('#ambient').checked?'an':'aus')}catch{}
};
const photoGap=$('#photoGap');
try{
 const stored=session81.getItem('film-labor.gap');
 if(stored!==null&&Number.isInteger(+stored)&&+stored>=0&&+stored<=48)photoGap.value=stored
}catch{}
function applyGap(){
 const gap=Number(photoGap.value);
 $('#gapValue').textContent=gap+' px';
 photoGap.setAttribute('aria-valuetext',gap+' Pixel');
 overview.style.setProperty('--photo-gap',gap+'px');
 if(!overview.open)return;
 if(mode==='Grid')layoutFilm();
 if(mode==='Feed')centerFeed();
 lastScroll=overview.scrollTop
}
photoGap.oninput=applyGap;
photoGap.onchange=()=>{try{session81.setItem('film-labor.gap',photoGap.value)}catch{}};
applyGap();
const showRatings=$('#showRatings');
try{showRatings.checked=session81.getItem('film-labor.bewertungen')!=='aus'}catch{}
function applyRatingVisibility(){
 document.body.classList.toggle('noRatings',!showRatings.checked)
}
applyRatingVisibility();
showRatings.onchange=()=>{
 applyRatingVisibility();
 try{session81.setItem('film-labor.bewertungen',showRatings.checked?'an':'aus')}catch{}
};
function syncPrefs(){
 const choice=holoCore.choice();
 if(choice!==null)tiltEnabled=choice===true;
 motionPermission=holoCore.motionAuthorized?.()===true||motionPermission;
 if(tiltEnabled)enableMotion();else if(tilted)stopMotion();
 $('#reflection').checked=gloss;
 $('#tiltEnabled').checked=tiltEnabled;
 $('#allowMotion').hidden=!tiltEnabled||motionPermission||typeof window.DeviceOrientationEvent?.requestPermission!=='function';
}
function openPrefs(){syncPrefs();preferences.showModal();syncCollector()}
preferences.addEventListener('close',()=>syncCollector());
$('#prefs').onclick=$('#filmPrefs').onclick=openPrefs;
$('#reflection').onchange=()=>{gloss=$('#reflection').checked;setGloss();wake();syncPrefs()};
$('#tiltEnabled').onchange=async()=>{tiltEnabled=$('#tiltEnabled').checked;if(tiltEnabled)await requestMotion();else{holoCore.setChoice(false);stopMotion()}wake();syncPrefs()};
$('#allowMotion').onclick=async()=>{await requestMotion();syncPrefs()};
preferences.onclick=e=>{if(e.target===preferences)preferences.close()};
const fullButton=$('#filmFullscreen'),fullHint=$('#filmFullscreenHint');
const fullscreenSupported=parent===window&&document.fullscreenEnabled&&typeof document.documentElement.requestFullscreen==='function';
fullButton.hidden=!fullscreenSupported;
fullHint.hidden=parent!==window||fullscreenSupported||navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
function fullscreen(){if(fullscreenSupported&&!document.fullscreenElement)document.documentElement.requestFullscreen().catch(()=>{})}
fullButton.onclick=()=>{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else fullscreen()};
document.addEventListener('fullscreenchange',()=>fullButton.textContent=document.fullscreenElement?'Vollbild beenden':'Vollbild öffnen');
if(fullscreenSupported)document.addEventListener('click',function enterFullscreen(e){if(e.target.id==='motionYes'&&typeof window.DeviceOrientationEvent?.requestPermission==='function')return;document.removeEventListener('click',enterFullscreen,true);fullscreen()},{capture:true});
function turnPrint(direction){
 if(packing||step!==5)return;
 if(current===last81&&direction>0){landingY=0;openOverview();return}
 const before=current;
 current=clamp(current+direction,0,last81);
 if(current!==before)focusPhoto(true);
 update()
}
function pack(){
 if(packing)return;
 packing=true;

 const steps=[4,3,2,1,0].filter(n=>n<step);
 function next(){
  step=steps.shift();
  if(step===3)current=cursor=0;
  if(!step){packing=false;index=target;pos=index}
  update();
  if(packing)setTimeout(next,reduce.matches?25:560)
 }
 next()
}

function showObjects(){
 const group=$('#objects');
 group.hidden=phase<=2.52;
 if(group.hidden)return;
 const pull=clamp(phase-3),slide=clamp(phase-4);
 renderDetail(overview.open?0:slide);
 const cx=W*.5,cy=H*.5-14;
 const box=walletBox(),w0=box.w*.89;
 const mix=(a,b,t)=>a+(b-a)*t;
 const reveal=clamp((phase-2.52)*6)*(1-slide);
 const start=box.top+box.w*.044;
 // Release only once the entire sheet clears the lip. The foreground
 // remains independent of the envelope while zooming and panning.
 const release=clamp((pull-.5)*2);
 const pileW=mix(w0,Math.min(sheetWidth()*.86,W*.82),slide);
 stackLayout(pileW,slide);
 const stackY=mix(start+box.w*.033-pull*H*.31,cy-pileW/3,slide);
 place($('#pile'),cx,stackY,pileW,-2*slide,slide>0?1:(box.lip-stackY)/(pileW*2/3),reveal);
 const w=mix(w0,sheetWidth()*zoom,release);
 const u=clamp((last-pullAt)/1060);
 const bounce=step===3&&!drag&&!packing&&!reduce.matches?Math.sin(u*pi)**2*Math.min(24,H*.03):0;
 const lift=pull*H*.62+pull*box.w*.36+bounce;
 const y=mix(start-lift,cy-w/3+panY,release)-slide*(H*.5+w/3+40);
 place($('#print'),cx+panX*release,y,w,0,pull>=.5?1:(box.lip-y)/(w*2/3),reveal);
}
let flipSign=1,glint=.6,lean=0,deviceLean=0,rockAt=-Infinity,pullAt=-Infinity,previousStep=-1,previousIndex=-1;
function motionAllowed(){return step>=3||index===target&&!packing}
function cue(now){
 const t=clamp((now-rockAt)/1480),u=clamp((now-pullAt)/1060);
 const active=!reduce.matches&&!packing&&!drag;
 const aim=active&&index===target&&step<=1&&tiltEnabled?
  .14*Math.sin(t*2*pi)*Math.sin(t*pi)+deviceLean*t:0;
 lean+=(aim-lean)*.22;
 if(Math.abs(aim-lean)<.0005)lean=aim;
 return active&&((step<=1&&t<1)||(step===3&&u<1)||lean!==aim)
}
let sensorTime=-Infinity,sensorTimer=0,noticeTimer=0;
function notice(message){
 const el=$('#sensor');clearTimeout(noticeTimer);
 el.textContent=message;el.hidden=!message;
 if(message)noticeTimer=setTimeout(()=>el.hidden=true,3200)
}
function shine(x,y){
 if(!gloss)return;
 if(step<=2){glint=clamp(x)*1.25;wake()}
 const style=$('#objects').style;
 style.setProperty('--shine',clamp(x,.06,.94)*100+'%');
 style.setProperty('--power',String(.65+.25*clamp(y)))
}
function tilt(e){
 if(!tiltEnabled||!motionAllowed()||!Number.isFinite(e.gamma)||!Number.isFinite(e.beta))return;
 sensorTime=performance.now();
 if(!origin){origin=[e.gamma,e.beta];if(step>=3)notice('Neigung aktiv')}
 const a=(screen.orientation?.angle??window.orientation??0)*Math.PI/180;
 const dx=e.gamma-origin[0],dy=e.beta-origin[1];
 const horizontal=Math.cos(a)*dx+Math.sin(a)*dy;
 const vertical=Math.cos(a)*dy-Math.sin(a)*dx;
 if(step<=1&&!reduce.matches){deviceLean=clamp(horizontal/22,-1,1)*.105;wake()}
 shine(.54+(horizontal+.65*vertical)/36,Math.abs(vertical)/30)
}
function enableMotion(){
 if(!tiltEnabled||!motionAllowed())return;
 if(!tilted&&!motionPermission&&typeof window.DeviceOrientationEvent?.requestPermission==='function')return;
 if(!tilted){
  window.addEventListener('deviceorientation',tilt);tilted=true
 }
 if(!sensorTimer&&!origin)sensorTimer=setTimeout(()=>{
  sensorTimer=0;
  if(!origin&&tiltEnabled&&step>=3)notice('Kein Sensorsignal · In Safari öffnen oder streichen')
 },1800)
}
function stopMotion(){
 if(tilted)window.removeEventListener('deviceorientation',tilt);
 deviceLean=0;tilted=false;origin=null;sensorTime=-Infinity;
 clearTimeout(sensorTimer);sensorTimer=0;notice('');
}
function setGloss(){
 $('#objects').style.setProperty('--power',gloss?'.72':'0');
}
setGloss();
let motionRequest=null;
async function requestMotion(){
 if(motionRequest)return motionRequest;
 motionRequest=holoCore.allowMotion();
 tiltEnabled=motionPermission=await motionRequest;motionRequest=null;
 if(tiltEnabled){origin=null;enableMotion()}else{stopMotion();notice('Keine Sensorfreigabe. Du kannst weiterhin wischen.')}
 syncPrefs();
}
function motionIntro(){
 if(holoCore.choice()===false)return;
 if(holoCore.choice()===true){
  if(typeof window.DeviceOrientationEvent?.requestPermission!=='function'){tiltEnabled=true;motionPermission=true;enableMotion();return}
  document.addEventListener('click',()=>{if(tiltEnabled&&!motionPermission)void requestMotion()},{once:true,capture:true});return
 }
 const intro=$('#motionIntro');
 $('#motionYes').onclick=async()=>{await requestMotion();intro.close();if(tiltEnabled)enableMotion()};
 $('#motionNo').onclick=()=>{holoCore.setChoice(false);tiltEnabled=false;intro.close();syncPrefs()};
 intro.addEventListener('cancel',e=>{e.preventDefault();$('#motionNo').click()});
 intro.showModal();
}
$('#zoom').onclick=()=>zoomTo(zoom>1?1:3);
stage.onwheel=e=>{
 if(step!==4)return;
 e.preventDefault();zoomTo(zoom*Math.exp(-e.deltaY*.002),e.clientX,e.clientY)
};

function resize(){
 W=stage.clientWidth;H=stage.clientHeight;width=Math.min(W*.83,(H-(H<501?105:178))*.62,520);
 width=Math.max(width,85);
 let ratio=Math.min(1.25,devicePixelRatio);
 page.width=W*ratio;page.height=H*ratio;page.style.width=W+'px';page.style.height=H+'px';boundPan();wake()
}
let envelopeReleased=false;
function render(){
 draw.begin();
 $('#receipt').style.opacity=1-clamp(phase*2);
 if(phase>=4.98){
  if(!envelopeReleased){
   for(const paper of [...fronts,back,closedBack,...flaps])draw.forget(paper);
   envelopeReleased=true;
  }
  return;
 }
 envelopeReleased=false;
 let lift=clamp(phase),turn=clamp(phase-1),open=clamp(phase-2),cx=W/2,cy=H/2-14;
 for(let i=names.length-1;i>=0;i--){
  const d=i-pos,behind=clamp(d,0,4),past=clamp(-d,0,3),chosen=i===index;
  const opacity=chosen?1:(1-lift)*clamp(3.2-past);
  if(opacity<.002)continue;
  const emphasis=chosen?lift:0,depth=behind+past;
  const w=width*(.86+.14*emphasis-.047*behind)*(chosen?1-.19*open:1),h=w*1.5;
  let x=cx+Math.sin(i*4+1)*width*.054*(1-emphasis)+past*width*.05;
  let y=cy+width*(.055*(1-emphasis)-.121*behind+.68*Math.min(1,past)+.19*Math.max(0,past-1)+.105*open*(chosen?1:0));
  if(chosen&&phase>=2)y=walletBox().y+clamp(phase-4)*H;
  if(!chosen)y+=lift*H*(d<0?1:-1);
  const a=(Math.sin(i*2.7+.3)*.095+.035+past*.08)*(1-emphasis);
  const t=chosen?flipSign*(turn-(turn>=.5?1:0))*pi+(i===target?lean*(1-turn):0):0;
  const reverseSide=chosen&&turn>=.5;
  const brightness=1-.13*depth;
  draw.draw(reverseSide?(open>0?back:closedBack):fronts[i],x,y,w,h,a,t,null,brightness,opacity);
  if(reverseSide&&open>0){
   const fh=h*368/1536;
   draw.draw(flaps[open>.5?1:0],x,y-h/2+fh/2,w,fh,0,t,open*pi,1,1)
  }
 }
}
function wake(){if(draw&&!raf)raf=requestAnimationFrame(frame)}
function frame(now){
 raf=0;let k=reduce.matches?1:1-Math.exp(-Math.min(34,now-last)/88);last=now;
 if(!drag){cursor+=(current-cursor)*k;pos+=(index-pos)*k;phase+=(step-phase)*k}
 let moving=Math.abs(current-cursor)+Math.abs(index-pos)+Math.abs(step-phase)>.001;
 if(!moving&&!drag){pos=index;phase=step;cursor=current}
 const animating=cue(now);
 try{render()}catch(error){console.warn('Film graphics fallback',error);draw=renderer(true);try{render()}catch{}}
 showObjects();if((moving&&!drag)||animating)wake()
}
let historyArmed=false;
function savePosition(){
 if(!filmId||!ready81)return;
 session81.setItem('position',JSON.stringify({step,index,current,mode:overview.open?mode:'Detail'}));
}
function armHistory(){
 if(!filmId||step!==5||historyArmed)return;
 try{
  if(history.state?.filmDetail===filmId){historyArmed=true;return}
  history.pushState({filmDetail:filmId},'');historyArmed=true
 }catch{}
}
if(filmId){
 window.addEventListener('pagehide',savePosition);
 window.addEventListener('popstate',()=>{
  historyArmed=history.state?.filmDetail===filmId;
  if(historyArmed||step!==5||!ready81)return;
  // A system edge swipe is browser navigation. Keep the shared film in place.
  if(holo?.isOpen()){$('#holoClose').click();armHistory();return}
  if(preferences.open){preferences.close();armHistory();return}
  if(photoDL?.open){photoDL.close();armHistory();return}
  if(overview.open){detail(current);return}
  if(current>0){turnPrint(-1);return}
  step=4;update();
 });
}
function update(){
 if(!packing&&index===target&&step<=1&&(previousIndex!==target||previousStep>1))rockAt=performance.now()+220;
 if(step===3&&previousStep===2&&!packing)pullAt=performance.now()+300;
 previousIndex=index;previousStep=step;
 if(step!==4){zoom=1;panX=panY=0;lastTap=null}
 document.body.classList.toggle('reading',step>=3);
 $('#zoom').hidden=step!==4;$('#zoom').textContent=zoom>1?'1×':'Zoom';
 if(motionAllowed()){syncPrefs();enableMotion()}else stopMotion();

 const viewing=step===5;
 if(viewing)armHistory();
 document.body.classList.toggle('stack',viewing);
 $('#dock').hidden=!viewing;
 navigation('Detail');
 if(!step&&gridVisited){landingY=0;eventFilter=null;gridVisited=false;threshold=null;gridScroll=0}
 if(viewing){
  const output=$('#number'),old=parseInt(output.textContent,10)-1;
  output.textContent=(current+1)+' / '+count81;
  const offsets=[-2,-1,1,2];
  document.querySelectorAll('#position i').forEach((dot,j)=>{
   const n=current+offsets[j],absent=n<0||n>=votes.length;
   dot.classList.toggle('absent',absent);
   if(!absent&&!reduce.matches&&Math.abs(old-current)===1)
    dot.animate([{transform:'translateX('+((current-old)*9)+'px) scale(.7)'},{transform:'translateX(0) scale(1)'}],{duration:240,easing:'ease-out'})
  });
  showStars()
 }
 $('#action').disabled=packing;
 $('#zoom').disabled=packing;
 $('#prev').disabled=packing||(viewing?current===0:!step&&!index);
 $('#prev').setAttribute('aria-label',viewing?'Vorheriger Abzug':step===3?'Einpacken':'Zurück');
 $('#next').setAttribute('aria-label',viewing?'Nächster Abzug':'Nächste Tüte');
 $('#pile').setAttribute('aria-label','Abzug '+(current+1)+' von '+count81);
 $('#next').hidden=step>0&&!viewing;$('#next').disabled=viewing?current===last81:index===names.length-1;
 $('#action').textContent=[index===target?'Herausziehen':'Weiterblättern','Umdrehen','Lasche öffnen','Kontaktbogen','Fotos ansehen','Zum Kontaktbogen'][step];
 $('#hint').textContent=[index===target?'Deine Tüte · Nach oben ziehen':'Nach unten blättern · '+names[index],
 'Zum Umdrehen seitlich wischen','Die Lasche nach oben ziehen','Kontaktbogen nach oben ziehen',zoom>1?'Verschieben · Doppeltipp für Übersicht':'Doppeltipp zum Zoomen · Hoch zu den Fotos',(current+1)+' / '+count81+' · '+(current===last81?'Letzter Abzug':'Seitlich blättern')][step];
 savePosition();wake()
}
function move(delta){
 if(packing)return;
 if(zoom>1){zoomTo(1);return}
 if(step)step=clamp(step+delta,0,5);
 else index=clamp(index+delta,0,names.length-1);
 update()
}
function act(){
 if(packing)return;
 if(step===5){step=4}
 else if(step||index===target)step++;
 else index=(index+1)%names.length;
 update()
}

$('#prev').onclick=()=>step===3?pack():step===5?turnPrint(-1):move(-1);$('#next').onclick=()=>step===5?turnPrint(1):move(1);$('#action').onclick=act;
function pair(){
 const [a,b]=[...touches.values()];
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
}
let wheelTravel=0,wheelTime=0;
stage.onwheel=e=>{
 if(step!==5||overview.open||preferences.open)return;
 const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?H:1);
 if(e.timeStamp-wheelTime>220||dy*wheelTravel<0)wheelTravel=0;
 wheelTime=e.timeStamp;wheelTravel+=dy;
 if(Math.abs(wheelTravel)>=menuScrollDistance){focusPhoto(wheelTravel>0);wheelTravel=0}
};
stage.onpointerdown=e=>{
 if(e.target.closest('button')||!draw||packing||e.button!==0||touches.size>=2||(drag&&step!==4))return;
 try{stage.setPointerCapture(e.pointerId)}catch{}
 touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(touches.size===2){
  pinch=pair();phase=4;drag.mode='pinch';lastTap=null;wake();return
 }
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,px:panX,py:panY}
};
stage.onpointermove=e=>{
 if(motionAllowed()&&(e.pointerType==='mouse'||performance.now()-sensorTime>800))shine(e.clientX/W,e.clientY/H);
 if(!touches.has(e.pointerId))return;
 touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pinch){
  const n=pair();zoomTo(zoom*n.d/pinch.d,pinch.x,pinch.y,n.x-pinch.x,n.y-pinch.y);pinch=n;return
 }
 if(drag?.id!==e.pointerId)return;
 let dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.mode&&Math.hypot(dx,dy)>7){
  if(step===5&&Math.abs(dx)>Math.abs(dy)){drag.mode='print';phase=5}
  else if(step===5)drag.mode='menu';
  else if((step===1||step===2)&&Math.abs(dx)>Math.abs(dy)){drag.mode='flip';flipSign=Math.sign(dx)*(step===1?1:-1)}
  else if(step>=3&&zoom===1&&Math.abs(dx)>Math.abs(dy)){drag.mode='shine';return}
  else drag.mode=!step?(index===target&&dy<0?'lift':'browse'):step===1?'return':step===4&&zoom>1?'pan':'fold';
  lastTap=null
 }
 const mode=drag.mode;
 if(mode==='print'){
  const distance=W*.95;
  if(Math.abs(dx)>menuScrollDistance)focusPhoto(true);
  drag.finish=current===last81&&dx < -Math.min(96,distance*.19);
  cursor=clamp(current-clamp(dx/distance,-1,1),0,last81)
 }
 if(mode==='browse')pos=clamp(index+clamp(dy/(width*.49),-1,1),0,names.length-1);
 if(mode==='lift')phase=clamp(-dy/(width*.6));
 if(mode==='return')phase=1-clamp(dy/(width*.6));
 if(mode==='flip')phase=clamp(step+flipSign*dx/(width*.8),1,2);
 if(mode==='fold')phase=clamp(step-dy/(step>2?Math.min(H*.4,width*.72):width*.55),Math.max(2,step-1),Math.min(5,step+1));
 if(mode==='pan'){panX=drag.px+dx;panY=drag.py+dy;boundPan()}
 wake()
};
function release(e,cancel=false){
 if(!touches.delete(e.pointerId))return;
 if(pinch){
  pinch=null;const remaining=touches.entries().next().value;
  if(!remaining){drag=null;wake();return}
  const [id,p]=remaining;drag={id,...p,px:panX,py:panY,mode:'pan'};return
 }
 if(drag?.id!==e.pointerId)return;
 const {mode,finish,y}=drag;drag=null;
 if(cancel||mode==='pan'||mode==='shine'){wake();return}
 if(mode==='menu'){
  const dy=e.clientY-y;
  if(Math.abs(dy)>=menuScrollDistance)focusPhoto(dy>0);
  return
 }
 if(mode==='print'){
  if(finish){landingY=0;openOverview();return}
  turnPrint(Math.abs(cursor-current)>.19?Math.sign(cursor-current):0);return
 }
 if(!mode){
  if(step===5){
   if(e.clientX>=W*.3&&e.clientX<=W*.7)focusPhoto(!document.body.classList.contains('focusPhoto'));
   else turnPrint(e.clientX<W*.3?-1:1);
   return
  }
  if(step!==4){act();return}
  const now=performance.now();
  if(lastTap&&now-lastTap.time<340&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<38){
   zoomTo(zoom>1?1:3,e.clientX,e.clientY);lastTap=null
  }else lastTap={x:e.clientX,y:e.clientY,time:now};
  return
 }
 if(mode==='browse')index=clamp(index+Math.sign(pos-index)*(Math.abs(pos-index)>.32?1:0),0,names.length-1);
 else if(Math.abs(phase-step)>.27)step+=Math.sign(phase-step);
 update()
}
stage.onpointerup=e=>release(e);
stage.onlostpointercapture=stage.onpointercancel=e=>release(e,true);
window.onkeydown=e=>{
 if(holo?.isOpen()||$('#motionIntro').open||$('#photoDownload').open||$('#sender').open||preferences.open||overview.open||packing||!draw||drag||e.target.tagName==='BUTTON'&&['Enter',' '].includes(e.key))return;
 if(step===5&&e.key==='Tab'){focusPhoto(false);return}
 if(step===5&&['ArrowUp','ArrowDown'].includes(e.key))focusPhoto(e.key==='ArrowDown');
 else if(step===5&&['ArrowLeft','ArrowRight'].includes(e.key))turnPrint(e.key==='ArrowLeft'?-1:1);
 else if(['ArrowLeft','Escape'].includes(e.key))move(-1);
 else if(e.key==='ArrowRight'&&!step)move(1);
 else if(['Enter',' ','ArrowUp','ArrowRight','ArrowDown'].includes(e.key))act();
 else return;
 e.preventDefault()
};
window.onresize=()=>{resize();if(overview.open)requestAnimationFrame(()=>{
 if(!overview.open)return;
 if(mode==='Grid')layoutFilm();else if(mode==='Feed')centerFeed();
 lastScroll=overview.scrollTop
})};
page.addEventListener('webglcontextlost',event=>{event.preventDefault();envelopeReleased=false;draw=renderer(true);wake()});
function activeFrame(){return frames.find(frame=>!frame.hidden&&frame.frame===current)}
function detailReady(){return step===5&&Math.abs(phase-5)<.02&&Math.abs(cursor-current)<.02&&!drag&&!packing&&!!activeFrame()}
function detailNormal(){return step===5&&mode==='Detail'&&!overview.open&&!preferences.open&&!$('#photoDownload').open&&!negativeMode&&!packing}
function syncCollector(){
 if(!holo)return;
 const visible=detailNormal()&&detailReady(),menu=!document.body.classList.contains('focusPhoto');
 $('#filmDownload').hidden=!visible||!menu;$('#filmDownload').disabled=photoSources[current]?.fullReady===false;
 holo.sync();
 if(!visible){lastHoloPhoto=null;lastHoloRating=-1;return;}
 if(lastHoloPhoto!==photoSources[current]||lastHoloRating!==votes[current]){
  lastHoloPhoto=photoSources[current];lastHoloRating=votes[current];holo.photoShown(lastHoloPhoto);
 }
}
function setNegative(on){
 negativeMode=on;document.body.classList.toggle('film-negative',on);
 $('#number').classList.toggle('is-negative',on);
 $('#number').setAttribute('aria-label',on?'Negativmodus beenden':'Bildnummer');
 syncCollector();
}
$('#number').addEventListener('pointerdown',e=>e.stopPropagation());
$('#number').addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();$('#number').click()}});
$('#number').addEventListener('click',()=>{
 if(negativeMode){setNegative(false);return}
 clearTimeout(negativeTimer);negativeTimer=setTimeout(()=>negativeTaps=0,1600);
 if(++negativeTaps===5){negativeTaps=0;setNegative(true)}
});
const photoDL=$('#photoDownload');
$('#filmDownload').onclick=()=>{
 if(photoSources[current]?.fullReady===false)return;
 const file=new File([delivery?.full[current]||photos81[current]],'Bildraum-'+String(current+1).padStart(2,'0')+'.jpg',{type:'image/jpeg'});
 const share=$('#shareJPEG');share.hidden=!navigator.canShare?.({files:[file]});
 share.onclick=async()=>{try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')notice('Foto konnte nicht geteilt werden. Nutze Herunterladen.')}};
 $('#downloadJPEG').onclick=()=>{const a=document.createElement('a');a.href=photoSources[current].url;a.download=file.name;document.body.append(a);a.click();a.remove()};
 photoDL.showModal();syncCollector();
};
photoDL.addEventListener('close',syncCollector);
holo=holoCore.mount({
 photo:()=>photoSources[current],album:()=>film.title,rating:p=>votes[Number(p?.key)],enabled:()=>true,
 normal:detailNormal,menu:()=>!document.body.classList.contains('focusPhoto'),ready:detailReady,
 source:()=>photoSources[current]?.url||'',detailImage:()=>activeFrame()?.querySelector('.detail-original.loaded')||activeFrame()?.querySelector('.detail-preview'),
 detailBase:()=>activeFrame()?.firstElementChild,ambient:()=>$('#ambient').checked,
 moment:p=>film.events.find(e=>e.frames.includes(Number(p.key)))?.title||'',metadata:p=>film.capture?.[Number(p.key)]||null,
 collection:()=>photoSources,adjacent:delta=>photoSources[current+delta],navigate:turnPrint
});
Promise.all([image('../film-labor/auftrag.jpg'),image('../film-labor/indexprint.jpg'),Promise.race([document.fonts.load('102px Hand').catch(()=>{}),new Promise(r=>setTimeout(r,2000))])]).then(async([img,print])=>{
 receipt(img);await buildPrint(img,print);art=img;fronts=names.map((_,i)=>front(img,i));back=reverse(img,print);flaps=[lid(img,false),lid(img,true)];
 closedBack=paint(1536,c=>{c.drawImage(back,0,0,1024,1536);c.shadowColor='#291812aa';c.shadowBlur=24;c.shadowOffsetY=12;c.drawImage(flaps[0],0,0,1024,368)});
 updateDock();try{draw=renderer()}catch{draw=renderer(true)}resize();$('#action').disabled=false;
 let resume=null;try{resume=JSON.parse(session81.getItem('position'))}catch{}
 if(resume&&Number.isInteger(resume.step)&&resume.step>=0&&resume.step<=5){
  step=phase=resume.step;index=pos=Number.isInteger(resume.index)?clamp(resume.index,0,names.length-1):target;
  current=cursor=Number.isInteger(resume.current)?clamp(resume.current,0,last81):0;
 }
 ready81=true;update();
 if(step===5&&['Landing','Grid','Feed'].includes(resume?.mode))openOverview(resume.mode);
 if(new URLSearchParams(location.search).has('album')&&!$('#sender').open){
  index=pos=target;step=phase=5;update();openOverview()
 }
 motionIntro();
}).catch(err=>{console.error(err);$('#hint').textContent='Laden fehlgeschlagen. Bitte neu laden.';$('#filmRetry').hidden=false;$('#filmRetry').textContent='Film erneut öffnen';$('#filmRetry').onclick=()=>location.reload()});

}

if(parent!==window){
 window.addEventListener('message',function receive(event){
  if(event.origin!==location.origin||event.source!==parent||event.data?.kind!=='film81')return;
  try{
   const {data,images}=event.data;
   if(!Array.isArray(images)||!images.length||images.length>36||!data)return;
   window.removeEventListener('message',receive);startFilm(data,images)
  }catch{document.querySelector('#hint').textContent='Film konnte nicht geöffnet werden.'}
 });
}else{
 const hint=document.querySelector('#hint'),network=document.querySelector('#filmNetwork'),retry=document.querySelector('#filmRetry');
 let running=false,started=false,delivery=null,details;const checkpoint={};
 const status=(message,loading=true)=>{network.textContent=message;network.hidden=!message;network.classList.toggle('film-loading',loading)};
 async function load(){
  if(running)return;running=true;retry.hidden=true;
  if(delivery){delivery.failed=false;delivery.onStatus?.()}
  for(let attempt=0;attempt<3;attempt++){
   const controller=new AbortController();let timer;
   const idle=()=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(),35000)};
   const progress=(loaded,total)=>{
    idle();
    if(!started)status('Film wird geladen'+(total>0?' · '+Math.min(99,Math.round(loaded/total*100))+' %':'')+' …');
   };
   try{
    idle();status(started?'Verbindung wird wiederhergestellt …':'Dein Film wird geladen …');
    if(details.version===2){
     await BildraumFilmShare.streamProgressive(details,controller.signal,{
      progress,
      preview(data,images){
       if(!started){delivery={full:Array(images.length).fill(null),failed:false};started=true;startFilm(data,images,delivery,details.id)}
       status('Fotos werden nachgeladen · '+delivery.full.filter(Boolean).length+' / '+delivery.full.length);
      },
      photo(i,blob){
       if(!delivery.full[i]){delivery.full[i]=blob;delivery.onPhoto?.(i,blob)}
       status('Fotos werden nachgeladen · '+delivery.full.filter(Boolean).length+' / '+delivery.full.length);
      }
     },checkpoint);
    }else{
     const payload=await BildraumFilmShare.download(details,controller.signal,progress);
     const {data,images}=await BildraumFilmShare.unseal(payload,details.secret);
     if(!started){started=true;startFilm(data,images,null,details.id)}
    }
    status('');running=false;return
   }catch(e){
    if(/nicht verfügbar|entschlüsselt|Ungültig|unvollständig/.test(e.message)||attempt===2){
     if(delivery){delivery.failed=true;delivery.onStatus?.()}
     status(started?'Verbindung unterbrochen. Deine Vorschauen bleiben verfügbar.':e.name==='AbortError'?'Die Verbindung ist zu langsam.':e.message||'Film konnte nicht geladen werden.',false);
     retry.hidden=false;running=false;return
    }
    status('Schwache Verbindung · neuer Versuch …');
    await new Promise(r=>setTimeout(r,1500*(attempt+1)))
   }finally{clearTimeout(timer)}
  }
 }
 retry.onclick=load;document.querySelector('#coverRetry').onclick=load;
 try{details=BildraumFilmShare.parse(location.hash);load()}catch(e){hint.textContent=e.message;status('',false)}
}
