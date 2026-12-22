// Globo in WebGL2: Paesi in rilievo, acqua che si muove, icone animate e un satellite in orbita.
// Le coordinate "vista" hanno x a destra, y in alto, z verso chi guarda; il raggio della Terra è 1.
window.Globo3D=(()=>{
const RAD=Math.PI/180,SHADOW=1536;
const VIEW=`
uniform vec4 uC;   // sin/cos longitudine, sin/cos latitudine del centro
uniform vec4 uCam; // perno, distanza, cos e sin dell'inclinazione
uniform vec4 uP;   // scala x, scala y, centro x, centro y (in clip)
vec3 turn(vec3 p){p=vec3(p.x*uC.y-p.z*uC.x,p.y,p.x*uC.x+p.z*uC.y);return vec3(p.x,p.y*uC.w-p.z*uC.z,p.y*uC.z+p.z*uC.w);}
vec3 tip(vec3 q){return vec3(q.x,q.y*uCam.z+q.z*uCam.w,-q.y*uCam.w+q.z*uCam.z);}
vec3 globe(vec2 ll){return vec3(cos(ll.y)*sin(ll.x),sin(ll.y),cos(ll.y)*cos(ll.x));}
vec4 clip(vec3 v){float w=uCam.y-v.z,n=max(.04,uCam.y-1.4),f=uCam.y+2.4;return vec4(uP.z*w+v.x*uCam.y*uP.x,uP.w*w+v.y*uCam.y*uP.y,(w*(f+n)-2.*f*n)/(f-n),w);}
`;
const LIGHT=`
uniform mat3 uL;   // assi della luce (ultima colonna: direzione)
uniform float uE;  // ampiezza dell'ombra
`;
const LAND_VS=`
layout(location=0) in vec2 aLL;layout(location=1) in vec2 aN;layout(location=2) in vec2 aI;
uniform sampler2D uTab;uniform float uLift;
${VIEW}${LIGHT}
out vec3 vV,vN,vCol,vS;out float vT,vWall,vLit;flat out float vId;
void main(){
 vec4 c=texelFetch(uTab,ivec2(int(aI.x),0),0),e=texelFetch(uTab,ivec2(int(aI.x),1),0);
 vec3 g=globe(aLL),east=vec3(cos(aLL.x),0.,-sin(aLL.x)),north=cross(g,east);
 // oltre l'orizzonte i rilievi si abbassano, così il bordo del globo resta pulito
 float h=c.a*.16*aI.y*smoothstep(-.10,.30,turn(g).z)+uLift;
 vec3 v=tip(turn(g*(1.+h))-vec3(0.,0.,uCam.x));
 vWall=dot(aN,aN)>.1?1.:0.;
 vN=tip(turn(vWall>.5?normalize(east*aN.x+north*aN.y):g));
 vV=v;vCol=c.rgb;vT=aI.y;vId=aI.x;vLit=e.r;
 vS=vec3(dot(v,uL[0])/uE,dot(v,uL[1])/uE,dot(v,uL[2])/3.);
#ifdef DEPTH
 gl_Position=vec4(vS.xy,-vS.z,1.);
#else
 gl_Position=clip(v);
#endif
}`;
const SHADE=`
uniform sampler2DShadow uSh;uniform vec3 uBg;
float shadow(vec3 s,float bias){
 if(max(abs(s.x),abs(s.y))>.98)return 1.;
 vec3 c=vec3(s.xy*.5+.5,-s.z*.5+.5-bias);float o=0.,t=1.3/${SHADOW}.;
 for(int i=0;i<9;i++)o+=texture(uSh,c+vec3(float(i%3-1)*t,float(i/3-1)*t,0.));
 return o/9.;
}`;
const LAND_FS=`
in vec3 vV,vN,vCol,vS;in float vT,vWall,vLit;flat in float vId;out vec4 o;
${LIGHT}${SHADE}uniform vec4 uCam;
void main(){
 vec3 N=normalize(vN),L=uL[2],V=normalize(vec3(0.,0.,uCam.y)-vV),H=normalize(L+V);
 float nl=dot(N,L),d=max(nl,0.),s=mix(1.,shadow(vS,.0022),smoothstep(-.02,.12,nl));
 float f=pow(1.-max(dot(N,V),0.),3.);
 vec3 c=vCol*mix(.90,1.04,smoothstep(0.,.7,d))*mix(.90,1.,s);
 if(vWall>.5){c=vCol*mix(.74,.86,d);c+=vCol*.35*smoothstep(.86,1.,vT);}
 else c+=(pow(max(dot(N,H),0.),70.)*.16+f*.16)*mix(vec3(.35),vec3(1.),vLit);
 
 o=vec4(c,1.);
}`;
const PICK_FS='in vec3 vV,vN,vCol,vS;in float vT,vWall,vLit;flat in float vId;out vec4 o;void main(){o=vec4((vId+1.)/255.,vLit,0.,1.);}';
const VOID_FS='void main(){}';
const LINE_FS='in vec3 vV,vN,vCol,vS;in float vT,vWall,vLit;flat in float vId;out vec4 o;void main(){o=vec4(mix(vCol,vec3(1.),.62),1.);}';
const SEA_VS=`layout(location=0) in vec2 aLL;${VIEW}${LIGHT}
out vec3 vV,vN,vS,vG;
void main(){vec3 g=globe(aLL),v=tip(turn(g)-vec3(0.,0.,uCam.x));vN=tip(turn(g));vV=v;vG=vec3(cos(aLL.y)*sin(aLL.x),sin(aLL.y),cos(aLL.y)*cos(aLL.x));vS=vec3(dot(v,uL[0])/uE,dot(v,uL[1])/uE,dot(v,uL[2])/3.);gl_Position=clip(v);}`;
const SEA_FS=`
in vec3 vV,vN,vS,vG;out vec4 o;
${LIGHT}${SHADE}uniform vec4 uCam;uniform vec3 uSea;uniform float uT,uFlat;
// increspature: creste sottili che si inseguono sulla superficie della sfera
float crest(vec3 p,float t){for(int i=0;i<3;i++)p+=.62*sin(p.yzx*1.35+vec3(t,t*.8,-t*.9)+float(i));float v=sin(p.x)+sin(p.y)+sin(p.z);return 1.-smoothstep(0.,.42,abs(v));}
void main(){
 if(uFlat>.5){o=vec4(0.,0.,0.,1.);return;}
 vec3 N=normalize(vN),L=uL[2],V=normalize(vec3(0.,0.,uCam.y)-vV),G=normalize(vG);
 float d=max(dot(N,L),0.),s=mix(1.,shadow(vS,.003),smoothstep(0.,.1,dot(N,L))),f=pow(1.-max(dot(N,V),0.),2.6);
 float a=crest(G*8.5,uT*.55),b=crest(G.zxy*15.+3.,uT*.8),swell=.5+.5*sin(G.y*9.+G.x*5.+sin(G.z*7.+uT*.5)*1.6-uT*.7);
 vec3 c=uSea*mix(.97,1.05,d)*mix(.95,1.,s);
 c=mix(c,uSea*.93,swell*.55);
 c=mix(c,vec3(1.),(a*.36+b*.16)*(1.-f*.7));
 c=mix(c,vec3(1.),f*.30);
 o=vec4(c,1.);
}`;
// sfondo: tinta piatta e un solo disco dietro al globo
const BACK_FS=`
uniform vec2 uRes;uniform vec3 uO;uniform vec3 uBase,uDisc;uniform float uDpr;uniform vec4 uHalo;out vec4 o;
void main(){vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr-uO.xy;o=vec4(mix(uDisc,uBase,smoothstep(-.7,.7,length(p-uHalo.xy)-uHalo.z*1.2)),1.);}`;
const PIN_VS=`layout(location=0) in vec4 aP;${VIEW}uniform float uDpr;out float vK;out float vSel;
void main(){vec3 v=tip(turn(globe(aP.xy)*aP.z)-vec3(0.,0.,uCam.x));gl_Position=clip(v);float s=abs(aP.w);vK=s>6.?1.:0.;vSel=aP.w<0.?1.:0.;gl_PointSize=s*uDpr;}`;
const PIN_FS=`in float vK,vSel;out vec4 o;
void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;
 if(vK<.5){o=vec4(vSel>.5?vec3(1.):vec3(.11,.145,.27),1.);return;}
 vec3 N=vec3(p.x,-p.y,sqrt(1.-r)),L=normalize(vec3(-.5,.65,.6));vec3 b=vSel>.5?vec3(.98,.64,.58):vec3(1.);
 vec3 c=b*(.88+.14*max(dot(N,L),0.));
 o=vec4(mix(c,vec3(.11,.145,.27),smoothstep(.62,.72,r)),1.);}`;

// icone animate dei Paesi: un punto per icona, con la figura presa da un atlante disegnato a mano
const MARK_VS=`layout(location=0) in vec4 aP;layout(location=1) in vec3 aQ;${VIEW}uniform float uDpr;flat out vec3 vQ;
void main(){vec3 v=tip(turn(globe(aP.xy)*aP.z)-vec3(0.,0.,uCam.x));gl_Position=clip(v);vQ=aQ;gl_PointSize=max(aP.w*uDpr,1.);}`;
const MARK_FS=`flat in vec3 vQ;uniform sampler2D uAt;out vec4 o;
void main(){vec2 p=gl_PointCoord-.5;float c=cos(vQ.z),s=sin(vQ.z);p=mat2(c,-s,s,c)*p;p.x/=vQ.y;if(max(abs(p.x),abs(p.y))>.499)discard;o=texture(uAt,vec2((vQ.x+p.x+.5)/6.,p.y+.5));if(o.a<.02)discard;}`;
const SOLID_VS=`layout(location=0) in vec3 aV;layout(location=1) in vec3 aC;${VIEW}out vec3 vC;void main(){vC=aC;gl_Position=clip(aV);}`;
const SOLID_FS='in vec3 vC;out vec4 o;void main(){o=vec4(vC,1.);}';
let sheet=null;
function atlas(colors){
 if(sheet)return sheet;
 const c=document.createElement('canvas');c.width=768;c.height=128;const g=c.getContext('2d');g.lineCap=g.lineJoin='round';
 const S=[
  ()=>{g.beginPath();g.moveTo(46,96);g.lineTo(46,34);g.stroke();g.beginPath();g.moveTo(46,36);g.bezierCurveTo(60,26,72,46,90,36);g.lineTo(90,66);g.bezierCurveTo(72,76,60,56,46,66);g.closePath();g.fill();g.stroke()},
  ()=>{g.beginPath();g.arc(70,64,24,.75,5.53);g.stroke();g.beginPath();g.moveTo(36,56);g.lineTo(70,56);g.moveTo(36,72);g.lineTo(68,72);g.stroke()},
  ()=>{g.beginPath();g.moveTo(40,86);g.bezierCurveTo(30,46,60,34,92,34);g.bezierCurveTo(94,70,76,96,40,86);g.fill();g.strokeStyle='#fff';g.lineWidth=6;g.beginPath();g.moveTo(46,82);g.lineTo(74,54);g.stroke()},
  ()=>{g.beginPath();g.moveTo(64,32);g.lineTo(64,94);g.moveTo(48,94);g.lineTo(80,94);g.moveTo(36,42);g.lineTo(92,42);g.stroke();[36,92].forEach(x=>{g.beginPath();g.arc(x,62,15,0,Math.PI);g.closePath();g.fill()})},
  ()=>{g.beginPath();g.arc(64,64,32,0,7);g.stroke();g.beginPath();for(let i=0;i<5;i++)g.lineTo(64+13*Math.sin(i*1.2566),64-13*Math.cos(i*1.2566));g.closePath();g.fill();for(let i=0;i<5;i++){g.beginPath();g.moveTo(64+13*Math.sin(i*1.2566),64-13*Math.cos(i*1.2566));g.lineTo(64+31*Math.sin(i*1.2566),64-31*Math.cos(i*1.2566));g.stroke()}},
  ()=>{g.beginPath();for(let i=0;i<10;i++){const r=i%2?16:36;g.lineTo(64+r*Math.sin(i*.6283),64-r*Math.cos(i*.6283))}g.closePath();g.fill();g.stroke()}
 ];
 S.forEach((f,i)=>{g.save();g.translate(i*128,0);g.fillStyle='#fff';g.beginPath();g.arc(64,64,60,0,7);g.fill();g.fillStyle=g.strokeStyle=colors[i];g.lineWidth=8;f();g.restore()});
 return sheet=c;
}

/* ---- geometria: contorni -> facce superiori, pareti, linee ---- */
function rings(f){
 const out=[];let cur=null;
 const proj=Geo.geoEquirectangular().scale(1).translate([0,0]).precision(0);
 Geo.geoPath(proj,{moveTo(x,y){cur=[[x,-y]];out.push(cur)},lineTo(x,y){const l=cur[cur.length-1];if(Math.hypot(l[0]-x,l[1]+y)>1e-6)cur.push([x,-y])},closePath(){const a=cur[0],b=cur[cur.length-1];if(cur.length>1&&Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6)cur.pop()},arc(){}})(f);
 return out.filter(r=>r.length>2);
}
const area=r=>{let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j][0]-r[i][0])*(r[j][1]+r[i][1]);return a/2};
const inside=(p,r)=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if((r[i][1]>p[1])!==(r[j][1]>p[1])&&p[0]<(r[j][0]-r[i][0])*(p[1]-r[i][1])/(r[j][1]-r[i][1])+r[i][0])c=!c;return c};
function mesh(shapes){
 const tri=[],wall=[],line=[],MAX=6*RAD;
 // la distanza conta quanto è curva la superficie: verso i poli i gradi di longitudine sono corti
 const len=(a,b)=>Math.hypot((a[0]-b[0])*Math.max(.25,Math.cos((a[1]+b[1])/2)),a[1]-b[1]);
 const mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 shapes.forEach((f,id)=>{
  const put=p=>tri.push(p[0],p[1],0,0,id,1);
  const cut=(a,b,c,n)=>{
   const x=len(a,b),y=len(b,c),z=len(c,a),m=Math.max(x,y,z);
   if(m<MAX||n>9){put(a);put(b);put(c);return}
   if(m===x){const q=mid(a,b);cut(a,q,c,n+1);cut(q,b,c,n+1)}else if(m===y){const q=mid(b,c);cut(a,b,q,n+1);cut(a,q,c,n+1)}else{const q=mid(c,a);cut(a,b,q,n+1);cut(q,b,c,n+1)}
  };
  const all=rings(f).map(r=>({r,a:area(r)})).sort((a,b)=>Math.abs(b.a)-Math.abs(a.a)),polys=[];
  all.forEach(o=>{const host=polys.find(p=>Math.sign(p.a)!==Math.sign(o.a)&&inside(o.r[0],p.r));if(host)host.h.push(o);else polys.push({...o,h:[]})});
  polys.forEach(p=>{
   const flat=[],holes=[];p.r.forEach(q=>flat.push(...q));p.h.forEach(h=>{holes.push(flat.length/2);h.r.forEach(q=>flat.push(...q))});
   const ix=Geo.earcut(flat,holes);for(let i=0;i<ix.length;i+=3){const v=j=>[flat[ix[i+j]*2],flat[ix[i+j]*2+1]];cut(v(0),v(1),v(2),0)}
   [p,...p.h].forEach((o,k)=>{
    const sign=(o.a>0?1:-1)*(k?-1:1);
    o.r.forEach((a,i)=>{
     const b=o.r[(i+1)%o.r.length];
     if(Math.abs(Math.abs(a[0])-Math.PI)<1e-4&&Math.abs(a[0]-b[0])<1e-4||Math.abs(a[1])>1.5&&Math.abs(b[1])>1.5)return; // taglio dell'antimeridiano: nessuna parete
     const go=(a,b,n)=>{
      if(len(a,b)>MAX&&n<9){const q=mid(a,b);go(a,q,n+1);go(q,b,n+1);return}
      const cs=Math.cos((a[1]+b[1])/2);let nx=(b[1]-a[1]),ny=-(b[0]-a[0])*cs;const l=Math.hypot(nx,ny)||1;nx*=sign/l;ny*=sign/l;
      [[a,0],[b,0],[b,1],[a,0],[b,1],[a,1]].forEach(([p,t])=>wall.push(p[0],p[1],nx,ny,id,t));
      line.push(a[0],a[1],0,0,id,1,b[0],b[1],0,0,id,1);
     };go(a,b,0);
    });
   });
  });
 });
 return {tri,wall,line};
}
function sphere(){const o=[],A=96,B=48;for(let i=0;i<A;i++)for(let j=0;j<B;j++){const x=k=>k/A*2*Math.PI-Math.PI,y=k=>k/B*Math.PI-Math.PI/2;o.push(x(i),y(j),x(i+1),y(j),x(i+1),y(j+1),x(i),y(j),x(i+1),y(j+1),x(i),y(j+1))}return o}

