// Three Shadertoy fractals by Kali, ray-marched for two eyes.  NOT OURS: each is credited on the start page and here.
//   "Fractal Cartoon" (former "DE edge detection") by Kali, Shadertoy, CC BY-NC-SA 3.0; the rainbow is after mu6k's Nyan Cat code
//       (https://www.shadertoy.com/view/4dXGWH).  The cat itself is left out: it needs a Shadertoy texture we do not have.
//   "Generators Redux" by Kali, Shadertoy, CC BY-NC-SA 3.0.
//   "Ancient Temple" by Kali, Shadertoy, CC BY-NC-SA 3.0.
// Changes for the headset, the same in all three: the camera and ray come from each eye's own matrices (main.js gives uFrom, uRot,
// uInvProj); everything drawn from the screen position (vignette, scan lines, noise, the opening zoom, the sun and rainbow from dir.xy
// in screen space) is dropped or computed from the world direction, so that both eyes agree.  The step counts and the shadow kind are
// the quality levels.  Each scene also gives the shader's own camera path in JS (camera()), so the head can be added to it.

export const QUALITIES = { fast: { title: 'Fast' }, balanced: { title: 'Balanced' }, sharp: { title: 'Sharp' } };

// ---------------------------------------------------------------- shared stages
const HEAD = `#version 300 es
precision highp float; precision highp int;
`;
export const VERT = HEAD + `// one triangle over the whole viewport
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }
`;
// the march: each point of the target is one point of the eye's view, inside the NDC rectangle uRect; inside uHole it is not marched (the sharp centre covers it)
const MAIN = `
void main() {
    vec2 q = (gl_FragCoord.xy - uPort.xy) / uPort.zw, ndc = mix(uRect.xy, uRect.zw, q);
    if (all(greaterThan(ndc, uHole.xy)) && all(lessThan(ndc, uHole.zw))) { fragColor = vec4(0., 0., 0., 1.); return; }
    vec4 nv = uInvProj * vec4(ndc, -1., 1.);
    vec3 dir = normalize(uRot * (nv.xyz / nv.w));
    fragColor = vec4(shade(uFrom, dir), 1.);
}
`;
const UNIFORMS = `uniform float iTime; uniform mat4 uInvProj; uniform mat3 uRot; uniform vec3 uFrom; uniform vec4 uRect; uniform vec4 uPort; uniform vec4 uHole;
out vec4 fragColor;
`;
// the picture up to the eye: the coarse whole view, the sharp centre over it with a soft seam
export const BLIT = HEAD + `uniform sampler2D uBaseTex; uniform sampler2D uInsetTex; uniform vec4 uPort; uniform vec4 uBase; uniform vec4 uInset; uniform vec4 uRectI; uniform vec4 uClampB; uniform vec4 uClampI; uniform float uUse; uniform float uFlash;
out vec4 o;
void main() {
    vec2 q = (gl_FragCoord.xy - uPort.xy) / uPort.zw, ndc = q * 2. - 1.;
    vec3 c = texture(uBaseTex, clamp(mix(uBase.xy, uBase.zw, q), uClampB.xy, uClampB.zw)).rgb;
    if (uUse > .5) {
        vec2 r = (ndc - uRectI.xy) / (uRectI.zw - uRectI.xy);
        float e = min(min(r.x, r.y), min(1. - r.x, 1. - r.y));
        if (e > 0.) c = mix(c, texture(uInsetTex, clamp(mix(uInset.xy, uInset.zw, r), uClampI.xy, uClampI.zw)).rgb, smoothstep(0., .08, e));
    }
    c = mix(c, vec3(1.), uFlash * smoothstep(.72, .97, max(abs(ndc.x), abs(ndc.y))));   // the shot was taken: a white flash of the edge
    o = vec4(c, 1.);
}
`;

// ---------------------------------------------------------------- camera helpers (row-major 3x3, acting on column vectors, in the shader's own axes: x right, y up, z forward)
const mul3 = (a, b) => a.map((r, i) => [0, 1, 2].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
// GLSL "v.xz *= mat2(c,s,-s,c)" is x' = c x + s z, z' = -s x + c z; the same pattern for .yz and .xy
const rotXZ = a => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const rotYZ = a => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, s], [0, -s, c]]; };
const rotXY = a => { const c = Math.cos(a), s = Math.sin(a); return [[c, s, 0], [-s, c, 0], [0, 0, 1]]; };
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

