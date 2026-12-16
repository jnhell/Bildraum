'use strict';
const $=s=>document.querySelector(s), stage=$('main'), dialog=$('dialog');
const names=['Schmidt','Fischer','Weber','Sommer','Hoffmann','Klein'], target=3;
const numbers=['5870 33','6341 77','6129 04','6086 66','5963 29','6140 12'];
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const page=document.createElement('canvas');
stage.append(page);
function image(url){const img=new Image();img.src=url;return img.decode().then(()=>img)}
function paint(h,draw){
 const c=document.createElement('canvas');c.width=1024;c.height=h;
 const ctx=c.getContext('2d');draw(ctx);return c
}
function front(img,i){
 return paint(1536,c=>{
  c.drawImage(img,0,0,1024,1536);
  c.fillStyle='#24201e';c.font='68px monospace';c.fillText(numbers[i],654,133);
  if(i!==target){c.drawImage(img,660,82,290,64,726,1452,194,44);c.font='40px monospace';c.fillText(numbers[i],746,1484)}
  c.fillStyle=['#202451','#2e437a','#26376b'][i%3];
  c.font='65px Hand,cursive';c.fillText((15+i)+'.08.98',706,598,240);
  c.translate(160,460);c.rotate([-.028,.013,-.012,-.018,.017,-.02][i]);
  c.transform(1,0,(i%3-1)*.15,1,0,0);c.font='102px Hand,cursive';c.fillText(names[i],0,0,792);
 })
}
function paper(c,h){
 c.fillStyle='#ecd8ba';c.fillRect(0,0,1024,h);
 let pix=c.getImageData(0,0,1024,h),d=pix.data;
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
  c.save();c.beginPath();c.rect(0,0,1024,238);c.clip();c.shadowColor='#220e04ad';c.shadowBlur=22;
  for(let i=8;i>=0;i--){c.fillStyle=i%2?'#bbb1a7':'#fff';c.fillRect(52-i*2,62+i*6,910,610);c.shadowBlur=0}
  c.save();c.translate(55,59);c.rotate(-.015);
  // Only the header and first row are visible inside the pocket.
  c.drawImage(print,103,71,1320,250,0,0,910,192);
  c.restore();
  c.restore();c.shadowColor='#351802ac';c.shadowBlur=18;c.shadowOffsetY=-10;
  c.fillStyle='#ebd9c0';c.fillRect(0,237,1024,44);c.shadowBlur=0;c.shadowOffsetY=0;
  c.drawImage(img,22,203,954,135,32,297,960,135);
  c.fillStyle='#ac2b21';c.font='bold italic 49px sans-serif';c.fillText('Nachbestellung von Bildern',49,521);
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
  c.fillStyle='#b92821';c.fillRect(0,0,1024,368);c.drawImage(img,0,0,1024,165,0,0,1024,165);
  c.fillStyle='#291e17';c.font='64px monospace';c.fillText(numbers[target],654,130);
  c.drawImage(img,26,206,966,127,23,190,978,132)
 })
}
// Tessellated paper, perspective and a hinged flap. Draw from back to front.
function renderer(){
 const gl=page.getContext('webgl',{alpha:true,antialias:true});
 if(!gl){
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
 uniform sampler2D tex;uniform float opacity,shadowLine;
 void main(){
  vec2 d=min(st,1.-st);
  if(length(max(vec2(.012)-d,0.))>.012)discard;
  vec3 c=texture2D(tex,st).rgb; c*=1.-.33*exp(-abs(shadowLine-st.y)*26.);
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
 const loc=name=>gl.getUniformLocation(program,name),rect=loc('rect'),rot=loc('rot'),screen=loc('screen'),opacity=loc('opacity'),shadow=loc('shadowLine');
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
   gl.uniform1f(shadow,src===back?.24*Math.max(0,Math.cos((phase-2)*Math.PI)):src===fronts[index]&&index>0?(.53+.98*clamp(phase)):1.5);gl.uniform1f(opacity,alpha);gl.drawArrays(gl.TRIANGLES,0,data.length/2)
  }
 }
}
let W,H,width,draw,fronts,back,flaps,art,index=0,step=0,pos=0,phase=0,drag=null,raf=0,last=0;
const pi=Math.PI,reduce=matchMedia('(prefers-reduced-motion: reduce)');
function resize(){
 W=stage.clientWidth;H=stage.clientHeight;width=Math.min(W*.83,(H-(H<501?105:178))*.62,520);
 width=Math.max(width,85);
 let ratio=Math.min(2,devicePixelRatio);
 page.width=W*ratio;page.height=H*ratio;page.style.width=W+'px';page.style.height=H+'px';wake()
}
function render(){
 draw.begin();
 let lift=clamp(phase),turn=clamp(phase-1),open=clamp(phase-2),cx=W/2,cy=H/2-14;
 for(let i=names.length-1;i>=0;i--){
  const d=i-pos,behind=clamp(d,0,4),past=clamp(-d,0,3),chosen=i===index;
  const opacity=chosen?1:(1-lift)*clamp(3.2-past);
  if(opacity<.002)continue;
  const emphasis=chosen?lift:0,depth=behind+past;
  const w=width*(.86+.14*emphasis-.047*behind)*(chosen?1-.19*open:1),h=w*1.5;
  let x=cx+Math.sin(i*4+1)*width*.054*(1-emphasis)+past*width*.05;
  let y=cy+width*(.055*(1-emphasis)-.121*behind+.68*Math.min(1,past)+.19*Math.max(0,past-1)+.105*open*(chosen?1:0));
  if(!chosen)y+=lift*H*(d<0?1:-1);
  const a=(Math.sin(i*2.7+.3)*.095+.035+past*.08)*(1-emphasis);
  let t=chosen?turn*pi:0;
  if(t>pi/2)t-=pi;
  const reverseSide=chosen&&turn>=.5;
  const brightness=1-.13*depth;
  draw.draw(reverseSide?back:fronts[i],x,y,w,h,a,t,null,brightness,opacity);
  if(reverseSide){
   const fh=h*368/1536;
   draw.draw(flaps[open>.5?1:0],x,y-h/2+fh/2,w,fh,0,t,open*pi,1,1)
  }
 }
}
function wake(){if(draw&&!raf)raf=requestAnimationFrame(frame)}
function frame(now){
 raf=0;let k=reduce.matches?1:1-Math.exp(-Math.min(34,now-last)/88);last=now;
 if(!drag){pos+=(index-pos)*k;phase+=(step-phase)*k}
 let moving=Math.abs(index-pos)+Math.abs(step-phase)>.001;
 if(!moving&&!drag){pos=index;phase=step}
 render();if(moving&&!drag)wake()
}
function update(){
 $('#edit').textContent=names[target]+'　✎';
 $('#prev').disabled=!step&&!index;
 $('#next').hidden=step>0;$('#next').disabled=index===names.length-1;
 $('#action').textContent=[index===target?'Herausziehen':'Weiterblättern','Umdrehen','Lasche öffnen','Zurück ins Fach'][step];
 $('#hint').textContent=[index===target?'Deine Tüte · Nach oben ziehen':'Nach unten blättern · '+names[index],
 'Zum Umdrehen seitlich wischen','Die Lasche nach oben ziehen','Erster Blick · Lasche nach unten schließen'][step];
 wake()
}
function move(delta){
 if(step)step=clamp(step+delta,0,3);
 else index=clamp(index+delta,0,names.length-1);
 update()
}
function act(){
 if(step===3){step=0}
 else if(step||index===target)step++;
 else index=(index+1)%names.length;
 update()
}
$('#prev').onclick=()=>move(-1);$('#next').onclick=()=>move(1);$('#action').onclick=act;
$('#edit').disabled=true;
$('#edit').onclick=()=>{$('#who').value=names[target];dialog.returnValue='';dialog.showModal();$('#who').select()};
dialog.onclose=()=>{
 if(dialog.returnValue!=='save'||!$('#who').value.trim())return;
 names[target]=$('#who').value.trim();
 draw.forget(fronts[target]);fronts[target]=front(art,target);
 step=index=0;update()
};
stage.onpointerdown=e=>{
 if(!draw||drag||e.button!==0)return;
 stage.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x:e.clientX,y:e.clientY}
};
stage.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return;
 let dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!drag.mode&&Math.hypot(dx,dy)>7){
  drag.mode=!step?(index===target&&dy<0?'lift':'browse'):step===1?(Math.abs(dx)>Math.abs(dy)?'flip':'return'):'fold'
 }
 const mode=drag.mode;
 if(mode==='browse')pos=clamp(index+clamp(dy/(width*.49),-1,1),0,names.length-1);
 if(mode==='lift')phase=clamp(-dy/(width*.6));
 if(mode==='return')phase=1-clamp(dy/(width*.6));
 if(mode==='flip')phase=1+clamp(Math.abs(dx)/(width*.8));
 if(mode==='fold')phase=clamp(step-dy/(width*.55),2,3);
 wake()
};
stage.onpointerup=e=>{
 if(drag?.id!==e.pointerId)return;
 const mode=drag.mode;drag=null;
 if(!mode){act();return}
 if(mode==='browse')index=clamp(index+Math.sign(pos-index)*(Math.abs(pos-index)>.32?1:0),0,names.length-1);
 else if(Math.abs(phase-step)>.32)step+=Math.sign(phase-step);
 update()
};
stage.onlostpointercapture=stage.onpointercancel=e=>{if(drag?.id===e.pointerId){drag=null;wake()}};
window.onkeydown=e=>{
 if(!draw||dialog.open||drag||e.target.tagName==='BUTTON'&&['Enter',' '].includes(e.key))return;
 if(['ArrowLeft','Escape'].includes(e.key))move(-1);
 else if(e.key==='ArrowRight'&&!step)move(1);
 else if(['Enter',' ','ArrowUp','ArrowRight','ArrowDown'].includes(e.key))act();
 else return;
 e.preventDefault()
};
window.onresize=resize;
page.addEventListener('webglcontextrestored',()=>{draw=renderer();wake()});
Promise.all([image('auftrag.jpg'),image('indexprint.jpg'),document.fonts.load('102px Hand').catch(()=>{})]).then(([img,print])=>{
 art=img;fronts=names.map((_,i)=>front(img,i));back=reverse(img,print);flaps=[lid(img,false),lid(img,true)];
 draw=renderer();resize();$('#edit').disabled=false;$('#action').disabled=false;update()
}).catch(err=>{console.error(err);$('#hint').textContent='Laden fehlgeschlagen. Bitte neu laden.'});
