// Aiuti WebGL2 condivisi dal globo e dal feed.
window.GLK=(()=>{
 function program(gl,vs,fs){
  const p=gl.createProgram();
  [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]].forEach(([t,src])=>{const s=gl.createShader(t);gl.shaderSource(s,'#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DShadow;\n'+src);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)&&!gl.isContextLost())throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s)});
  gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw Error(gl.getProgramInfoLog(p));
  const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)||0;
  for(let i=0;i<n;i++){const k=gl.getActiveUniform(p,i).name;u[k.replace('[0]','')]=gl.getUniformLocation(p,k)}
  return {p,u};
 }
 // foglio di carta ondulato: raggio del bordo all'angolo th
 const WAVE='float wave(float r,float th,float n,float a,float ph){return r+a*sin(th*n+ph);}\n';
 const QUAD='void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,.9999,1.);}';
 return {program,WAVE,QUAD};
})();