// ================================================================ Fractal Cartoon
const CARTOON = (q) => HEAD + UNIFORMS + `
// "Fractal Cartoon" - former "DE edge detection" by Kali (Shadertoy), CC BY-NC-SA 3.0.  No lights and no AO, only colour by normals and dark edges.
// Rainbow after the Nyan Cat code by mu6k (https://www.shadertoy.com/view/4dXGWH); the cat is left out (it needs a texture we do not have).
#define RAY_STEPS ${q.steps}
#define BRIGHTNESS 1.2
#define GAMMA 1.4
#define SATURATION .65
#define SUNSIZE 6.     // the original reads the sound (iChannel0) for it: 7 - level * 5; a constant here
#define detail .001
#define t iTime*.5
float det=0.0;
mat2 rot(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
vec4 formula(vec4 p) {
    p.xz = abs(p.xz+1.)-abs(p.xz-1.)-p.xz;
    p.y-=.25;
    p.xy*=rot(radians(35.));
    p=p*2./clamp(dot(p.xyz,p.xyz),.2,1.);
    return p;
}
float de(vec3 pos) {
    pos.y+=sin(pos.z-t*6.)*.15; // waves
    vec3 tpos=pos;
    tpos.z=abs(3.-mod(tpos.z,6.));
    vec4 p=vec4(tpos,1.);
    for (int i=0; i<4; i++) {p=formula(p);}
    float fr=(length(max(vec2(0.),p.yz-1.5))-1.)/p.w;
    float ro=max(abs(pos.x+1.)-.3,pos.y-.35);
          ro=max(ro,-max(abs(pos.x+1.)-.1,pos.y-.5));
    pos.z=abs(.25-mod(pos.z,.5));
          ro=max(ro,-max(abs(pos.z)-.2,pos.y-.3));
          ro=max(ro,-max(abs(pos.z)-.01,-pos.y+.32));
    return min(fr,ro);
}
float edge=0.;
vec3 normal(vec3 p) {
    vec3 e = vec3(0.0,det*5.,0.0);
    float d1=de(p-e.yxx),d2=de(p+e.yxx);
    float d3=de(p-e.xyx),d4=de(p+e.xyx);
    float d5=de(p-e.xxy),d6=de(p+e.xxy);
    float d=de(p);
    edge=abs(d-0.5*(d2+d1))+abs(d-0.5*(d4+d3))+abs(d-0.5*(d6+d5));
    edge=min(1.,pow(edge,.55)*15.);
    return normalize(vec3(d1-d2,d3-d4,d5-d6));
}
vec4 rainbow(vec2 p) {
    float s = sin(p.x*7.0+t*70.0)*0.08;
    p.y+=s;
    p.y*=1.1;
    vec4 c;
    if (p.x>0.0) c=vec4(0,0,0,0); else
    if (0.0/6.0<p.y&&p.y<1.0/6.0) c= vec4(255,43,14,255)/255.0; else
    if (1.0/6.0<p.y&&p.y<2.0/6.0) c= vec4(255,168,6,255)/255.0; else
    if (2.0/6.0<p.y&&p.y<3.0/6.0) c= vec4(255,244,0,255)/255.0; else
    if (3.0/6.0<p.y&&p.y<4.0/6.0) c= vec4(51,234,5,255)/255.0; else
    if (4.0/6.0<p.y&&p.y<5.0/6.0) c= vec4(8,163,255,255)/255.0; else
    if (5.0/6.0<p.y&&p.y<6.0/6.0) c= vec4(122,85,255,255)/255.0; else
    if (abs(p.y)-.05<0.0001) c=vec4(0.,0.,0.,1.); else
    if (abs(p.y-1.)-.05<0.0001) c=vec4(0.,0.,0.,1.); else
        c=vec4(0,0,0,0);
    c.a*=.8-min(.8,abs(p.x*.08));
    c.xyz=mix(c.xyz,vec3(length(c.xyz)),.15);
    return c;
}
// dir is the WORLD direction here (as in the original, after move()): the sun and the rainbow sit in the sky, the same for both eyes
vec3 shade(vec3 from, vec3 dir) {
    edge=0.;
    vec3 p=from, norm;
    float d=100.;
    float totdist=0.;
    for (int i=0; i<RAY_STEPS; i++) {
        if (d>det && totdist<25.0) {
            p=from+totdist*dir;
            d=de(p);
            det=detail*exp(.13*totdist);
            totdist+=d;
        }
    }
    vec3 col=vec3(0.);
    if (totdist<=25.) {             // the original takes the normal of the sky too, and throws it away
        p-=(det-d)*dir;
        norm=normal(p);
        col=(1.-abs(norm))*max(0.,1.-edge*.8);
    }
    totdist=clamp(totdist,0.,26.);
    dir.y-=.02;
    float an=atan(dir.x,dir.y)+iTime*1.5;
    float s=pow(clamp(1.0-length(dir.xy)*SUNSIZE-abs(.2-mod(an,.4)),0.,1.),.1);
    float sb=pow(clamp(1.0-length(dir.xy)*(SUNSIZE-.2)-abs(.2-mod(an,.4)),0.,1.),.1);
    float sg=pow(clamp(1.0-length(dir.xy)*(SUNSIZE-4.5)-.5*abs(.2-mod(an,.4)),0.,1.),3.);
    float y=mix(.45,1.2,pow(smoothstep(0.,1.,.75-dir.y),2.))*(1.-sb*.5);
    vec3 backg=vec3(0.5,0.,1.)*((1.-s)*(1.-sg)*y+(1.-sb)*sg*vec3(1.,.8,0.15)*3.);
         backg+=vec3(1.,.9,.1)*s;
         backg=max(backg,sg*vec3(1.,.9,.5));
    col=mix(vec3(1.,.9,.3),col,exp(-.004*totdist*totdist));
    if (totdist>25.) col=backg;
    col=pow(col,vec3(GAMMA))*BRIGHTNESS;
    col=mix(vec3(length(col)),col,SATURATION);
    col*=vec3(1.,.9,.85);
    dir.yx*=rot(dir.x);
    vec2 ncatpos=(dir.xy+vec2(-3.+mod(-t,6.),-.27));
    vec4 rain=rainbow(ncatpos*10.+vec2(.8,.5));
    if (totdist>8.) col=mix(col,max(vec3(.2),rain.xyz),rain.a*.9);
    return col;
}
` + MAIN;
const cartoonPath = ti => { ti *= 1.5; return [Math.sin(ti) * .5, (1 - Math.sin(ti * 2)) * .5 * .5, -ti * 5 * .5]; };
// move(): roll into the turns, pitch, then yaw; "calm" keeps the yaw only
function cartoonCamera(time, calm) {
  const t = time * .5, go = cartoonPath(t), adv = cartoonPath(t + .7), a = norm(adv.map((x, i) => x - go[i]));
  const roll = (adv[0] - go[0]) * Math.min(1, Math.abs(adv[2] - go[2])) * Math.sign(adv[2] - go[2]) * .7;
  const yaw = rotXZ(Math.atan2(a[0], a[2])), C = calm ? yaw : mul3(yaw, mul3(rotYZ(a[1] * 1.7), rotXY(roll)));
  return { from: [-1 + go[0], .7 + go[1], go[2]], C };
}

