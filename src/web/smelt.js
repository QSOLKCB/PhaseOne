// Copyright 2026 QSOL-IMC. Apache-2.0.
import * as T from 'three';

export function liquid(clock){
 return new T.ShaderMaterial({
  uniforms:{clock},
  vertexShader:`
  varying vec3 point;
  void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    point=p.xyz;
    gl_Position=projectionMatrix*viewMatrix*p;
  }`,
  fragmentShader:`
  uniform float clock;
  varying vec3 point;
  float hash(vec2 p){
    vec3 f=fract(p.xyx*vec3(.1031,.1137,.0973));
    f+=dot(f,f.yzx+33.33);
    return fract((f.x+f.y)*f.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
  }
  void main(){
    vec2 uv=point.xz+vec2(0.,clock*.63);
    float flow=noise(uv*1.3+noise(uv*2.+clock*.4));
    float slag=noise(uv*vec2(4.,1.7)+flow*3.)*.62+flow*.38;
    slag+=.12*noise(uv*26.);
    vec3 c=mix(vec3(.105,.019,.009),vec3(2.4,.13,.004),smoothstep(.3,.52,slag));
    c+=vec3(2.8,1.1,.05)*smoothstep(.56,.88,slag);
    c+=vec3(1.5,.39,.018)*(1.-smoothstep(.0,.029,abs(slag-.47)));
    gl_FragColor=vec4(c,1.);
  }`
 });
}

// Integrate in world metres along the camera ray, up to the first opaque
// surface. The travelling light shares its origin and axis with the shadow pass.
export function haze(renderer,scene,camera,light,clock){
 const hdr=renderer.extensions.has('EXT_color_buffer_float');
 const buffer=new T.WebGLRenderTarget(1,1,{
   type:hdr?T.HalfFloatType:T.UnsignedByteType,
   depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
 });
 const u={clock,base:{value:buffer.texture},depthMap:{value:buffer.depthTexture},
  inverseP:{value:camera.projectionMatrixInverse},pose:{value:camera.matrixWorld},
  lamp:{value:light.position},axis:{value:new T.Vector3()},
  texel:{value:new T.Vector2()},hot:{value:new T.Vector3()}};
 const post=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
 post.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
   uniforms:u,depthTest:false,depthWrite:false,
   vertexShader:`
    varying vec2 st;
    void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
   `,
   fragmentShader:`
    uniform sampler2D base,depthMap;
    uniform mat4 inverseP,pose;
    uniform vec3 lamp,axis,hot;
    uniform vec2 texel;
    uniform float clock;
    varying vec2 st;
    void main(){
      vec4 view=inverseP*vec4(st*2.-1.,texture2D(depthMap,st).r*2.-1.,1.);
      vec3 ray=mat3(pose)*(view.xyz/view.w);
      float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      float stride=min(length(ray),29.)/18.;
      vec3 advance=normalize(ray)*stride;
      vec3 p=pose[3].xyz+advance*jitter;
      vec2 scatter=vec2(0.);
      for(int i=0;i<18;i++){
        vec3 d=p-lamp;
        float h=dot(d,axis);
        float r2=dot(d,d)-h*h;
        float cone=1.-smoothstep(.014,.42,r2/max(.01,h*h));
        float dust=.72+.28*sin(p.x*2.4+p.y+clock*.7+sin(3.*p.z+clock*.35));
        scatter.x+=cone*max(0.,1.-abs(h-3.)*.139)*dust;
        vec3 heat=p-hot;
        scatter.y+=max(0.,1.-dot(heat,heat)*.046)*dust;
        p+=advance;
      }
      vec3 col=texture2D(base,st).rgb;
      vec3 bleed=vec3(0.);
      for(int i=0;i<12;i++){
        float a=float(i)*2.4;
        vec2 off=vec2(sin(a),cos(a))*(2.+float(i)*1.36);
        bleed+=max(vec3(0.),texture2D(base,st+texel*off).rgb-.78);
      }
      col+=min(bleed*.024,vec3(.88,.66,.4));
      col+=stride*(vec3(.023,.049,.066)*scatter.x+vec3(.14,.028,.003)*scatter.y);
      col*=1.08-.32*dot(st-.5,st-.5);
      col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
      gl_FragColor=vec4(clamp(col,0.,1.),1.);
      #include <colorspace_fragment>
    }`
 })));
 return (w,h,hot)=>{
   buffer.setSize(w,h);u.texel.value.set(1/w,1/h);
   u.axis.value.subVectors(light.target.position,light.position).normalize();
   u.hot.value.copy(hot);
   renderer.setRenderTarget(buffer);renderer.clear();renderer.render(scene,camera);
   renderer.setRenderTarget(null);renderer.clear();renderer.render(post,ortho);
 };
}
