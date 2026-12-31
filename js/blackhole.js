// The outro's full-screen shader: every camera ray is bent around a Schwarzschild black hole, so the accretion
// disk is lensed into the halo above and below the shadow. Shared by the outro and the 404 page.
import { NOISE, PALETTE } from "./fx.js";

export const BLACK_HOLE = `
  uniform float uTime, uAspect, uFov, uDisk, uStars, uWave, uPhase, uSep, uStar, uTail, uStream;
  uniform vec3 uCam, uStarPos, uE1, uE2, uN; uniform mat3 uRot; uniform vec2 uJitter; varying vec2 vUv;
  ${NOISE}
  ${PALETTE}
  float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  vec3 sky(vec3 d){
    vec3 col = vec3(0.0);
    for (int k = 0; k < 2; k++){
      float sc = k == 0 ? 70.0 : 160.0;
      vec3 q = d * sc, id = floor(q), f = fract(q) - 0.5;
      float h = hash(id + float(k) * 13.0);
      if (h > 0.93) {
        float b = (h - 0.93) / 0.07;
        vec3 tint = mix(vec3(0.6, 0.75, 1.0), vec3(1.0, 0.8, 0.6), hash(id + 7.0));
        col += tint * exp(-dot(f, f) * (k == 0 ? 90.0 : 140.0)) * b * b * (k == 0 ? 3.0 : 1.4);
      }
    }
    float n = fbm(d * 1.6 + 3.0);
    col += pal(0.15 + 0.35 * fbm(d * 0.9 - 2.0)) * pow(max(n + 0.15, 0.0), 2.4) * 0.07;
    return col * uStars;
  }
  vec4 disk(vec3 p, vec3 rd){
    float r = length(p.xz);
    float ang = atan(p.z, p.x);
    float rot = uTime * 1.6 / pow(r, 1.5);          // Kepler: the inside spins faster
    float a = ang + rot;
    float n = fbm(vec3(cos(a) * 2.4, sin(a) * 2.4, r * 0.9));
    float streak = 0.55 + 0.45 * snoise(vec3(cos(a) * 9.0, sin(a) * 9.0, r * 3.2));
    float dens = smoothstep(2.4, 3.2, r) * smoothstep(15.0, 6.5, r) * (0.45 + 0.75 * n) * streak;
    float temp = clamp(pow(3.2 / r, 1.1), 0.0, 1.0);
    vec3 base = mix(pal(0.3 + 0.7 * temp), vec3(1.0, 0.9, 0.75), temp * temp * temp * 0.45);
    // Doppler beaming: the side spinning toward us is brighter
    vec3 vel = normalize(vec3(-p.z, 0.0, p.x)) * sqrt(0.5 / r);
    float g = 1.0 / (1.0 - dot(vel, -rd) * 1.1);
    float I = dens * (0.25 + 1.8 * temp * temp) * g * g * g;
    return vec4(base * I * 1.15 * uDisk, clamp(dens * 1.1, 0.0, 0.97));
  }
  void main(){
    vec2 uv0 = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0) + uJitter;
    // the ripple when the star is swallowed: a quadrupole stretch racing outward across the view
    if (uWave > 0.0) {
      float r0 = length(uv0), R = uWave * 3.4;
      float h = 0.11 * exp(-pow((r0 - R) * 2.0, 2.0)) * pow(1.0 - uWave, 1.3) * sin((r0 - R) * 24.0);
      uv0 = vec2(uv0.x * (1.0 + h), uv0.y * (1.0 - h));
    }
    vec3 rd = normalize(uRot * vec3(uv0 * uFov, -1.0));
    vec3 pos = uCam, vel = rd;
    vec3 h = cross(pos, vel); float h2 = dot(h, h);
    vec3 col = vec3(0.0); float T = 1.0;
    // rays that pass far from the hole barely bend and never meet the disk: just look up the sky
    float closest = dot(uCam, rd) < 0.0 ? sqrt(h2) : length(uCam);
    if (closest > 45.0) { gl_FragColor = vec4(sky(rd), 1.0); return; }
    float far = max(90.0, length(uCam) * 1.2);
    for (int i = 0; i < 220; i++){
      float r = length(pos);
      if (r < 1.0) { T = 0.0; break; } // swallowed by the horizon
      // small steps near the star, and where rays cross the plane of its stream, which is thin
      float rs = min(r, length(pos - uStarPos) * 2.0 + 0.25);
      if (uStream > 0.0) rs = min(rs, (abs(dot(pos, uN)) + 0.12) * 5.0);
      float dt = clamp(0.065 * rs, 0.02, 12.0);
      vec3 prev = pos;
      vel += -1.5 * h2 * pos / pow(r, 5.0) * dt;
      pos += vel * dt;
      // a faint glow hugging the photon sphere
      col += T * vec3(1.0, 0.45, 0.3) * 0.0016 * dt / (abs(r - 1.5) + 0.06) * uDisk * smoothstep(1.6, 3.0, length(uCam));
      // the star, and the stream torn off it trailing along its orbit, spiralling out as it falls behind
      vec3 sq = pos - uStarPos; float sd2 = dot(sq, sq);
      col += T * vec3(0.85, 0.9, 1.0) * uStar * (exp(-sd2 * 6.0) * 6.0 + exp(-sd2 * 0.5) * 0.35) * dt;
      float x = dot(pos, uE1), y = dot(pos, uE2), zz = dot(pos, uN);
      float d = mod(uPhase - atan(y, x), 6.28318);
      if (uStream > 0.0 && d < uTail) {
        float f = d / uTail, w = 0.2 + 0.16 * d;
        float rad = length(vec2(x, y)) - uSep * (1.0 + 0.2 * d);
        float dens = exp(-(rad * rad + zz * zz) / (w * w)) * (1.0 - f) * (1.0 - f);
        float clump = 0.55 + 0.45 * snoise(vec3(d * 5.0, x * 1.5, y * 1.5));
        col += T * mix(vec3(0.9, 0.93, 1.0), pal(0.85), sqrt(f)) * dens * clump * dt * 3.0 * uStream;
      }
      if (prev.y * pos.y < 0.0){
        vec3 hit = mix(prev, pos, prev.y / (prev.y - pos.y));
        float hr = length(hit.xz);
        if (hr > 2.3 && hr < 16.0){ vec4 dk = disk(hit, normalize(vel)); col += T * dk.rgb * dk.a; T *= 1.0 - dk.a; }
      }
      if (T < 0.02) break;
      if (r > far && dot(pos, vel) > 0.0) break;
    }
    // rays that run out of steps far from the hole still see the sky
    if (T > 0.0) col += T * sky(normalize(vel));
    gl_FragColor = vec4(col, 1.0);
  }`;