// ================================================================ Generators Redux
const GENERATORS = (q) => HEAD + UNIFORMS + `
// "Generators Redux" by Kali (Shadertoy), CC BY-NC-SA 3.0.  Same fractal as "Ancient Temple" + rotations, improved shading
// (better coloring, AO and shadows), some lighting effects, and a path for the camera following a liquid metal ball.
// The ball is taken out at the owner's word (25.12.2026): its traced sphere, glow, reflection pass and shadow.
#define RAY_STEPS ${q.steps}
#define MAX_DIST ${q.far.toFixed(2)}
#define HARD_SHADOWS ${q.hard ? 1 : 0}
#define SHADOW_STEPS 50
#define SOFT_TO ${q.soft}
#define AO_TO ${q.ao}
#define NORMAL4 ${q.normal4 ? 1 : 0}
#define LIGHT_COLOR vec3(.85,.9,1.)
#define AMBIENT_COLOR vec3(.8,.83,1.)
#define FLOOR_COLOR vec3(1.,.7,.9)
#define ENERGY_COLOR vec3(1.,.7,.4)
#define BRIGHTNESS .9
#define GAMMA 1.3
#define SATURATION .85
#define detail .00005
#define t iTime*.25
const vec3 lightdir=normalize(vec3(0.5,-0.3,-1.));
const vec3 origin=vec3(0.,3.11,0.);
vec3 energy=vec3(0.01);
float det=0.0;
vec2 de(vec3 pos) {
    float hid=0.;
    vec3 tpos=pos;
    tpos.xz=abs(.5-mod(tpos.xz,1.));
    vec4 p=vec4(tpos,1.);
    for (int i=0; i<7; i++) {
        p.xyz = abs(p.xyz)-vec3(-0.02,1.98,-0.02);
        p=p*2.0/clamp(dot(p.xyz,p.xyz),.4,1.)-vec4(0.5,1.,0.4,0.);
        p.xz*=mat2(-0.416,-0.91,0.91,-0.416);
    }
    float fl=pos.y-3.013;
    float fr=(length(max(abs(p.xyz)-vec3(0.1,5.0,0.1),vec3(0.0)))-0.05)/p.w;
    float d=min(fl,fr);
    d=min(d,-pos.y+3.95);
    if (abs(d-fl)<.001) hid=1.;
    return vec2(d,hid);
}
vec3 normal(vec3 p) {
#if NORMAL4
    vec2 k = vec2(1.,-1.)*det;
    return normalize(k.xyy*de(p+k.xyy).x + k.yyx*de(p+k.yyx).x + k.yxy*de(p+k.yxy).x + k.xxx*de(p+k.xxx).x);
#else
    vec3 e = vec3(0.0,det,0.0);
    return normalize(vec3(de(p+e.yxx).x-de(p-e.yxx).x, de(p+e.xyx).x-de(p-e.xyx).x, de(p+e.xxy).x-de(p-e.xxy).x));
#endif
}
float shadow(vec3 pos, vec3 sdir) {
    float sh=1.0;
    float totdist =2.0*det;
    float dist=10.;
    for (int steps=0; steps<SHADOW_STEPS; steps++) {
        if (totdist<.6 && dist>detail) {
            vec3 p = pos - totdist * sdir;
            dist = de(p).x;
            sh = min( sh, max(50.*dist/totdist,0.0) );
            totdist += max(.01,dist);
        }
    }
    return clamp(sh,0.1,1.0);
}
// the original's AO; its first sample (aoi=0, at the surface itself) adds next to nothing and is skipped
float calcAO( const vec3 pos, const vec3 nor, const int n ) {
    float aodet=detail*40.;
    float totao = 0.0;
    float sca = 14.0*.7;
    for( int aoi=1; aoi<n; aoi++ ) {
        float hr = aodet*float(aoi*aoi);
        vec3 aopos =  nor * hr + pos;
        float dd = de( aopos ).x;
        totao += -(dd-hr)*sca;
        sca *= 0.7;
    }
    return clamp( 1.0 - 5.0*totao, 0., 1.0 );
}
float _texture(vec3 p) {
    p=abs(.5-fract(p*10.));
    vec3 c=vec3(3.);
    float es, l=es=0.;
    for (int i = 0; i < 10; i++) {
        p = abs(p + c) - abs(p - c) - p;
        p/= clamp(dot(p, p), .0, 1.);
        p = p* -1.5 + c;
        if ( mod(float(i), 2.) < 1. ) {
            float pl = l;
            l = length(p);
            es+= exp(-1. / abs(l - pl));
        }
    }
    return es;
}
vec3 light(in vec3 p, in vec3 dir, in vec3 n, in float hid) {
#if HARD_SHADOWS
    float sh=shadow(p, lightdir);
#else
    float sh=calcAO(p,-2.5*lightdir,SOFT_TO);   // AO used as very soft shadows
#endif
    float ao=calcAO(p,n,AO_TO);
    float diff=max(0.,dot(lightdir,-n))*sh;
    float y=3.35-p.y;
    vec3 amb=max(.5,dot(dir,-n))*.5*AMBIENT_COLOR;
    if (hid<.5) {
        amb+=max(0.2,dot(vec3(0.,1.,0.),-n))*FLOOR_COLOR*pow(max(0.,.2-abs(3.-p.y))/.2,1.5)*2.;
        amb+=energy*pow(max(0.,.4-abs(y))/.4,2.)*max(0.2,dot(vec3(0.,-sign(y),0.),-n))*2.;
    }
    vec3 r = reflect(lightdir,n);
    float spec=pow(max(0.,dot(dir,-r))*sh,10.);
    vec3 col;
    float energysource=pow(max(0.,.04-abs(y))/.04,4.)*2.;
    {
        float k=_texture(p)*.23+.2;
        k=min(k,1.5-energysource);
        col=mix(vec3(k,k*k,k*k*k),vec3(k),.3);
        if (abs(hid-1.)<.001) col*=FLOOR_COLOR*1.3;
    }
    col=col*(amb+diff*LIGHT_COLOR)+spec*LIGHT_COLOR;
    if (hid<.5) col=max(col,energy*2.*energysource);
    col*=min(1.,ao+length(energy)*.5*max(0.,.1-abs(y))/.1);
    return col;
}
vec3 raymarch(in vec3 from, in vec3 dir) {
    float ey=mod(t*.5,1.);
    float glow,eglow,totdist=glow=eglow=0.;
    vec2 d=vec2(1.,0.);
    vec3 p=from, col=vec3(0.);
    for (int i=0; i<RAY_STEPS; i++) {
        if (d.x>det && totdist<MAX_DIST) {
            p=from+totdist*dir;
            d=de(p);
            det=detail*(1.+totdist*60.);
            totdist+=d.x;
            energy=ENERGY_COLOR*(1.5+sin(iTime*20.+p.z*10.))*.25;
            if(d.x<0.015)glow+=max(0.,.015-d.x)*exp(-totdist);
            if (d.y<.5 && d.x<0.03){
                float glw=min(abs(3.35-p.y-ey),abs(3.35-p.y+ey));
                eglow+=max(0.,.03-d.x)/.03*(pow(max(0.,.05-glw)/.05,5.)+pow(max(0.,.15-abs(3.35-p.y))/.15,8.))*1.5;
            }
        }
    }
    float l=pow(max(0.,dot(normalize(-dir.xz),normalize(lightdir.xz))),2.);
    l*=max(0.2,dot(-dir,lightdir));
    vec3 backg=.5*(1.2-l)+LIGHT_COLOR*l*.7;
    backg*=AMBIENT_COLOR;
    if (d.x<=det) {
        vec3 norm=normal(p-abs(d.x-det)*dir);
        col=light(p-abs(d.x-det)*dir, dir, norm, d.y)*exp(-.2*totdist*totdist);
        col = mix(col, backg, 1.0-exp(-1.*pow(totdist,1.5)));
    } else {
        col=backg;
    }
    vec3 lglow=LIGHT_COLOR*pow(l,30.)*.5;
    col+=glow*(backg+lglow)*1.3;
    col+=pow(eglow,2.)*energy*.015;
    col+=lglow*min(1.,totdist*totdist*.3);
    return col;
}
vec3 shade(vec3 from, vec3 dir) {
    vec3 color=raymarch(from,dir);
    color=clamp(color,vec3(.0),vec3(1.));
    color=pow(color,vec3(GAMMA))*BRIGHTNESS;
    return mix(vec3(length(color)),color,SATURATION);
}
` + MAIN;
const genPath = ti => [Math.sin(ti) * .5, (.3 - Math.sin(ti * .632) * .3) * .5, Math.cos(ti * .5) * .5];
// move(): pitch by the path's climb, then yaw; "calm" keeps the yaw only
function genCamera(time, calm) {
  const t = time * .25, go = genPath(t), a = norm(genPath(t + .7).map((x, i) => x - go[i])), yaw = rotXZ(Math.atan2(a[0], a[2]));
  return { from: [go[0], 3.11 + go[1], go[2]], C: calm ? yaw : mul3(yaw, rotYZ(a[1] * 1.7)) };
}

