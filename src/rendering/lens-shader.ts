// Wormhole mouth fragment shader — verbatim from Odyssey-Veil-Flight.html.
// Traces each view ray onto a spherical mouth, bends it into the far sky (6-face atlas),
// mixes a Fresnel reflection and a rim gleam. Alpha fades at the mouth edge.
export const LENS_FRAGMENT = `precision highp float;
uniform vec2 size,turn; uniform vec3 camera; uniform sampler2D atlas;
vec3 sampleSky(float x,float y,float z){
 vec3 a=abs(vec3(x,y,z));vec2 uv;float f;
 if(a.x>=a.y&&a.x>=a.z){f=x>0.?0.:1.;uv=vec2(x>0.?-z:z,y)/a.x;}
 else if(a.y>=a.z){f=y>0.?2.:3.;uv=vec2(x,y>0.?-z:z)/a.y;}
 else{f=z>0.?4.:5.;uv=vec2(z>0.?x:-x,y)/a.z;}
 vec2 cell=vec2(mod(f,3.),floor(f/3.));
 return texture2D(atlas,(cell+((uv*.5+.5)*639.+.5)/640.)/vec2(3.,2.)).rgb;
}
vec4 trace(float px,float py,float ox,float oy,float cz,float turnC,float turnS,float edgeScale){// Trace the viewing ray onto the spherical mouth in world space.
float len = sqrt(px*px+py*py+1.0);
float dx = px/len, dy = py/len, dz = 1.0/len;
float closest = cz*dz-ox*dx-oy*dy;
float bx = ox+closest*dx, by = oy+closest*dy, bz = closest*dz-cz;
float impact = sqrt(bx*bx+by*by+bz*bz);
if (impact>=1.0) return vec4(0.);
float chord = sqrt(max(0.0,1.0-impact*impact));
float nx = bx-chord*dx, ny = by-chord*dy, nz = bz-chord*dz;
// A curved exit ray looks into the far sky. The moving observer changes
// both the point of intersection and the direction seen through that point.
float bend = 1.55+1.48*impact*impact;
float vx = dx+bend*nx, vy = dy+bend*ny, vz = dz+bend*(nz+0.63);
float ex = turnC*vx-turnS*vz, ez = turnS*vx+turnC*vz;
vec3 front = sampleSky(ex,vy+0.10,ez);
float rx = dx+2.0*chord*nx, ry = dy+2.0*chord*ny, rz = dz+2.0*chord*nz;
vec3 reflected = sampleSky(rz*0.91-rx*0.41,ry,rz*0.41+rx*0.91);
float fresnel = (1.0-chord)*(1.0-chord);
float rim = exp(-92.0*(1.0-impact));
float gleam = max(0.0,0.84*nx-0.43*ny);
float light = rim*(0.06+0.62*gleam*gleam)+0.021*fresnel;
float transmission = 0.90-0.32*fresnel;
float reflection = 0.10+0.78*fresnel;
float opacity = min(1.0,(1.0-impact)*edgeScale);
return vec4(front*transmission+reflected*reflection+light*vec3(1.,.92,.83),opacity);
}
void main(){float focal=min(size.x,size.y)*1.42;vec2 ray=(gl_FragCoord.xy-.5*size)/focal;gl_FragColor=trace(ray.x,ray.y,camera.x,camera.y,camera.z,turn.x,turn.y,focal/camera.z);}`;
