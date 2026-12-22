// Scena del feed in WebGL2: onde di carta, foto in rilievo che si inclina, scia di movimento.
// Un solo contesto disegna tutte le notizie visibili; ogni notizia ha una sua tela 2D.
window.Scena=(()=>{
const FS=`
uniform vec2 uRes,uOrg;uniform float uDpr;uniform vec2 uO;uniform float uS;uniform vec3 uCol[3];uniform float uN,uPh,uT;uniform vec2 uTilt,uV;uniform int uKind;uniform sampler2D uTex;uniform float uAsp,uHas,uIn;
out vec4 o;
${GLK.WAVE}
const vec2 Lg=vec2(-.6,-.8);
float ring(int j,vec2 p){float f=float(j),r=342.-f*51.3,th=atan(p.y,p.x);return wave(r,th-uT*(j%2==0?.05:-.05),uN,r*.085,uPh+f*.55+uT*.1)-length(p);}
// sagoma della foto, in frazioni del lato: positivo = dentro
float form(vec2 q){
 float th=atan(q.y,q.x),l=length(q);
 if(uKind==1){vec2 a=vec2(abs(q.x),q.y);float body=min(.47-a.x,.48-q.y);return q.y<0.?.47-l:min(body,.06-length(max(a-vec2(.41,.42),0.)));}
 if(uKind==0)return .462+.036*sin(th*10.)-l;
 if(uKind==2)return .45+.048*sin(th*6.+.5)-l;
 if(uKind==3)return .47+.022*sin(th*18.)-l;
 return .44+.058*sin(th*4.+.8)-l;
}
vec3 paper(int j){return j==0||j==4?uCol[1]:j==2?uCol[2]:uCol[0];}
vec3 scene(vec2 p){
 vec3 c=uCol[0];
 for(int j=0;j<5;j++){
  vec2 q=p-uTilt*float(j+1)*9.;
  float d=ring(j,q),s=ring(j,q+Lg*14.);
  c*=1.-.32*smoothstep(-26.,6.,s)*step(d,0.);
  float e=dot(normalize(q+1e-3),Lg);
  vec3 k=paper(j)*(1.+.05*e);k+=smoothstep(4.5,0.,d)*.22*e;
  c=mix(c,k,smoothstep(-.7,.7,d));
 }
 // la foto è una lastra spessa: si inclina e mostra il fianco
 float S=uS*mix(.72,1.,uIn);
 vec2 q=p-uTilt*34.;q/=1.-dot(q,uTilt)/S*1.15;q/=vec2(1.-.35*uTilt.x*uTilt.x,1.-.35*uTilt.y*uTilt.y);
 float a=(1.-uIn)*.9;q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;
 vec2 ex=vec2(.75,1.)-uTilt*3.2;
 c*=1.-.45*smoothstep(-34.,18.,form((q-ex*26.)/S)*S);
 float side=-9.;float dep=0.;
 for(int j=1;j<=8;j++){float d=form((q-ex*float(j)*1.7)/S)*S;if(d>side){side=d;dep=float(j)/8.;}}
 vec3 wall=uCol[1]*mix(.62,.34,dep);
 c=mix(c,wall,smoothstep(-.7,.7,side));
 float d=form(q/S)*S;
 vec2 uv=q/S/1.1-uTilt*.05;
 uv*=uAsp>1.?vec2(1./uAsp,1.):vec2(1.,uAsp);
 vec3 f=mix(vec3(.06),texture(uTex,uv+.5).rgb,uHas);
 float e=dot(normalize(q+1e-3),Lg);
 f+=smoothstep(7.,0.,d)*(.10+.38*e);
 float sw=dot(q/S,vec2(.8,.6))+uTilt.x*1.6-uTilt.y*1.2;
 f+=.20*exp(-pow((sw+.34)*5.5,2.))+.10*exp(-pow((sw+.02)*16.,2.));
 return mix(c,f,smoothstep(-.7,.7,d));
}
float hash(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
 vec2 p=vec2(gl_FragCoord.x-uOrg.x,uRes.y*uDpr-(gl_FragCoord.y-uOrg.y))/uDpr-uO;
 float v=length(uV);
 if(v<1.5){o=vec4(scene(p),1.);return;}
 // otturatore aperto lungo la direzione del movimento, con una leggera separazione dei colori
 vec3 c=vec3(0.),w=vec3(0.);float h=hash(gl_FragCoord.xy);
 for(int i=0;i<12;i++){
  float t=(float(i)+h)/12.,g=1.-.55*abs(t*2.-1.);
  vec3 k=g*(1.+.55*vec3(1.-2.*t,0.,2.*t-1.));
  c+=k*scene(p+uV*(t-.5));w+=k;
 }
 o=vec4(c/w,1.);
}`;
function make(){
 const cv=document.createElement('canvas');cv.width=cv.height=4;
 const gl=cv.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
 if(!gl)return null;
 let prog,vao,lost=false,gen=0;
 const init=()=>{prog=GLK.program(gl,GLK.QUAD,FS);vao=gl.createVertexArray();gen++};init();
 cv.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
 cv.addEventListener('webglcontextrestored',()=>{lost=false;init()});
 // foto e disegni diventano texture solo quando servono; se ne tengono poche in memoria
 const live=[];
 function texture(s){
  if(s.tex&&s.gen===gen)return s.tex;
  if(!s.img||!s.img.complete||!s.img.naturalWidth)return null;
  // copia quadrata a 1024: basta per lo schermo e pesa poco
  const c=document.createElement('canvas'),w=s.img.naturalWidth,h=s.img.naturalHeight,m=Math.min(w,h);c.width=c.height=768;c.getContext('2d').drawImage(s.img,(w-m)/2,(h-m)/2,m,m,0,0,768,768);
  const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
  [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]].forEach(([k,v])=>gl.texParameteri(gl.TEXTURE_2D,k,v));
  s.tex=t;s.gen=gen;live.push(s);if(live.length>6){const o=live.shift();gl.deleteTexture(o.tex);o.tex=null}
  return t;
 }
 function draw(s,o){
  if(lost)return false;
  const W=Math.round(s.w*o.dpr),H=Math.round(s.h*o.dpr);if(!W||!H)return false;
  if(cv.width<W||cv.height<H){cv.width=Math.max(cv.width,W);cv.height=Math.max(cv.height,H)}
  if(s.cv.width!==W||s.cv.height!==H){s.cv.width=W;s.cv.height=H}
  gl.activeTexture(gl.TEXTURE0);const t=texture(s);gl.bindTexture(gl.TEXTURE_2D,t);
  gl.viewport(0,cv.height-H,W,H);gl.enable(gl.SCISSOR_TEST);gl.scissor(0,cv.height-H,W,H);
  gl.useProgram(prog.p);const u=prog.u;
  gl.uniform2f(u.uRes,s.w,H/o.dpr);gl.uniform2f(u.uOrg,0,cv.height-H);gl.uniform1f(u.uDpr,o.dpr);gl.uniform2f(u.uO,s.cx,s.cy);gl.uniform1f(u.uS,s.size);
  gl.uniform3fv(u.uCol,s.col);gl.uniform1f(u.uN,5+s.i%3);gl.uniform1f(u.uPh,s.i);gl.uniform1f(u.uT,o.t);gl.uniform2f(u.uTilt,o.tx,o.ty);gl.uniform2f(u.uV,o.vx||0,o.vy);gl.uniform1i(u.uKind,s.kind);gl.uniform1i(u.uTex,0);gl.uniform1f(u.uAsp,1);gl.uniform1f(u.uHas,t?1:0);gl.uniform1f(u.uIn,o.in);
  gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,3);
  s.cx2=s.cx2||s.cv.getContext('2d',{alpha:false});s.cx2.drawImage(cv,0,0,W,H,0,0,W,H);
  return !!t;
 }
 return {draw};
}
return {make};
})();