// ================================================================ Ancient Temple
const TEMPLE = (q) => HEAD + UNIFORMS + `
// "Ancient Temple" by Kali (Shadertoy), CC BY-NC-SA 3.0.  The rolling rock is taken out at the owner's word (25.12.2026).
#define RAY_STEPS ${q.steps}
#define SHADOW_STEPS ${q.shadow}
#define AO_TO ${q.ao}
const int Iterations=14;
const float detail=.00002;
const float Scale=2.;
const vec3 lightdir=normalize(vec3(0.,-0.3,-1.));
float det=0.;
float hitfloor;
float de(vec3 pos) {
    hitfloor=0.;
    vec3 p=pos;
    p.xz=abs(.5-mod(pos.xz,1.))+.01;
    float DEfactor=1.;
    for (int i=0; i<Iterations; i++) {
        p = abs(p)-vec3(0.,2.,0.);
        float r2 = dot(p, p);
        float sc=Scale/clamp(r2,0.4,1.);
        p*=sc;
        DEfactor*=sc;
        p = p - vec3(0.5,1.,0.5);
    }
    float fl=pos.y-3.013;
    float d=min(fl,length(p)/DEfactor-.0005);
    d=min(d,-pos.y+3.9);
    if (abs(d-fl)<.0001) hitfloor=1.;
    return d;
}
vec3 normal(vec3 p) {
    vec3 e = vec3(0.0,det,0.0);
    return normalize(vec3(de(p+e.yxx)-de(p-e.yxx), de(p+e.xyx)-de(p-e.xyx), de(p+e.xxy)-de(p-e.xxy)));
}
float shadow(vec3 pos, vec3 sdir) {
    float totalDist =2.0*det, sh=1.;
    for (int steps=0; steps<SHADOW_STEPS; steps++) {
        if (totalDist<1.) {
            vec3 p = pos - totalDist * sdir;
            float dist = de(p)*1.5;
            if (dist < detail)  sh=0.;
            totalDist += max(0.05,dist);
        }
    }
    return max(0.,sh);
}
float calcAO( const vec3 pos, const vec3 nor ) {
    float aodet=detail*80.;
    float totao = 0.0;
    float sca = 10.0;
    for( int aoi=0; aoi<AO_TO; aoi++ ) {
        float hr = aodet + aodet*float(aoi*aoi);
        vec3 aopos =  nor * hr + pos;
        float dd = de( aopos );
        totao += -(dd-hr)*sca;
        sca *= 0.75;
    }
    return clamp( 1.0 - 5.0*totao, 0.0, 1.0 );
}
float kset(vec3 p) {
    p=abs(.5-fract(p*20.));
    float es, l=es=0.;
    for (int i=0;i<13;i++) {
        float pl=l;
        l=length(p);
        p=abs(p)/dot(p,p)-.5;
        es+=exp(-1./abs(l-pl));
    }
    return es;
}
vec3 light(in vec3 p, in vec3 dir) {
    float hf=hitfloor;
    vec3 n=normal(p);
    float sh=clamp(shadow(p, lightdir)+hf,.4,1.);
    float ao=calcAO(p,n);
    float diff=max(0.,dot(lightdir,-n))*sh*1.3;
    float amb=max(0.2,dot(dir,-n))*.4;
    vec3 r = reflect(lightdir,n);
    float spec=pow(max(0.,dot(dir,-r))*sh,10.)*(.5+ao*.5);
    float k=kset(p)*.18;
    vec3 col=mix(vec3(k*1.1,k*k*1.3,k*k*k),vec3(k),.45)*2.;
    col=col*ao*(amb*vec3(.9,.85,1.)+diff*vec3(1.,.9,.9))+spec*vec3(1,.9,.5)*.7;
    return col;
}
vec3 raymarch(in vec3 from, in vec3 dir) {
    float glow,d=1., totdist=glow=0.;
    vec3 p=from, col=vec3(0.);
    for (int i=0; i<RAY_STEPS; i++) {
        if (d>det && totdist<3.5) {
            p=from+totdist*dir;
            d=de(p);
            det=detail*(1.+totdist*55.);
            totdist+=d;
            glow+=max(0.,.02-d)*exp(-totdist);
        }
    }
    float l=pow(max(0.,dot(normalize(-dir),normalize(lightdir))),10.);
    vec3 backg=vec3(.8,.85,1.)*.25*(2.-l)+vec3(1.,.9,.65)*l*.4;
    float hf=hitfloor;
    if (d<det) {
        col=light(p-det*dir*1.5, dir);
        if (hf>0.5) col*=vec3(1.,.85,.8)*.6;
        col*=min(1.2,.5+totdist*totdist*1.5);
        col = mix(col, backg, 1.0-exp(-1.3*pow(totdist,1.3)));
    } else {
        col=backg;
    }
    col+=glow*vec3(1.,.9,.8)*.34;
    col+=vec3(1,.8,.6)*pow(l,3.)*.5;
    return col;
}
vec3 shade(vec3 from, vec3 dir) {
    vec3 color=raymarch(from,dir);
    color*=vec3(1.,.94,.87);
    color=pow(color,vec3(1.2));
    color=mix(vec3(length(color)),color,.85)*.95;
    // the original's glow at the middle of the screen, put on the world's +z (down the hall) so both eyes see it in one place
    if (dir.z>.05) color+=vec3(1,.85,.7)*pow(max(0.,.3-length(dir.xy/(dir.z*.85)-vec2(0.,.03)))/.3,1.5)*.65;
    return color;
}
` + MAIN;
// the original walks straight down the hall (+z) and bobs; it has no turns, so Extreme and Calm are the same here
function templeCamera(time) { const y = Math.cos(time * .1 + 3) + 1; return { from: [0, 3.04 + y * .1, -2 + time * .05], C: I3 }; }