function make(cv,shapes,colors){
 const gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
 if(!gl)return null;
 const data=mesh(shapes),geo=new Float32Array([].concat(data.tri,data.wall,data.line)),nT=data.tri.length/6,nW=data.wall.length/6,nL=data.line.length/6,sea=new Float32Array(sphere());
 const N=shapes.length,tab=new Uint8Array(N*2*4),hgt=new Float32Array(N),col=new Float32Array(N*3);
 let r={};
 function init(){
  r={};
  r.land=GLK.program(gl,LAND_VS,LAND_FS);r.depth=GLK.program(gl,'#define DEPTH\n'+LAND_VS,VOID_FS);r.pick=GLK.program(gl,LAND_VS,PICK_FS);r.line=GLK.program(gl,LAND_VS,LINE_FS);
  r.sea=GLK.program(gl,SEA_VS,SEA_FS);r.back=GLK.program(gl,GLK.QUAD,BACK_FS);r.pin=GLK.program(gl,PIN_VS,PIN_FS);r.mark=GLK.program(gl,MARK_VS,MARK_FS);r.solid=GLK.program(gl,SOLID_VS,SOLID_FS);
  const vao=(arr,attrs,stride,use)=>{const v=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(v);gl.bindBuffer(gl.ARRAY_BUFFER,b);if(arr)gl.bufferData(gl.ARRAY_BUFFER,arr,use||gl.STATIC_DRAW);attrs.forEach(([n,o],i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,o*4)});return {v,b}};
  r.gLand=vao(geo,[[2,0],[2,2],[2,4]],6);r.gSea=vao(sea,[[2,0]],2);r.gPin=vao(null,[[4,0]],4);r.gMark=vao(null,[[4,0],[3,4]],7);r.gSolid=vao(null,[[3,0],[3,3]],6);r.gNone=gl.createVertexArray();
  r.at=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,r.at);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas(colors));gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.generateMipmap(gl.TEXTURE_2D);[[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]].forEach(([k,v])=>gl.texParameteri(gl.TEXTURE_2D,k,v));
  gl.bindVertexArray(null);
  r.tab=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,r.tab);[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER].forEach(k=>gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST));
  r.sh=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,r.sh);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,SHADOW,SHADOW);
  [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]].forEach(([k,v])=>gl.texParameteri(gl.TEXTURE_2D,k,v));
  r.fsh=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,r.fsh);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,r.sh,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  r.fpk=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,r.fpk);
  const c=gl.createRenderbuffer(),z=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,c);gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,37,37);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,c);
  gl.bindRenderbuffer(gl.RENDERBUFFER,z);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,37,37);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,z);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 init();
 let lost=false;
 cv.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
 cv.addEventListener('webglcontextrestored',()=>{lost=false;init()});

 const L=[-.52,.62,.59],ln=Math.hypot(...L);L.forEach((v,i)=>L[i]=v/ln);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)};
 const U=unit(cross([0,1,0],L)),W=cross(L,U),axes=new Float32Array([...U,...W,...L]);
 // più ci si avvicina, più la camera si abbassa verso l'orizzonte
 function camera(G){
  const s=Math.max(0,Math.min(1,Math.log(G.k/1.1)/Math.log(4.2/1.1))),e=s*s*(3-2*s),t=e*36*RAD,D=3.6+(1.25-3.6)*e,lo=-G.lam*RAD,la=-G.phi*RAD;
  return {C:[Math.sin(lo),Math.cos(lo),Math.sin(la),Math.cos(la)],cam:[e,D,Math.cos(t),Math.sin(t)],s:G.r*G.k*.955};
 }
 function toView(m,ll,h=1){const x=ll[0]*RAD,y=ll[1]*RAD,p=[Math.cos(y)*Math.sin(x),Math.sin(y),Math.cos(y)*Math.cos(x)].map(v=>v*h);return tip(m,turn(m,p))}
 const turn=({C},p)=>{const x=p[0]*C[1]-p[2]*C[0],z=p[0]*C[0]+p[2]*C[1];return [x,p[1]*C[3]-z*C[2],p[1]*C[2]+z*C[3]]};
 const tip=({cam},q)=>{const z=q[2]-cam[0];return [q[0],q[1]*cam[2]+z*cam[3],-q[1]*cam[3]+z*cam[2]]};
 const toScreen=(G,m,v)=>{const w=m.cam[1]-v[2];return [G.cx+v[0]*m.cam[1]*m.s/w,G.cy-v[1]*m.cam[1]*m.s/w]};
 function view(p,G,m){
  gl.useProgram(p.p);const u=p.u;gl.uniform4fv(u.uC,m.C);gl.uniform4fv(u.uCam,m.cam);gl.uniform4f(u.uP,2*m.s/G.w,2*m.s/G.h,G.cx/G.w*2-1,1-G.cy/G.h*2);
  if(u.uL)gl.uniformMatrix3fv(u.uL,false,axes);if(u.uE)gl.uniform1f(u.uE,m.E);if(u.uTab)gl.uniform1i(u.uTab,0);if(u.uSh)gl.uniform1i(u.uSh,1);if(u.uLift)gl.uniform1f(u.uLift,0);if(u.uBg&&m.bg)gl.uniform3fv(u.uBg,m.bg);
 }
 const land=()=>{gl.bindVertexArray(r.gLand.v);gl.drawArrays(gl.TRIANGLES,0,nT+nW)};
 // colori e altezze scivolano verso il nuovo valore: i Paesi salgono e scendono
 let first=true;
 function table(state,dt){
  let moving=false;const a=first?1:1-Math.exp(-dt/130);
  for(let i=0;i<N;i++){const t=state(i);
   const dh=t.h-hgt[i];hgt[i]+=dh*a;if(Math.abs(dh)>.0006)moving=true;
   for(let j=0;j<3;j++){col[i*3+j]+=(t.c[j]-col[i*3+j])*a;tab[i*4+j]=Math.round(col[i*3+j])}
   tab[i*4+3]=Math.round(Math.min(1,hgt[i]/.16)*255);tab[(N+i)*4]=t.lit?255:0;
  }
  first=false;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,r.tab);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,N,2,0,gl.RGBA,gl.UNSIGNED_BYTE,tab);
  return moving;
 }
 // satellite: orbita inclinata, fissa rispetto alla Terra
 const ORB=1.17,INC=.5;
 const orbit=a=>[ORB*Math.cos(a),ORB*Math.sin(INC)*Math.sin(a),ORB*Math.cos(INC)*Math.sin(a)];
 const fade=G=>Math.max(0,Math.min(1,(2-G.k)/.6));
 function satellite(G,t){
  const m=camera(G),v=tip(m,turn(m,orbit(t*.32))),c=tip(m,[0,0,0]),D=m.cam[1],d=[v[0],v[1],v[2]-D],l=Math.hypot(...d),u=d.map(x=>x/l),o=[-c[0],-c[1],D-c[2]],b=u[0]*o[0]+u[1]*o[1]+u[2]*o[2],q=b*b-(o[0]*o[0]+o[1]*o[1]+o[2]*o[2]-1);
  const [x,y]=toScreen(G,m,v);return {x,y,on:fade(G)>.5&&!(q>0&&-b-Math.sqrt(q)<l)};
 }
 function solid(m,t,f){
  const a=t*.32,P=orbit(a),n=unit(P),e=orbit(a+.01),T=unit(e.map((x,i)=>x-P[i])),Q=cross(n,T),w=.5*Math.sin(t*.6),X=T.map((x,i)=>x*Math.cos(w)+Q[i]*Math.sin(w)),Y=Q.map((x,i)=>x*Math.cos(w)-T[i]*Math.sin(w)),out=[];
  const put=(p,k)=>{const v=tip(m,turn(m,P.map((c,i)=>c+f*(X[i]*p[0]+Y[i]*p[1]+n[i]*p[2]))));out.push(v[0],v[1],v[2],k[0],k[1],k[2])};
  const box=(c,h,k)=>[[0,1,2],[1,2,0],[2,0,1]].forEach(([i,j,l])=>[-1,1].forEach(s=>{const N=[0,0,0];N[i]=s;const wn=tip({cam:[0,0,m.cam[2],m.cam[3]]},turn(m,[0,1,2].map(z=>X[z]*N[0]+Y[z]*N[1]+n[z]*N[2]))),g=.82+.2*Math.max(0,wn[0]*L[0]+wn[1]*L[1]+wn[2]*L[2]),K=k.map(v=>v*g);
   [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]].forEach(([p,q])=>{const v=[...c];v[i]+=s*h[i];v[j]+=p*h[j];v[l]+=q*h[l];put(v,K)})}));
  box([0,0,0],[.030,.024,.030],[1,1,1]);box([0,0,-.040],[.014,.014,.012],[.98,.72,.42]);box([0,0,0],[.005,.150,.005],[.45,.5,.65]);
  [-1,1].forEach(s=>[0,1,2].forEach(j=>box([0,s*(.056+j*.036),0],[.034,.0155,.003],[.30,.39,.72])));
  return out;
 }
 function draw(G,look,state,pins,t,dt,marks=[]){
  if(lost)return false;
  const m=camera(G),moving=table(state,dt),f=c=>c.map(v=>v/255);m.bg=f(look.bg);m.E=Math.max(.3,Math.min(1.25,2.3/G.k));
  gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,r.fsh);gl.viewport(0,0,SHADOW,SHADOW);gl.clear(gl.DEPTH_BUFFER_BIT);view(r.depth,G,m);land();
  gl.bindTexture(gl.TEXTURE_2D,r.sh);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cv.width,cv.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  // sfondo
  gl.disable(gl.DEPTH_TEST);gl.useProgram(r.back.p);let u=r.back.u;
  const c=tip(m,[0,0,0]),dc=Math.hypot(c[0],c[1],m.cam[1]-c[2]),hc=toScreen(G,m,c),hr=m.cam[1]*m.s/Math.sqrt(Math.max(.05,dc*dc-1));
  gl.uniform2f(u.uRes,G.w,G.h);gl.uniform1f(u.uDpr,cv.height/G.h);gl.uniform3f(u.uO,G.cx,G.cy,0);gl.uniform3fv(u.uBase,m.bg);gl.uniform3fv(u.uDisc,f(look.disc));gl.uniform4f(u.uHalo,hc[0]-G.cx,hc[1]-G.cy,hr,0);
  gl.bindVertexArray(r.gNone);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
  // mare, terre, confini
  view(r.sea,G,m);gl.uniform1f(r.sea.u.uT,t);gl.uniform1f(r.sea.u.uFlat,0);gl.uniform3fv(r.sea.u.uSea,f(look.sea));gl.bindVertexArray(r.gSea.v);gl.drawArrays(gl.TRIANGLES,0,sea.length/2);
  view(r.land,G,m);land();
  view(r.line,G,m);gl.uniform1f(r.line.u.uLift,.0006);gl.bindVertexArray(r.gLand.v);gl.drawArrays(gl.LINES,nT+nW,nL);
  if(pins.length){
   const a=[];pins.forEach(p=>{const x=p.ll[0]*RAD,y=p.ll[1]*RAD,b=1+p.base,q=p.sel?.05:.034;for(let j=0;j<14;j++)a.push(x,y,b+q*j/14,3);a.push(x,y,b+q,p.sel?-26:18)});
   view(r.pin,G,m);gl.uniform1f(r.pin.u.uDpr,cv.height/G.h);gl.bindVertexArray(r.gPin.v);gl.bindBuffer(gl.ARRAY_BUFFER,r.gPin.b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.DYNAMIC_DRAW);gl.drawArrays(gl.POINTS,0,a.length/4);
  }
  const fd=fade(G);
  if(fd>0){
   const a=[];for(let j=1;j<46;j++){const p=orbit(t*.32-j*.028),y=Math.asin(p[1]/ORB),x=Math.atan2(p[0],p[2]);a.push(x,y,ORB,-Math.max(.8,3.4-j*.06)*fd)}
   view(r.pin,G,m);gl.uniform1f(r.pin.u.uDpr,cv.height/G.h);gl.bindVertexArray(r.gPin.v);gl.bindBuffer(gl.ARRAY_BUFFER,r.gPin.b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.DYNAMIC_DRAW);gl.drawArrays(gl.POINTS,0,a.length/4);
   const b=solid(m,t,fd);view(r.solid,G,m);gl.bindVertexArray(r.gSolid.v);gl.bindBuffer(gl.ARRAY_BUFFER,r.gSolid.b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(b),gl.DYNAMIC_DRAW);gl.drawArrays(gl.TRIANGLES,0,b.length/6);
  }
  if(marks.length){
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
   gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,r.at);view(r.mark,G,m);gl.uniform1i(r.mark.u.uAt,2);gl.uniform1f(r.mark.u.uDpr,cv.height/G.h);
   gl.bindVertexArray(r.gMark.v);gl.bindBuffer(gl.ARRAY_BUFFER,r.gMark.b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(marks.flatMap(k=>[k.ll[0]*RAD,k.ll[1]*RAD,k.h,k.size,k.icon,k.flat,k.rot])),gl.DYNAMIC_DRAW);gl.drawArrays(gl.POINTS,0,marks.length);
   gl.depthMask(true);gl.disable(gl.BLEND);
  }
  gl.bindVertexArray(null);
  return moving;
 }
 // chi c'è sotto il dito: si ridisegnano 37x37 punti con il numero del Paese al posto del colore
 function pick(G,x,y){
  if(lost)return null;
  const m=camera(G),S=37,px=new Uint8Array(S*S*4);m.E=1;
  gl.bindFramebuffer(gl.FRAMEBUFFER,r.fpk);gl.viewport(Math.round(18-x),Math.round(18-(G.h-y)),Math.round(G.w),Math.round(G.h));
  gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,r.sh);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,r.tab);
  view(r.sea,G,m);gl.uniform1f(r.sea.u.uFlat,1);gl.bindVertexArray(r.gSea.v);gl.drawArrays(gl.TRIANGLES,0,sea.length/2);
  view(r.pick,G,m);land();
  gl.readPixels(0,0,S,S,gl.RGBA,gl.UNSIGNED_BYTE,px);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);
  const at=(i,j)=>{const o=(j*S+i)*4;return {id:px[o]-1,lit:px[o+1]>127,on:px[o+3]>0}},c=at(18,18);
  if(c.id>=0&&c.lit)return {id:c.id,on:true};
  let best=null,bd=c.id>=0?8:16;for(let j=0;j<S;j++)for(let i=0;i<S;i++){const q=at(i,j),d=Math.hypot(i-18,j-18);if(q.lit&&q.id>=0&&d<bd){bd=d;best=q.id}}
  return {id:best!=null?best:c.id>=0?c.id:null,on:c.on};
 }
 const seen=(G,ll,h=1.03)=>{const m=camera(G),v=toView(m,ll,h),n=toView(m,ll,h+.01).map((a,i)=>a-v[i]);return n[0]*-v[0]+n[1]*-v[1]+n[2]*(m.cam[1]-v[2])>0?toScreen(G,m,v):null};
 // quanti pixel si sposta la superficie al centro per ogni radiante
 const pace=G=>{const m=camera(G);return m.s*m.cam[1]/(m.cam[1]-(1-m.cam[0]))};
 return {draw,pick,seen,pace,satellite,stats:{tri:nT/3,wall:nW/3}};
}
return {make,atlas};
})();