// human: shader units per metre at "Human" size (her eyes 6.4 cm apart become 6.4 cm × human units), read from each scene's furniture:
//   Cartoon: the sleepers of the track are 0.6 units wide and the camera rides 0.35..0.85 above them: 1 unit ≈ 3 m (sleeper ≈ 1.8 m, eyes 1–2.5 m up).
//   Generators: the hall is 0.94 units high, the camera 0.1..0.25 above the floor, the ball 0.015 in radius: 1 unit = 10 m (hall 9.4 m, ball 15 cm).
//   Temple: the same hall (0.89 units): 1 unit = 10 m.
// Giant multiplies this by 10 (the world becomes a model), Tiny by 0.1 (the world becomes huge and stereo nearly flat).
// ---------------------------------------------------------------- the distance functions again, in JS, for free flight (one or a few calls a frame)
const mod = (x, y) => x - y * Math.floor(x / y), clampJ = (x, a, b) => Math.max(a, Math.min(b, x));
const C35 = Math.cos(35 * Math.PI / 180), S35 = Math.sin(35 * Math.PI / 180);
function deCartoon([x, y, z], time) {
  y += Math.sin(z - time * .5 * 6) * .15;
  let px = x, py = y, pz = Math.abs(3 - mod(z, 6)), pw = 1;
  for (let i = 0; i < 4; i++) {
    px = Math.abs(px + 1) - Math.abs(px - 1) - px; pz = Math.abs(pz + 1) - Math.abs(pz - 1) - pz; py -= .25;
    const nx = C35 * px + S35 * py, ny = -S35 * px + C35 * py; px = nx; py = ny;
    const k = 2 / clampJ(px * px + py * py + pz * pz, .2, 1); px *= k; py *= k; pz *= k; pw *= k;
  }
  const fr = (Math.hypot(Math.max(0, py - 1.5), Math.max(0, pz - 1.5)) - 1) / pw;
  let ro = Math.max(Math.abs(x + 1) - .3, y - .35); ro = Math.max(ro, -Math.max(Math.abs(x + 1) - .1, y - .5));
  const qz = Math.abs(.25 - mod(z, .5)); ro = Math.max(ro, -Math.max(qz - .2, y - .3)); ro = Math.max(ro, -Math.max(qz - .01, -y + .32));
  return Math.min(fr, ro);
}
function deGenerators([x, y, z]) {
  let px = Math.abs(.5 - mod(x, 1)), py = y, pz = Math.abs(.5 - mod(z, 1)), pw = 1;
  for (let i = 0; i < 7; i++) {
    px = Math.abs(px) + .02; py = Math.abs(py) - 1.98; pz = Math.abs(pz) + .02;
    const k = 2 / clampJ(px * px + py * py + pz * pz, .4, 1); px = px * k - .5; py = py * k - 1; pz = pz * k - .4; pw *= k;
    const nx = -.416 * px - .91 * pz, nz = .91 * px - .416 * pz; px = nx; pz = nz;
  }
  const fr = (Math.hypot(Math.max(Math.abs(px) - .1, 0), Math.max(Math.abs(py) - 5, 0), Math.max(Math.abs(pz) - .1, 0)) - .05) / pw;
  return Math.min(y - 3.013, fr, -y + 3.95);
}
function deTemple([x, y, z], time) {
  let px = Math.abs(.5 - mod(x, 1)) + .01, py = y, pz = Math.abs(.5 - mod(z, 1)) + .01, f = 1;
  for (let i = 0; i < 14; i++) { px = Math.abs(px); py = Math.abs(py) - 2; pz = Math.abs(pz); const sc = 2 / clampJ(px * px + py * py + pz * pz, .4, 1); px = px * sc - .5; py = py * sc - 1; pz = pz * sc - .5; f *= sc; }
  return Math.min(y - 3.013, Math.hypot(px, py, pz) / f - .0005, -y + 3.9);      // no rolling rock (taken out, 25.12.2026)
}

// margin: [least, most] distance (shader units) free flight keeps from a surface; between them 0.2 m of her size
export const ROT = { rotXZ, rotYZ, rotXY, mul3 };
export const SCENES = {
  cartoon: { title: 'Fractal Cartoon', credit: 'Fractal Cartoon by Kali (Shadertoy), CC BY-NC-SA 3.0; rainbow after mu6k\'s Nyan Cat code', human: 1 / 3,
    glsl: CARTOON, camera: cartoonCamera, de: deCartoon, margin: [0.005, 0.15], q: { fast: { steps: 64 }, balanced: { steps: 100 }, sharp: { steps: 150 } } },
  generators: { title: 'Generators Redux', credit: 'Generators Redux by Kali (Shadertoy), CC BY-NC-SA 3.0', human: 0.1,
    glsl: GENERATORS, camera: genCamera, de: deGenerators, margin: [0.003, 0.05],
    q: { fast: { steps: 44, far: 2.2, hard: false, soft: 3, ao: 4, normal4: true }, balanced: { steps: 56, far: 2.6, hard: false, soft: 5, ao: 5, normal4: false }, sharp: { steps: 70, far: 3, hard: true, soft: 5, ao: 5, normal4: false } } },
  temple: { title: 'Ancient Temple', credit: 'Ancient Temple by Kali (Shadertoy), CC BY-NC-SA 3.0', human: 0.1,
    glsl: TEMPLE, camera: templeCamera, de: deTemple, margin: [0.003, 0.05], q: { fast: { steps: 64, shadow: 0, ao: 3 }, balanced: { steps: 96, shadow: 15, ao: 5 }, sharp: { steps: 130, shadow: 30, ao: 5 } } },
};
export const fragment = (scene, quality) => SCENES[scene].glsl(SCENES[scene].q[quality]);

// A headset's GL refuses to link a uniform declared with another precision in the other stage; a desktop says nothing.  Names what differs.
const DECL = /\buniform\s+(?:(highp|mediump|lowp)\s+)?(\w+)\s+([^;]+);/g;
export function clash(v, f) {
  const read = (s, d) => { const o = new Map(); for (const m of s.matchAll(/\bprecision\s+(highp|mediump|lowp)\s+(float|int)\s*;/g)) d[m[2]] = m[1]; for (const m of s.matchAll(DECL)) for (const n of m[3].split(',')) o.set(n.trim(), m[2] + ' ' + (m[1] || d[/^(int|ivec|uint|uvec)/.test(m[2]) ? 'int' : 'float'] || 'none')); return o; };
  const a = read(v, { float: 'highp', int: 'highp' }), b = read(f, { float: 'none', int: 'mediump' });
  return [...b].filter(([n, t]) => a.has(n) && a.get(n) !== t).map(([n, t]) => `${n}: ${a.get(n)} / ${t}`);
}
