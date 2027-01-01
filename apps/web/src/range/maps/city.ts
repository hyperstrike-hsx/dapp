import {cityDamage} from "./cityDamage";
import * as THREE from "three";
import {expressway} from "./traffic";
import type {Kit,RangeOptions} from "../kit";
type V3=[number,number,number];
type Sheet={map:THREE.Texture;normalMap:THREE.Texture};
/** Direction to the moon in `rooftop_night-2k.hdr`. */
export const TO_MOON = new THREE.Vector3(0.08, 0.76, -0.64).normalize();
export function rng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// ---- The city beyond the parapet ---------------------------------------------
//
// Everything past the roof edge is one family of meshes drawn by one shader. A building is a
// handful of boxes. Each wall is a single quad that knows its bay and storey size; the fragment
// shader cuts the windows into it, shades the reveal, traces a room behind every pane (floor,
// ceiling with its fittings, back wall, furniture on a plane half way in), hangs blinds and
// curtains, reflects the dusk sky in the glass, and lets the whole thing sink into haze that
// warms toward the streets. Ledges, piers, fins, parapets and roof plant are real boxes in the
// same mesh, so a block costs one draw call however much is on it.

/** Street level, in metres below the deck. */
export const STREET = -46;
const BRICK = 0, CONCRETE = 1, PLASTER = 2, METAL = 3;
/**
 * How a quad is drawn. `kind`: 0 wall, 1 punched windows, 2 curtain wall, 3 ribbon windows,
 * 4 open floors of a building site, 5 wet roof, 6 emitter, 8 carriageway, 9 the ground far below.
 */
type Face = { kind: number; cell: [number, number]; win: [number, number, number, number]; look: [number, number, number, number]; tint: V3; seed: number };
type Lay = { wash?: V3 | [V3, V3]; mirror?: boolean; base?: number; skip?: string };

const CITY_VERTEX = /* glsl */`
  attribute vec4 aCell;
  attribute vec4 aWin;
  attribute vec4 aLook;
  attribute vec3 aTint;
  attribute vec3 aWash;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vFaceNormal;
  attribute vec2 aDamage;
  varying vec2 vDamage;
  uniform sampler2D damageMask;
  varying vec4 vCell;
  varying vec4 vWin;
  varying vec4 vLook;
  varying vec3 vTint;
  varying vec3 vWash;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vDamage = aDamage; vUv = uv; vCell = aCell; vWin = aWin; vLook = aLook; vTint = aTint; vWash = aWash;
    vWorld = position;
    vFaceNormal = normal;
    vec4 mvPosition = viewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

/** Haze shared by every material of the city: the scene's fog, warmer and brighter toward the streets. */
const CITY_HAZE = /* glsl */`
  #ifdef USE_FOG
    float hazeDepth = fogDensity * vFogDepth;
    float hazeAmount = 1.0 - exp(-hazeDepth * hazeDepth);
    vec3 hazeColour = fogColor * (1.0 + vec3(1.7, 0.8, 0.25) * exp(-(vWorld.y - (STREET)) / 24.0));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColour, hazeAmount);
  #endif
`;

const CITY_FRAGMENT = /* glsl */`
  uniform sampler2D wallMap;
  #ifndef CITY_LITE
  uniform sampler2D wallNormalMap;
  #endif
  uniform float time;
  uniform float skyGain;
  uniform vec3 moonDir;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vFaceNormal;
  varying vec2 vDamage;
  uniform sampler2D damageMask;
  varying vec4 vCell;
  varying vec4 vWin;
  varying vec4 vLook;
  varying vec3 vTint;
  varying vec3 vWash;
  #include <common>
  #include <fog_pars_fragment>

  const float STREET = CITY_STREET;

  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 h23(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  // The dusk in the sky photograph, measured: rose at the horizon, violet overhead, the afterglow behind the firing line.
  vec3 skyColor(vec3 d) {
    float e = d.y;
    vec3 c = mix(vec3(0.200, 0.105, 0.125), vec3(0.235, 0.140, 0.215), smoothstep(0.02, 0.40, e));
    c = mix(c, vec3(0.200, 0.160, 0.320), smoothstep(0.35, 0.95, e));
    float glow = max(0.0, dot(normalize(d.xz + vec2(1e-4)), vec2(-0.55, 0.83)));
    c += vec3(0.17, 0.055, 0.03) * glow * glow * (1.0 - smoothstep(0.0, 0.5, e));
    c = mix(vec3(0.085, 0.052, 0.05), c, smoothstep(-0.10, 0.03, e));
    return c * skyGain;
  }

  // What reaches a surface out there: sky from above, the streets' sodium from below, the moon.
  vec3 ambientLight(vec3 n, vec3 p, float cityGain) {
    float up = n.y * 0.5 + 0.5;
    float clear = smoothstep(STREET, 40.0, p.y);
    vec3 sky = vec3(0.21, 0.16, 0.30) * skyGain * (0.3 + 0.7 * up) * (0.4 + 0.6 * clear);
    vec3 street = vec3(1.0, 0.55, 0.23) * 0.6 * cityGain * (1.0 - 0.8 * up) * exp(-(p.y - STREET) / 40.0);
    vec3 moon = vec3(0.22, 0.29, 0.58) * max(dot(n, moonDir), 0.0) * skyGain;
    return sky + street + moon;
  }

  void main() {
    vec3 N = normalize(vFaceNormal);
    vec3 toEye = cameraPosition - vWorld;
    float range = length(toEye);
    vec3 V = -toEye / range;
    int kind = int(vCell.z + 0.5);
    float seed = vCell.w;
    float cityGain = mix(0.3, 1.0, skyGain);
    float pxm = max(max(length(vec2(dFdx(vUv.x), dFdy(vUv.x))), length(vec2(dFdx(vUv.y), dFdy(vUv.y)))), 1e-4);
    vec2 tuv = vUv * vLook.w;
    vec3 tex = mix(vec3(0.5), texture2D(wallMap, tuv).rgb, step(1e-4, vLook.w));
    vec3 T = abs(N.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), N));
    vec3 B = cross(N, T);
    #ifndef CITY_LITE
      vec3 bump = texture2D(wallNormalMap, tuv).xyz * 2.0 - 1.0;
      float bumpK = step(1e-4, vLook.w) * (1.0 - smoothstep(45.0, 130.0, range));
      vec3 Np = normalize(N + (T * bump.x + B * bump.y) * 0.9 * bumpK);
    #else
      vec3 Np = N;
    #endif
    vec3 amb = ambientLight(N, vWorld, cityGain) + vWash * cityGain;
    vec3 col;

    if (kind == 6) {
      // Emitters: tubes, lamps, beacons that blink.
      float gain = vLook.x;
      if (vLook.y > 0.0) gain *= 0.06 + 0.94 * pow(max(0.0, sin(time * vLook.y + vLook.z)), 8.0);
      col = vTint * gain * cityGain;
    } else if (kind == 5) {
      // Roofs: dark felt, wet, puddled; they mirror the sky at a shallow angle.
      vec2 w = vWorld.xz;
      float puddle = smoothstep(0.5, 0.68, vnoise(w * 0.21 + seed));
      float lap = 1.0 - 0.3 * smoothstep(0.46, 0.5, abs(fract(w.x / 1.1 + seed) - 0.5));
      vec3 alb = vTint * (0.7 + 0.6 * vnoise(w * 1.9 + 7.0)) * (1.0 - 0.35 * puddle) * lap;
      float c = max(dot(-V, N), 0.0);
      float F = mix(0.025, 0.07, puddle) + pow(1.0 - c, 5.0) * mix(0.3, 0.95, puddle);
      col = alb * amb + skyColor(reflect(V, N)) * F;
    } else if (kind == 8) {
      // A carriageway under sodium lamps: uv is (across, along) in metres.
      float lane = vCell.x;
      float lx = abs(fract(vUv.x / lane + 0.5) - 0.5) * lane;
      float mark = (1.0 - smoothstep(0.07, 0.09 + pxm * 1.5, lx)) * step(0.45, fract(vUv.y / 12.0));
      float pa = (fract(vUv.y / vCell.y) - 0.5) * vCell.y / 9.0;
      float pool = exp(-pa * pa);
      vec3 lampC = vec3(1.0, 0.62, 0.3) * (0.3 + 2.2 * pool) * cityGain;
      vec3 alb = vec3(0.075, 0.075, 0.082) * (0.75 + 0.5 * vnoise(vWorld.xz * 3.0)) + vec3(0.32) * mark;
      float c = max(dot(-V, N), 0.0);
      float wet = smoothstep(0.35, 0.7, vnoise(vWorld.xz * vec2(0.6, 0.16)));
      float F = 0.03 + pow(1.0 - c, 5.0) * mix(0.3, 0.9, wet);
      col = alb * (amb + lampC) + (skyColor(reflect(V, N)) + vec3(1.0, 0.62, 0.3) * (0.25 + 1.6 * pool) * wet * cityGain) * F;
    } else if (kind == 9) {
      // The district floor, only ever seen far off and edge on: lit streets between dark blocks.
      vec2 w = vWorld.xz;
      vec2 sx = abs(mod(w + vec2(17.0, 31.0), 86.0) - 43.0);
      float road = max(smoothstep(31.0, 33.5, sx.x), smoothstep(31.0, 33.5, sx.y));
      // Far below the viaduct, track lights along the street grid. A
      // threshold on whole city cells used to flash six-metre white tiles.
      float across = 43.0 - max(sx.x, sx.y);
      float along = sx.x > sx.y ? w.y : w.x;
      float away = sx.x > sx.y ? mod(w.x+17.,86.) : mod(w.y+31.,86.);
      float lane = floor(across/3.3);
      float travel = along + sign(away-43.) * time * (10. + lane*2.);
      float stride = travel/22. + lane*.37;
      float occupied = step(.36,h21(vec2(floor(stride),lane)));
      float dx = mod(across,3.3)-1.65;
      float dz = (fract(stride)-.5)*22.;
      float moving = occupied * exp(-.72*dx*dx-.084*dz*dz);
      float pole = mod(along,27.)-13.5;
      float light = exp(-.029*pole*pole-.07*(across-7.)*(across-7.));
      vec3 street = vec3(.083,.052,.045)+vec3(.44,.24,.085)*light;
      street += mix(vec3(1.,.79,.52),vec3(.86,.053,.015),step(43.,away))*moving;
      vec3 lot = vec3(.025,.022,.032)*(.6+.75*vnoise(w*.14));
      col = mix(lot, street, road) * cityGain;
    } else {
      // Walls.
      float big = vnoise(vUv * 0.11 + seed * 3.7);
      float streak = vnoise(vec2(vUv.x * 1.3 + seed, vUv.y * 0.07));
      vec3 albedo = tex * vTint * (0.72 + 0.4 * big) * (0.8 + 0.3 * streak);
      vec3 ambW = ambientLight(Np, vWorld, cityGain) + vWash * cityGain;
      float cosV = max(dot(-V, Np), 0.0);
      vec3 sheen = skyColor(reflect(V, Np)) * (0.015 + 0.3 * pow(1.0 - cosV, 5.0));
      col = albedo * ambW + sheen * (kind == 0 ? 0.4 + 2.2 * vLook.x : 0.6);

      if (kind >= 1 && kind <= 4) {
        vec2 cell = vCell.xy;
        vec2 gcell = vUv / cell;
        vec2 id = floor(gcell);
        vec2 p = (gcell - id) * cell;
        float detail = 1.0 - smoothstep(0.08, 0.4, pxm);
        vec3 d = vec3(dot(V, T), V.y, min(dot(V, N), -0.04));
        vec2 lo = vec2(vWin.x, vWin.y), hi = vec2(cell.x - vWin.x, vWin.z);
        vec2 cover = smoothstep(lo - pxm, lo + pxm, p) * (1.0 - smoothstep(hi - pxm, hi + pxm, p));
        float opening = cover.x * cover.y;
        // The ray crosses the reveal before it meets the glass: step in, and see whether it lands on the pane.
        vec2 entry = clamp(p, lo, hi);
        vec2 p2 = entry + d.xy * (vWin.w / -d.z);
        vec2 landed = step(lo, p2) * step(p2, hi);
        float onGlass = landed.x * landed.y;
        p2 = clamp(p2, lo, hi);

        // Who is in: rooms keep one state across a group of bays, floors have moods, towers have zones.
        float group = kind == 2 ? 3.0 : kind == 3 ? 2.0 : kind == 4 ? 4.0 : 1.0;
        float gx = floor(id.x / group);
        float roomW = group * cell.x;
        vec2 rid = vec2(gx, id.y) + seed * vec2(13.7, 5.3);
        vec3 r1 = h23(rid), r2 = h23(rid + 19.19);
        float mood = h21(vec2(id.y, seed * 7.1));
        float zone = h21(vec2(floor(id.y / 3.0) + 0.5, seed * 3.3));
        float litP = vLook.x * (0.5 + zone);
        litP = mood > 0.93 ? 0.97 : mood < 0.13 ? litP * 0.1 : litP;
        float lit = step(r1.x + 0.035 * sin(time * 0.045 + r2.y * 6.283), litP);
        float tsel = clamp(r1.y + (vLook.y - 0.5), 0.0, 1.0);
        vec3 C = mix(vec3(0.60, 0.80, 1.0), vec3(1.0, 0.88, 0.70), smoothstep(0.15, 0.45, tsel));
        C = mix(C, vec3(1.0, 0.60, 0.27), smoothstep(0.5, 0.9, tsel));
        if (r2.x > 0.975) C = r2.z > 0.5 ? vec3(0.3, 1.0, 0.82) : vec3(1.0, 0.28, 0.62);
        float L = lit * mix(0.4, 1.7, r1.z * r1.z);
        // Somebody is watching television in the dark.
        if (lit < 0.5 && r2.x < 0.07 && kind == 1) {
          C = vec3(0.45, 0.62, 1.0);
          L = 0.16 * (0.55 + 0.45 * vnoise(vec2(time * 2.3 + r2.y * 40.0, r2.z * 9.0)));
        }
        float damage = 0.0;
        if (vDamage.y > 0.0) {
          float slot = vDamage.x + id.x + id.y*vDamage.y;
          damage = texture2D(damageMask,(vec2(mod(slot,1024.),floor(slot/1024.))+.5)/1024.).r;
        }
        if (damage > .75) { lit = 0.; L = 0.; }
        L *= cityGain;

        // The room: a box behind the pane.
        float yf = 0.05, yc = max(hi.y + 0.03, cell.y - 0.45);
        float deep = kind == 4 ? 11.0 : mix(4.2, 7.5, r2.y);
        vec3 ro = vec3((id.x - gx * group) * cell.x + p2.x, p2.y, 0.0);
        vec3 rd = d;
        rd.x = abs(rd.x) < 1e-3 ? 1e-3 : rd.x;
        rd.y = abs(rd.y) < 1e-3 ? 1e-3 : rd.y;
        float tx = ((rd.x > 0.0 ? roomW : 0.0) - ro.x) / rd.x;
        float ty = ((rd.y > 0.0 ? yc : yf) - ro.y) / rd.y;
        float tz = deep / -rd.z;
        float t = min(tz, min(tx, ty));
        vec3 hit = ro + rd * t;
        vec3 paint = kind == 4 ? vec3(0.4, 0.39, 0.37) : mix(vec3(0.80, 0.76, 0.69), vec3(0.52, 0.60, 0.63), step(0.7, r2.z));
        vec3 sa = paint * 0.9;
        float fitting = 0.0;
        if (t == tz) {
          sa = paint;
          float doorX = (0.18 + 0.64 * r2.x) * roomW;
          sa = mix(sa, paint * 0.3, step(abs(hit.x - doorX), 0.46) * step(hit.y, 2.12));
          float artX = fract(doorX / roomW + 0.45) * roomW;
          float art = step(abs(hit.x - artX), 0.55) * step(abs(hit.y - 1.55), 0.4) * step(0.4, r2.y);
          sa = mix(sa, mix(vec3(0.12, 0.2, 0.28), vec3(0.5, 0.2, 0.12), r1.z), art);
          if (kind >= 2) sa *= 0.78 + 0.22 * step(0.5, fract(hit.x / 1.2));
        } else if (t == ty) {
          if (rd.y > 0.0) {
            sa = vec3(0.8);
            if (kind == 2 || kind == 3) {
              vec2 grid = fract(vec2(hit.x / 1.5, -hit.z / 2.4)) - 0.5;
              fitting = step(abs(grid.x), 0.11) * step(abs(grid.y), 0.27);
            } else if (kind == 1) {
              fitting = step(length(vec2(hit.x - roomW * 0.5, hit.z + deep * 0.5)), 0.24);
            } else {
              fitting = step(length(vec2(hit.x - roomW * (0.2 + 0.6 * r2.x), hit.z + 1.6)), 0.2);
            }
          } else {
            sa = mix(vec3(0.2, 0.15, 0.11), vec3(0.2, 0.21, 0.23), step(0.5, r1.y));
          }
        }
        float dl = distance(hit, vec3(roomW * 0.5, yc - 0.1, -deep * 0.5));
        float irr = 0.2 + 1.1 / (1.0 + 0.28 * dl * dl);
        vec3 leak = amb * (kind == 4 ? 0.7 : 0.22) * exp(hit.z / 3.0);
        vec3 room = sa * (C * L * irr + leak) + C * fitting * lit * 5.5 * cityGain;
        // Slab intersections give the sofa, backrest, table and cupboard
        // physical depth and correct mutual occlusion at oblique angles.
        if (detail > 0.01) {
          vec3 inv = 1.0 / rd;
          for (int i=0; i<4; i++) {
            vec3 size = i==0 ? vec3(.32,.23,.44) : i==1 ? vec3(.32,.31,.095) :
                        i==2 ? vec3(.21,.18,.28) : vec3(.14,.86,.27);
            vec3 mid = i<2 ? vec3(.38, i==0?.28:.68, i==0?-2.25:-2.61) :
                       i==2 ? vec3(.44,.23,-1.13) : vec3(.84,.91,-deep+.34);
            mid.x *= roomW; size.x *= roomW;
            vec3 oa = (mid-ro)*inv, ob = abs(inv)*size;
            vec3 start = oa-ob, end = oa+ob;
            float enter = max(max(start.x,start.y),start.z);
            if (enter>0. && enter<t && enter<min(min(end.x,end.y),end.z)) {
              t=enter;
              vec3 cloth=mix(vec3(.12,.22,.28),vec3(.44,.18,.08),r1.z);
              room=(i<2?cloth:vec3(.23,.13,.06))*(C*L+leak)*(enter==start.y?1.:enter==start.x?.44:.66);
            }
          }
        }

        // Blinds and curtains hang at the glass.
        float oh = hi.y - lo.y;
        float blind = kind == 4 ? 0.0 : r2.x < 0.1 ? 1.0 : r2.x < 0.5 ? r2.y * r2.y * 0.9 : 0.0;
        float slat = mix(0.5, 0.5 + 0.5 * sin(p2.y * 125.0), detail * clamp(0.03 / pxm, 0.0, 1.0));
        vec3 blindC = vec3(0.72, 0.68, 0.6) * (C * L * 0.4 + amb * 0.5) * (0.7 + 0.5 * slat);
        vec3 inside = mix(room, blindC, step(hi.y - blind * oh, p2.y));
        if (kind == 1) {
          float cw = step(0.45, r2.z) * (0.12 + 0.2 * r1.y) * (hi.x - lo.x);
          float onCurtain = max(step(p2.x, lo.x + cw), step(hi.x - cw, p2.x)) * step(0.001, cw);
          vec3 cloth = mix(vec3(0.55, 0.2, 0.16), vec3(0.2, 0.3, 0.42), r1.x) * (0.75 + 0.25 * sin(p2.x * 60.0) * detail);
          inside = mix(inside, cloth * (C * L * 0.3 + amb * 0.35), onCurtain);
        }
        inside = mix(paint * (C * L * 0.45 + amb * 0.05), inside, detail);

        // Glass: every pane sits a little out of true, so each takes its own piece of the sky.
        float cosG = max(dot(-V, N), 0.0);
        vec3 pr = h23(id + seed * 3.1);
        vec3 Ng = normalize(N + (T * (pr.x - 0.5) + B * (pr.y - 0.5)) * 0.03);
        vec3 refl = skyColor(reflect(V, Ng));
        float F0 = kind == 2 ? 0.2 : 0.07;
        float F = F0 + (1.0 - F0) * pow(1.0 - cosG, 5.0);
        vec3 glass = kind == 4 ? inside : inside * (kind == 2 ? vTint : vec3(0.92)) * (1.0 - F) + refl * F;

        if (damage > .25) glass = room;
        // Frames, a meeting rail and a glazing bar on sashes.
        float fw = kind == 1 ? 0.06 : kind == 3 ? 0.045 : 0.035;
        float edge = min(min(p2.x - lo.x, hi.x - p2.x), min(p2.y - lo.y, hi.y - p2.y));
        float bars = 1.0 - smoothstep(fw - pxm, fw + pxm, edge);
        if (kind == 1) {
          bars = max(bars, 1.0 - smoothstep(0.025 - pxm, 0.025 + pxm, abs(p2.y - (lo.y + oh * 0.52))));
          bars = max(bars, (1.0 - smoothstep(0.02 - pxm, 0.02 + pxm, abs(p2.x - cell.x * 0.5))) * step(1.6, hi.x - lo.x));
        }
        if (kind == 4) bars = 0.0;
        vec3 solid = kind == 2 ? vec3(0.09, 0.095, 0.1) : albedo;
        vec3 barC = (kind == 1 ? vec3(0.42, 0.40, 0.36) : vec3(0.05, 0.055, 0.06)) * (amb + C * L * 0.06) + refl * 0.04;
        vec3 pane = mix(glass, barC, bars);
        pane = mix(solid * (amb * 0.4 + C * L * 0.12), pane, onGlass);

        // What the wall around the opening is made of.
        vec3 wallC = col;
        if (kind == 1) {
          float inX = step(lo.x - 0.09, p.x) * step(p.x, hi.x + 0.09);
          float sill = inX * step(lo.y - 0.12, p.y) * step(p.y, lo.y) * detail;
          float lintel = inX * step(hi.y, p.y) * step(p.y, hi.y + 0.22) * detail;
          float drip = inX * step(p.y, lo.y - 0.12) * smoothstep(lo.y - 1.3, lo.y - 0.12, p.y) * vnoise(vec2(vUv.x * 7.0, vUv.y * 0.5)) * detail;
          vec3 a1 = mix(albedo, vec3(0.34, 0.33, 0.31) * (0.6 + 0.8 * tex.g), sill) * (1.0 - 0.22 * lintel) * (1.0 - 0.5 * drip);
          wallC = a1 * ambW + sheen * 0.6;
        } else if (kind == 2) {
          // Spandrels: back-painted glass in the same grid, capped with aluminium.
          wallC = vTint * 0.03 * amb + refl * (0.09 + 0.91 * pow(1.0 - cosG, 5.0)) * 0.85;
          float cap = 1.0 - smoothstep(0.03 - pxm, 0.03 + pxm, min(p.x, cell.x - p.x));
          cap = max(cap, 1.0 - smoothstep(0.025 - pxm, 0.025 + pxm, min(abs(p.y - lo.y), abs(p.y - hi.y))));
          wallC = mix(wallC, vec3(0.09, 0.095, 0.1) * amb + refl * 0.08, cap);
        } else if (kind == 3) {
          float stain = step(p.y, lo.y) * vnoise(vec2(vUv.x * 5.0, vUv.y * 0.4)) * smoothstep(lo.y - 1.0, lo.y, p.y);
          wallC = albedo * (1.0 - 0.4 * stain) * ambW + sheen * 0.6;
        }
        vec2 away = max(max(lo - p, p - hi), 0.0);
        wallC += solid * C * L * 0.1 * exp(-length(away) * 3.5);
        col = mix(wallC, pane, opening);

        if (kind == 4) {
          // Edge protection: debris netting on some bays, orange mesh and rails on some floors.
          float net = step(0.78, h21(id + seed * 9.1));
          vec3 netC = vec3(0.02, 0.085, 0.06) * (amb * 1.5 + C * L * 0.3) * (0.8 + 0.2 * sin(p.x * 40.0) * sin(p.y * 40.0) * detail);
          col = mix(col, netC, net * opening * 0.86);
          float rails = max(1.0 - smoothstep(0.02, 0.03 + pxm, abs(p.y - 1.1)), 1.0 - smoothstep(0.02, 0.03 + pxm, abs(p.y - 0.6)));
          col = mix(col, vec3(0.75, 0.26, 0.04) * amb * 1.4, step(0.5, mood) * (1.0 - net) * opening * max(rails, step(p.y, 0.18)));
        }

        // Past the point where a pane is a pixel, show the facade's average instead of its sparkle.
        float farK = smoothstep(0.8, 2.0, pxm);
        vec2 share = (hi - lo) / cell;
        vec3 mean = mix(wallC, mix(vec3(0.7, 0.84, 1.0), vec3(1.0, 0.72, 0.42), vLook.y) * vLook.x * 0.3 * cityGain + refl * F0, share.x * share.y);
        col = mix(col, mean, farK);
      }
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    ${CITY_HAZE}
  }
`;

/** The sign and the video wall share the city's haze but draw a picture. */
export const SCREEN_VERTEX = /* glsl */`
  varying vec2 vUv;
  varying vec3 vWorld;
  #include <common>
  #include <fog_pars_vertex>
  void main() {
    vUv = uv;
    vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
    vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;
export const SCREEN_FRAGMENT = /* glsl */`
  const float STREET = ${STREET.toFixed(1)};
  uniform sampler2D map;
  uniform float time;
  uniform float skyGain;
  uniform float gain;
  uniform vec2 pitch;
  varying vec2 vUv;
  varying vec3 vWorld;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    // Six spots in rotation, two columns of three on the sheet; each one wipes in from the left over the last.
    float turn = time / 7.0, spot = mod(floor(turn), 6.0), phase = fract(turn);
    float wipe = smoothstep(0.93, 1.0, phase);
    float shown = vUv.x < wipe ? mod(spot + 1.0, 6.0) : spot;
    float column = floor(shown / 3.0);
    vec2 uv = vec2((column + clamp(vUv.x, 0.001, 0.999)) / 2.0, (2.0 - (shown - column * 3.0) + vUv.y) / 3.0);
    vec3 c = texture2D(map, uv, -0.5).rgb;
    c *= 1.0 + 0.5 * smoothstep(0.012, 0.0, abs(vUv.x - wipe)) * step(0.001, wipe);
    // The diodes resolve when you are near enough, and merge when you are not.
    vec2 cellUv = vUv * pitch;
    vec2 led = abs(fract(cellUv) - 0.5);
    float merged = clamp(max(fwidth(cellUv.x), fwidth(cellUv.y)) * 1.6, 0.0, 1.0);
    c *= mix(smoothstep(0.5, 0.28, max(led.x, led.y)) * 1.3, 1.0, merged);
    gl_FragColor = vec4(c * gain * mix(0.3, 1.0, skyGain), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    ${CITY_HAZE}
  }
`;

/** The haze that closes the horizon: opaque over the sky photograph's own foreground, gone a hand above it. */
const HORIZON_FRAGMENT = /* glsl */`
  const float STREET = CITY_STREET;
  varying vec3 vWorld;
  #include <common>
  #include <fog_pars_fragment>
  void main() {
    float rise = (vWorld.y - 1.6) / 600.0;
    float cover = 1.0 - smoothstep(0.03, 0.2, rise);
    gl_FragColor = vec4(vec3(0.0), cover * cover * (3.0 - 2.0 * cover));
    #ifdef USE_FOG
      gl_FragColor.rgb = fogColor * (1.0 + vec3(1.7, 0.8, 0.25) * exp(-(vWorld.y - (STREET)) / 24.0));
    #endif
  }
`;

/** Collects the quads of the city and bakes them into one mesh per wall texture. */
function createCity(elevation:number,sheets: Array<{ map: THREE.Texture; normalMap: THREE.Texture }>, lite: boolean, halo:Halo, packed?:Float32Array) {
  const damage=cityDamage();
  const uniforms = { damageMask:{value:damage.mask}, time: { value: 0 }, skyGain: { value: 1 }, moonDir: { value: TO_MOON.clone() } };
  const fogUniforms = () => ({ fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, fogNear: { value: 1 }, fogFar: { value: 2000 } });
  const materials = sheets.map((sheet, index) => new THREE.ShaderMaterial({
    name: `city-${["brick", "concrete", "plaster", "metal"][index]}`,
    uniforms: { ...fogUniforms(), ...uniforms, wallMap: { value: sheet.map }, wallNormalMap: { value: sheet.normalMap } },
    defines: {CITY_STREET:(STREET-elevation).toFixed(1), ...(lite ? { CITY_LITE: 1 } : {})},
    vertexShader: CITY_VERTEX,
    fragmentShader: CITY_FRAGMENT,
    fog: true,
  }));
  /** Bakes what has been described so far, nearest first so the far city is rejected by depth. */
  const bake = (scene: THREE.Scene, mirrorHidden: THREE.Object3D[], track: <T extends { dispose: () => void }>(item: T) => T) => {
    const quads = packed ? [] : cityPlan(!lite, halo);
    let offset = 0;
    for (let sheet = 0; sheet < materials.length; sheet += 1) for (const mirror of [true, false]) {
      const list = quads.filter(q => q.sheet === sheet && q.mirror === mirror).sort((a,b) => a.at-b.at);
      const count = packed ? packed[offset++] : list.length;
      if (!count) continue;
      const data = packed ? packed.subarray(offset, offset + count * STRIDE * 4) : new Float32Array(count * STRIDE * 4);
      offset += data.length;
      list.forEach((quad,i) => data.set(quad.data,i*STRIDE*4));
      const index = new Uint32Array(count * 6);
      for (let i=0;i<count;i++) {
        if(elevation)for(let k=0;k<4;k++)data[(i*4+k)*STRIDE+1]-=elevation;
        index.set([i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3],i*6);
      }
      const buffer = new THREE.InterleavedBuffer(data, STRIDE), geometry = track(new THREE.BufferGeometry());
      if (packed) geometry.name = "Blender / night district";
      const attribute = (name: string, size: number, offset: number) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, size, offset));
      attribute("position", 3, 0); attribute("normal", 3, 3); attribute("uv", 2, 6); attribute("aCell", 4, 8);
      attribute("aWin", 4, 12); attribute("aLook", 4, 16); attribute("aTint", 3, 20); attribute("aWash", 3, 23);
      geometry.setIndex(new THREE.BufferAttribute(index, 1));
      geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -9), 900);
      const mesh = new THREE.Mesh(geometry, materials[sheet]);
      mesh.userData.infrastructure = true;
      damage.attach(mesh);
      mesh.name = `city ${materials[sheet].name}${mirror ? "" : " detail"}`;
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      if (!mirror) mirrorHidden.push(mesh);
    }
    if (packed) {
      for (; offset < packed.length; offset+=6)
        halo([packed[offset],packed[offset+1],packed[offset+2]],packed[offset+3],packed[offset+4],!!packed[offset+5]);
    }
    track(damage);
    materials.forEach(track);
  };
  return { uniforms, fogUniforms, bake };
}
type Halo = (at:V3, colour:number, gain:number, big:boolean)=>void;
const STRIDE = 26;
  const screenRect = { x0: -27, x1: -11, y0: 39.6, y1: 50.4, z: -69.36 };
  const site = { x0: 64, x1: 88, z0: -72, z1: -48, top: 72 };
  const roadY = -2.4, roadX0 = 45.5, roadX1 = 58.5, roadRun = 520;

// The same authoring plan feeds the Blender bake and the offline fallback.
export function cityPlan(high:boolean, halo:Halo) {
  const ZERO: V3 = [0, 0, 0];
  const quads: Array<{ sheet: number; mirror: boolean; at: number; data: Float32Array }> = [];
  // The frame buildings are described in: a turn about the vertical, then an offset.
  let fc = 1, fs = 0, fx = 0, fz = 0;
  const world = (x: number, y: number, z: number): V3 => [fc * x + fs * z + fx, y, -fs * x + fc * z + fz];
  const at = (x: number, z: number, turn: number, build: () => void) => {
    const keep = [fc, fs, fx, fz];
    const origin = world(x, 0, z), c = Math.cos(turn), s = Math.sin(turn);
    [fc, fs] = [fc * c - fs * s, fc * s + fs * c];
    fx = origin[0]; fz = origin[2];
    build();
    [fc, fs, fx, fz] = keep;
  };
  /** One quad from world-space corners given bottom-left, bottom-right, top-right, top-left as seen from outside. */
  const emit = (sheet: number, face: Face, corners: V3[], uvs: number[][], bay: number, lay: Lay, normals?: V3[], washes?: V3[]) => {
    const [a, b, c] = corners;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - b[0], vy = c[1] - b[1], vz = c[2] - b[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, length = Math.hypot(nx, ny, nz) || 1;
    const normal: V3 = [nx / length, ny / length, nz / length];
    const data = new Float32Array(STRIDE * 4), wash = lay.wash;
    for (let i = 0; i < 4; i += 1) {
      const k = i * STRIDE;
      data.set(corners[i], k); data.set(normals ? normals[i] : normal, k + 3); data.set(uvs[i], k + 6);
      data[k + 8] = bay; data[k + 9] = face.cell[1]; data[k + 10] = face.kind; data[k + 11] = face.seed;
      data.set(face.win, k + 12); data.set(face.look, k + 16); data.set(face.tint, k + 20);
      data.set(washes ? washes[i] : !wash ? ZERO : typeof wash[0] === "number" ? wash as V3 : (wash as [V3, V3])[i < 2 ? 0 : 1], k + 23);
    }
    const cx = (corners[0][0] + corners[2][0]) / 2, cy = (corners[0][1] + corners[2][1]) / 2, cz = (corners[0][2] + corners[2][2]) / 2;
    quads.push({ sheet, mirror: lay.mirror ?? true, at: Math.hypot(cx, cy - 1.6, cz + 9), data });
  };
  /** A wall from (ax, az) to (bx, bz), left to right as seen from outside, with whole bays and floors that line up at `y1`. */
  const wall = (sheet: number, face: Face, ax: number, az: number, bx: number, bz: number, y0: number, y1: number, lay: Lay = {}) => {
    const run = Math.hypot(bx - ax, bz - az), bays = Math.max(1, Math.round(run / face.cell[0]));
    const base = lay.base ?? y1 - Math.ceil((y1 - y0) / face.cell[1] - 1e-6) * face.cell[1];
    const a0 = world(ax, y0, az), b0 = world(bx, y0, bz);
    const u0 = face.kind === 0 ? (a0[0] + a0[2]) * 0.731 : 0;
    emit(sheet, face, [a0, b0, world(bx, y1, bz), world(ax, y1, az)], [[u0, y0 - base], [u0 + run, y0 - base], [u0 + run, y1 - base], [u0, y1 - base]], run / bays, lay);
  };
  /** A horizontal surface, facing up or down. A pair of washes runs from the +z edge to the -z edge of one facing up. */
  const plate = (sheet: number, face: Face, x0: number, z0: number, x1: number, z1: number, y: number, up = true, lay: Lay = {}) => {
    const corners = up ? [world(x0, y, z1), world(x1, y, z1), world(x1, y, z0), world(x0, y, z0)] : [world(x0, y, z0), world(x1, y, z0), world(x1, y, z1), world(x0, y, z1)];
    emit(sheet, face, corners, corners.map((corner) => [corner[0], corner[2]]), face.cell[0], lay);
  };
  /** Light fallen on a roof: a fan of the roof's own surface, brightest in the middle. */
  const pool = (sheet: number, face: Face, x: number, z: number, y: number, radius: number, colour: V3, lay: Lay = {}) => {
    const sides = 12, centre = world(x, y, z);
    for (let i = 0; i < sides; i += 2) {
      const rim = [0, 1, 2].map((k) => { const angle = (i + k) / sides * Math.PI * 2; return world(x + Math.sin(angle) * radius, y, z + Math.cos(angle) * radius); });
      const corners = [centre, rim[0], rim[1], rim[2]];
      emit(sheet, face, corners, corners.map((corner) => [corner[0], corner[2]]), face.cell[0], { mirror: false, ...lay }, undefined, [colour, ZERO, ZERO, ZERO]);
    }
  };
  const one = (wash: Lay["wash"], end: number) => wash && typeof wash[0] !== "number" ? (wash as [V3, V3])[end] : wash;
  /** A box of one material. `skip` drops faces: n s e w for -z +z +x -x, t and b for top and bottom. */
  const slab = (sheet: number, face: Face, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, lay: Lay = {}) => {
    const skip = lay.skip ?? "";
    if (!skip.includes("s")) wall(sheet, face, x0, z1, x1, z1, y0, y1, lay);
    if (!skip.includes("n")) wall(sheet, face, x1, z0, x0, z0, y0, y1, lay);
    if (!skip.includes("e")) wall(sheet, face, x1, z1, x1, z0, y0, y1, lay);
    if (!skip.includes("w")) wall(sheet, face, x0, z0, x0, z1, y0, y1, lay);
    if (!skip.includes("t")) plate(sheet, face, x0, z0, x1, z1, y1, true, { ...lay, wash: one(lay.wash, 1) });
    if (!skip.includes("b")) plate(sheet, face, x0, z0, x1, z1, y0, false, { ...lay, wash: one(lay.wash, 0) });
  };
  /** A building volume: windowed walls on four sides and a roof. */
  const mass = (sheet: number, face: Face, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, lay: Lay & { roof?: Face | null } = {}) => {
    slab(sheet, face, x0, x1, y0, y1, z0, z1, { ...lay, skip: `${lay.skip ?? ""}tb` });
    if (lay.roof) plate(sheet, lay.roof, x0, z0, x1, z1, y1, true, { mirror: lay.mirror });
  };
  /** A round or tapered drum of `sides` flat-shaded or smooth panels, optionally capped. */
  const tube = (sheet: number, face: Face, cx: number, cz: number, r0: number, r1: number, y0: number, y1: number, sides: number, lay: Lay & { cap?: Face | null; smooth?: boolean } = {}) => {
    const lean = (r0 - r1) / (y1 - y0), seg = 2 * Math.PI * Math.max(r0, r1) / sides;
    const bays = Math.max(1, Math.round(seg / face.cell[0]));
    const base = lay.base ?? y1 - Math.ceil((y1 - y0) / face.cell[1] - 1e-6) * face.cell[1];
    const spot = (angle: number, r: number, y: number) => world(cx + Math.sin(angle) * r, y, cz + Math.cos(angle) * r);
    const out = (angle: number): V3 => { const n = world(Math.sin(angle), 0, Math.cos(angle)), l = Math.hypot(1, lean); return [(n[0] - fx) / l, lean / l, (n[2] - fz) / l]; };
    for (let i = 0; i < sides; i += 1) {
      const a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2;
      emit(sheet, face, [spot(a0, r0, y0), spot(a1, r0, y0), spot(a1, r1, y1), spot(a0, r1, y1)],
        [[i * seg, y0 - base], [(i + 1) * seg, y0 - base], [(i + 1) * seg, y1 - base], [i * seg, y1 - base]], seg / bays, lay,
        lay.smooth === false ? undefined : [out(a0), out(a1), out(a1), out(a0)]);
      if (lay.cap) {
        const centre = world(cx, y1, cz), p0 = spot(a0, r1, y1), p1 = spot(a1, r1, y1);
        emit(sheet, lay.cap, [centre, p0, p1, centre], [centre, p0, p1, centre].map((corner) => [corner[0], corner[2]]), 1, { mirror: lay.mirror });
      }
    }
  };
  /** A square bar between two points: lattice members, rails, masts. */
  const bar = (sheet: number, face: Face, from: V3, to: V3, half: number, lay: Lay = {}) => {
    const a = new THREE.Vector3(...world(...from)), b = new THREE.Vector3(...world(...to));
    const along = b.clone().sub(a), run = along.length();
    along.divideScalar(run);
    const side = new THREE.Vector3().crossVectors(along, Math.abs(along.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
    const other = new THREE.Vector3().crossVectors(along, side);
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, o]) => side.clone().multiplyScalar(s * half).addScaledVector(other, o * half));
    for (let i = 0; i < 4; i += 1) {
      const p = ring[(i + 1) % 4], q = ring[i];
      const corners = [a.clone().add(p), a.clone().add(q), b.clone().add(q), b.clone().add(p)].map((v) => [v.x, v.y, v.z] as V3);
      emit(sheet, face, corners, [[0, 0], [half * 2, 0], [half * 2, run], [0, run]], 1, { mirror: false, ...lay });
    }
  };
  /**
   * Relief on one side of a box. `put(u0, u1, y0, y1, out)` stands a block `out` proud of that side,
   * with u running left to right as seen from outside.
   */
  const relief = (x0: number, x1: number, z0: number, z1: number, side: "n" | "s" | "e" | "w", build: (put: (sheet: number, face: Face, u0: number, u1: number, y0: number, y1: number, out: number, lay?: Lay) => void, run: number) => void) => {
    build((sheet, face, u0, u1, y0, y1, out, lay = {}) => {
      const o: Lay = { mirror: false, ...lay };
      if (side === "s") slab(sheet, face, x0 + u0, x0 + u1, y0, y1, z1, z1 + out, { ...o, skip: "n" });
      else if (side === "n") slab(sheet, face, x1 - u1, x1 - u0, y0, y1, z0 - out, z0, { ...o, skip: "s" });
      else if (side === "e") slab(sheet, face, x1, x1 + out, y0, y1, z1 - u1, z1 - u0, { ...o, skip: "w" });
      else slab(sheet, face, x0 - out, x0, y0, y1, z0 + u0, z0 + u1, { ...o, skip: "e" });
    }, side === "n" || side === "s" ? x1 - x0 : z1 - z0);
  };
  const windows = (kind: number, bay: number, storey: number, margin: number, sill: number, head: number, reveal: number, lit: number, warmth: number, tint: V3, seed: number, scale = 0.38): Face =>
    ({ kind, cell: [bay, storey], win: [margin, sill, head, reveal], look: [lit, warmth, 0, scale], tint, seed });
  const plain = (tint: V3, scale = 0.38, gloss = 0.2): Face => ({ kind: 0, cell: [1, 1], win: [0, 0, 0, 0], look: [gloss, 0, 0, scale], tint, seed: 0 });
  const glowing = (tint: V3, gain: number, blink = 0, phase = 0): Face => ({ kind: 6, cell: [1, 1], win: [0, 0, 0, 0], look: [gain, blink, phase, 0], tint, seed: 0 });
  const roofing = (seed: number, tint: V3 = [0.055, 0.055, 0.062]): Face => ({ kind: 5, cell: [1, 1], win: [0, 0, 0, 0], look: [0, 0, 0, 0], tint, seed });
  const WARM: V3 = [1, 0.62, 0.3], COOL: V3 = [0.75, 0.87, 1], TEAL: V3 = [0.27, 0.91, 0.77], AMBER: V3 = [0.9, 0.42, 0.1], PINK: V3 = [1, 0.25, 0.55], RED: V3 = [1, 0.07, 0.04];
  const scaled = (colour: V3, k: number): V3 => [colour[0] * k, colour[1] * k, colour[2] * k];
  const steel = plain([0.2, 0.2, 0.22], 0, 0.5), darkSteel = plain([0.09, 0.09, 0.1], 0, 0.5), aluminium = plain([0.5, 0.52, 0.55], 0, 0.8);
  const stoneTrim = plain([1.1, 1.08, 1.02], 0.3, 0.15), concretePlain = plain([1.25, 1.25, 1.3], 0.3, 0.15), brickPlain = plain([1.55, 1.3, 1.2]);
  const ribbed = plain([0.55, 0.6, 0.66], 0.5, 0.5), louvre = plain([0.3, 0.33, 0.37], 1.1, 0.5), timberTank = plain([0.8, 0.5, 0.3], 0.45, 0.1);
  const far: Lay = { mirror: false };
  const footprints: Array<[number, number, number, number]> = [[43, 61, -600, 600], [-16, 14, -175, -100], [-20, 20, -40, 20]];
  /** Thin walls around a roof, with a coping stone. */
  const parapet = (sheet: number, face: Face, x0: number, x1: number, z0: number, z1: number, y: number, height = 1.1, thick = 0.35, coping: Face | null = stoneTrim) => {
    slab(sheet, face, x0, x1, y, y + height, z1 - thick, z1, { ...far, skip: "b" });
    slab(sheet, face, x0, x1, y, y + height, z0, z0 + thick, { ...far, skip: "b" });
    slab(sheet, face, x0, x0 + thick, y, y + height, z0 + thick, z1 - thick, { ...far, skip: "bns" });
    slab(sheet, face, x1 - thick, x1, y, y + height, z0 + thick, z1 - thick, { ...far, skip: "bns" });
    if (!coping) return;
    const lip = 0.07, c0 = y + height, c1 = c0 + 0.1;
    slab(PLASTER, coping, x0 - lip, x1 + lip, c0, c1, z1 - thick - lip, z1 + lip, far);
    slab(PLASTER, coping, x0 - lip, x1 + lip, c0, c1, z0 - lip, z0 + thick + lip, far);
    slab(PLASTER, coping, x0 - lip, x0 + thick + lip, c0, c1, z0 + thick + lip, z1 - thick - lip, { ...far, skip: "ns" });
    slab(PLASTER, coping, x1 - thick - lip, x1 + lip, c0, c1, z0 + thick + lip, z1 - thick - lip, { ...far, skip: "ns" });
  };
  /** A cooling tower: a ribbed drum on a skid, a dark throat, a lit service lamp. */
  const coolingTower = (x: number, z: number, y: number, radius: number, height: number) => {
    slab(METAL, darkSteel, x - radius * 0.9, x + radius * 0.9, y, y + 0.3, z - radius * 0.9, z + radius * 0.9, { ...far, skip: "b" });
    tube(METAL, ribbed, x, z, radius, radius * 0.92, y + 0.3, y + 0.3 + height, 14, far);
    tube(METAL, aluminium, x, z, radius * 0.8, radius * 0.74, y + 0.3 + height, y + 0.75 + height, 14, { ...far, cap: plain([0.02, 0.02, 0.025], 0) });
  };
  /** A stair bulkhead with a lit doorway on its +z side and the light it throws on the roof. */
  const stairHead = (sheet: number, face: Face, roof: Face, x: number, z: number, y: number, w = 3.4, d = 4.2, h = 2.9) => {
    slab(sheet, face, x, x + w, y, y + h, z, z + d, { ...far, skip: "b" });
    slab(PLASTER, stoneTrim, x - 0.12, x + w + 0.12, y + h, y + h + 0.14, z - 0.12, z + d + 0.12, far);
    slab(METAL, darkSteel, x + w / 2 - 0.5, x + w / 2 + 0.5, y + 0.03, y + 2.1, z + d, z + d + 0.06, { ...far, skip: "nb" });
    slab(METAL, glowing(WARM, 4.5), x + w / 2 - 0.22, x + w / 2 + 0.22, y + 2.28, y + 2.4, z + d, z + d + 0.14, { ...far, skip: "n" });
    pool(sheet, roof, x + w / 2, z + d + 1.1, y + 0.05, 4.2, scaled(WARM, 7));
    halo([x + w / 2, y + 2.3, z + d + 0.3], 0xffb060, 0.7, true);
  };
  /** A row of condensing units. */
  const condensers = (x: number, z: number, y: number, count: number, alongX: boolean) => {
    for (let i = 0; i < count; i += 1) {
      const px = alongX ? x + i * 1.5 : x, pz = alongX ? z : z + i * 1.5;
      slab(METAL, ribbed, px, px + 1.1, y + 0.12, y + 1.05, pz, pz + 1.0, { ...far, skip: "b" });
      tube(METAL, darkSteel, px + 0.55, pz + 0.5, 0.36, 0.36, y + 1.05, y + 1.12, 8, { ...far, cap: plain([0.02, 0.02, 0.025], 0) });
    }
  };
  /** A lattice mast with a blinking beacon. */
  const mast = (x: number, z: number, y: number, height: number, phase: number) => {
    bar(METAL, steel, [x, y, z], [x, y + height, z], height > 14 ? 0.16 : 0.09);
    for (const k of [0.45, 0.7, 0.88]) bar(METAL, steel, [x - 1.1 * (1 - k), y + height * k, z], [x + 1.1 * (1 - k), y + height * k, z], 0.05);
    slab(METAL, glowing(RED, 7, 1.7, phase), x - 0.28, x + 0.28, y + height, y + height + 0.56, z - 0.28, z + 0.28, far);
  };
  /** A cylindrical tank on legs. */
  const tank = (x: number, z: number, y: number, radius: number, height: number, face: Face = ribbed) => {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bar(METAL, steel, [x + a * radius * 0.7, y, z + b * radius * 0.7], [x + a * radius * 0.62, y + 1.2, z + b * radius * 0.62], 0.07);
    tube(METAL, face, x, z, radius, radius, y + 1.2, y + 1.2 + height, 16, far);
    tube(METAL, steel, x, z, radius * 1.04, 0.15, y + 1.2 + height, y + 1.2 + height + radius * 0.5, 16, far);
  };
  /** A light on a roof: a short post, a lamp head and the pool under it. */
  const roofLamp = (sheet: number, roof: Face, x: number, z: number, y: number, colour: V3, hex: number) => {
    bar(METAL, steel, [x, y, z], [x, y + 3.2, z], 0.05);
    slab(METAL, glowing(colour, 5), x - 0.2, x + 0.2, y + 3.2, y + 3.3, z - 0.12, z + 0.12, far);
    pool(sheet, roof, x, z, y + 0.05, 5.5, scaled(colour, 8));
    halo([x, y + 3.15, z], hex, 0.7, true);
  };

  // A: the brick loft building across the lane, left of the gap. Six storeys show above our deck.
  {
    const x0 = -32, x1 = -8, z0 = -60, z1 = -44, top = 21;
    footprints.push([x0, x1, z0, z1]);
    const loft = windows(1, 3.0, 3.5, 0.74, 0.95, 2.82, 0.26, 0.44, 0.82, [1.55, 1.3, 1.2], 11);
    const partyWall = windows(1, 4.0, 3.5, 1.35, 1.1, 2.6, 0.26, 0.22, 0.8, [1.3, 1.12, 1.05], 12);
    wall(BRICK, loft, x0, z1, x1, z1, STREET, top);
    wall(BRICK, partyWall, x1, z1, x1, z0, STREET, top);
    wall(BRICK, partyWall, x0, z0, x0, z1, STREET, top);
    wall(BRICK, loft, x1, z0, x0, z0, STREET, top);
    const loftRoof = roofing(3);
    plate(BRICK, loftRoof, x0, z0, x1, z1, top);
    for (const side of ["s", "e"] as const) relief(x0, x1, z0, z1, side, (put, run) => {
      const bays = side === "s" ? 8 : 4, bay = run / bays;
      for (let i = 0; i <= bays; i += 1) put(BRICK, brickPlain, i * bay - 0.31, i * bay + 0.31, -10, top - 0.55, 0.24);
      for (const y of [3.36, 10.36]) put(PLASTER, stoneTrim, -0.36, run + 0.36, y, y + 0.28, 0.33);
      // Cornice over the top windows: a frieze, a row of dentils, the projecting shelf.
      put(PLASTER, stoneTrim, -0.38, run + 0.38, top - 0.55, top - 0.25, 0.32);
      put(PLASTER, stoneTrim, -0.68, run + 0.68, top + 0.05, top + 0.33, 0.7);
      if (high) for (let i = 0; i < Math.round((run + 0.6) / 0.62); i += 1) put(PLASTER, stoneTrim, -0.3 + i * 0.62, -0.3 + i * 0.62 + 0.3, top - 0.25, top + 0.05, 0.5);
      else put(PLASTER, stoneTrim, -0.4, run + 0.4, top - 0.25, top + 0.05, 0.46);
    });
    parapet(BRICK, brickPlain, x0, x1, z0, z1, top, 1.5, 0.4);
    // Fire escape on the sixth and seventh bays: landings, stairs, rails.
    {
      const u0 = x0 + 15.35, u1 = x0 + 20.65, z = z1 + 0.26, out = 1.2;
      for (let j = 0; j <= 5; j += 1) {
        const y = j * 3.5 + 0.6;
        slab(METAL, darkSteel, u0, u1, y - 0.07, y, z, z + out, far);
        for (const end of [u0, u1]) bar(METAL, darkSteel, [end, y - 1.0, z - 0.02], [end, y - 0.04, z + out - 0.05], 0.035);
        for (const h of [0.55, 1.05]) {
          bar(METAL, darkSteel, [u0, y + h, z + out], [u1, y + h, z + out], 0.03);
          for (const end of [u0, u1]) bar(METAL, darkSteel, [end, y + h, z + 0.04], [end, y + h, z + out], 0.03);
        }
        for (let i = 0; i <= 8; i += 1) if (high || i % 2 === 0) bar(METAL, darkSteel, [u0 + i * (u1 - u0) / 8, y, z + out], [u0 + i * (u1 - u0) / 8, y + 1.05, z + out], 0.018);
        if (j === 5) continue;
        const from = j % 2 ? u0 + 0.6 : u1 - 0.6, to = j % 2 ? u1 - 1.0 : u0 + 1.0;
        for (const s of [0.42, 0.98]) bar(METAL, darkSteel, [from, y, z + s], [to, y + 3.5, z + s], 0.04);
        bar(METAL, darkSteel, [from, y + 1.0, z + 0.98], [to, y + 4.5, z + 0.98], 0.025);
        if (high) for (let i = 1; i < 12; i += 1) slab(METAL, darkSteel, from + (to - from) * i / 12 - 0.13, from + (to - from) * i / 12 + 0.13, y + 3.5 * i / 12 - 0.02, y + 3.5 * i / 12 + 0.02, z + 0.44, z + 0.96, { ...far, skip: "ns" });
      }
      // The drop ladder and its counterweight.
      bar(METAL, darkSteel, [u0 + 0.4, -3, z + out + 0.05], [u0 + 0.4, 0.6, z + out + 0.05], 0.03);
      bar(METAL, darkSteel, [u0 + 0.85, -3, z + out + 0.05], [u0 + 0.85, 0.6, z + out + 0.05], 0.03);
    }
    const roof = top;
    // Water tower: staves, hoops, a conical cap, a ladder.
    {
      const tx = -27, tz = -55.5, legs = 5.2, radius = 2.25;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        bar(METAL, steel, [tx + a * 1.7, roof, tz + b * 1.7], [tx + a * 1.5, roof + legs, tz + b * 1.5], 0.1);
      }
      for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
        bar(METAL, steel, [tx + a * 1.6, roof + 2.6, tz + b * 1.6], [tx + c * 1.6, roof + 2.6, tz + d * 1.6], 0.06);
        bar(METAL, steel, [tx + a * 1.6, roof + 2.6, tz + b * 1.6], [tx + c * 1.5, roof + legs, tz + d * 1.5], 0.045);
      }
      slab(METAL, steel, tx - 2.1, tx + 2.1, roof + legs, roof + legs + 0.22, tz - 2.1, tz + 2.1, far);
      tube(METAL, timberTank, tx, tz, radius, radius * 0.95, roof + legs + 0.22, roof + legs + 4.4, 20, far);
      for (const h of [0.5, 1.4, 2.4, 3.4, 4.1]) tube(METAL, darkSteel, tx, tz, radius * (1 - 0.012 * h) + 0.04, radius * (1 - 0.012 * h) + 0.04, roof + legs + 0.16 + h, roof + legs + 0.26 + h, 20, far);
      tube(METAL, plain([0.35, 0.3, 0.26], 0.45, 0.3), tx, tz, radius * 1.08, 0.12, roof + legs + 4.4, roof + legs + 5.9, 20, far);
      for (const off of [-0.2, 0.2]) bar(METAL, steel, [tx + radius + 0.12, roof, tz + off], [tx + radius + 0.12, roof + legs + 4.3, tz + off], 0.03);
    }
    // Chimney stacks, the stair head, a lit lantern over the stair, vents.
    for (const [cx, cz] of [[-30.4, -46.5], [-12.4, -57.6], [-18.5, -58.2]]) {
      slab(BRICK, brickPlain, cx - 0.55, cx + 0.55, roof, roof + 3.4, cz - 0.45, cz + 0.45, { ...far, skip: "b" });
      slab(PLASTER, stoneTrim, cx - 0.66, cx + 0.66, roof + 3.4, roof + 3.56, cz - 0.56, cz + 0.56, far);
      for (const o of [-0.26, 0.26]) tube(BRICK, plain([1.1, 0.75, 0.6]), cx + o, cz, 0.16, 0.14, roof + 3.56, roof + 4.2, 8, far);
    }
    stairHead(BRICK, brickPlain, loftRoof, -14.5, -54.5, roof);
    slab(METAL, glowing([1, 0.74, 0.42], 1.5), -21.6, -19.2, roof + 0.5, roof + 1.0, -52.6, -50.2, { ...far, skip: "b" });
    slab(BRICK, brickPlain, -21.8, -19.0, roof, roof + 0.5, -52.8, -50.0, { ...far, skip: "b" });
    for (const k of [1, 2]) bar(METAL, darkSteel, [-21.6 + k * 0.8, roof + 1.02, -52.7], [-21.6 + k * 0.8, roof + 1.02, -50.1], 0.03);
    condensers(-12.8, -49.8, roof, 3, false);
    roofLamp(BRICK, loftRoof, -23.2, -48.4, roof, WARM, 0xffa860);
  }

  // B: a glass office tower right of the gap, close enough to read the ceilings.
  {
    const x0 = 5, x1 = 29, z0 = -67, z1 = -47, top = 52, band0 = 24.7, band1 = 28.6;
    footprints.push([x0, x1, z0, z1]);
    const office = windows(2, 1.5, 3.9, 0.04, 0.95, 3.4, 0.07, 0.52, 0.3, [0.5, 0.72, 0.8], 23);
    mass(METAL, office, x0, x1, z0, z1, STREET, band0, { base: band0 - 20 * 3.9 });
    mass(METAL, office, x0, x1, z0, z1, band1, top, { base: band1, roof: roofing(5) });
    // A recessed plant floor splits the shaft: louvres, a soffit, and the tenant's name in lights.
    const inset = 0.7, signGlow = scaled(AMBER, 0.55);
    slab(METAL, louvre, x0 + inset, x1 - inset, band0, band1, z0 + inset, z1 - inset, { skip: "tb", wash: [signGlow, scaled(AMBER, 0.2)] });
    plate(METAL, aluminium, x0, z0, x1, z1, band1, false, { wash: scaled(AMBER, 0.35) });
    plate(METAL, roofing(6), x0, z0, x1, z1, band0, true);
    for (let i = 0; i <= 8; i += 1) slab(METAL, aluminium, x0 + inset + 0.4 + i * (x1 - x0 - 2 * inset - 0.8) / 8 - 0.09, x0 + inset + 0.4 + i * (x1 - x0 - 2 * inset - 0.8) / 8 + 0.09, band0, band1, z1 - inset, z1 - 0.12, { ...far, skip: "tbn" });
    // Aluminium fins every second bay, on the two sides that face the range.
    for (const side of ["s", "w"] as const) relief(x0, x1, z0, z1, side, (put, run) => {
      const count = Math.round(run / 3);
      for (let i = 0; i <= count; i += 1) {
        const u = Math.min(run - 0.07, Math.max(0.07, i * run / count));
        put(METAL, aluminium, u - 0.07, u + 0.07, -12, band0, 0.42);
        put(METAL, aluminium, u - 0.07, u + 0.07, band1, top + 1.3, 0.42);
      }
    });
    // A tube of light up the corner that faces the firing line, on its post.
    slab(METAL, darkSteel, x0 - 0.36, x0, -12, top + 1.3, z1, z1 + 0.36, { ...far, skip: "enb" });
    slab(METAL, glowing(TEAL, 2.4), x0 - 0.5, x0 - 0.36, -12, band0, z1 + 0.36, z1 + 0.5, far);
    slab(METAL, glowing(TEAL, 2.4), x0 - 0.5, x0 - 0.36, band1, top + 1.3, z1 + 0.36, z1 + 0.5, far);
    // Crown: a glass screen, a plant enclosure, cooling towers, a mast.
    parapet(METAL, plain([0.16, 0.2, 0.23], 0, 0.9), x0, x1, z0, z1, top, 1.3, 0.2, null);
    slab(METAL, glowing(COOL, 1.6), x0 - 0.05, x1 + 0.05, top + 1.3, top + 1.42, z1 - 0.2, z1 + 0.05, far);
    slab(METAL, glowing(COOL, 1.6), x0 - 0.05, x0 + 0.2, top + 1.3, top + 1.42, z0, z1 - 0.2, { ...far, skip: "ns" });
    slab(METAL, louvre, x0 + 4, x1 - 4, top, top + 5.2, z0 + 4, z1 - 4, { skip: "b", wash: [scaled(COOL, 0.25), [0, 0, 0]] });
    for (const cx of [x0 + 8, x0 + 12.4, x0 + 16.8]) coolingTower(cx, z0 + 10, top + 5.2, 1.7, 2.3);
    mast(x1 - 6.5, z0 + 7, top + 5.2, 16, 0.4);
  }

  // C: a concrete slab block behind the loft building: ribbon windows, sun shades, a video wall.

  {
    const x0 = -41, x1 = -9, z0 = -100, z1 = -70, top = 64;
    footprints.push([x0, x1, z0, z1]);
    const block = windows(3, 3.2, 3.3, 0.06, 1.05, 2.8, 0.16, 0.46, 0.62, [1.25, 1.25, 1.3], 37, 0.3);
    const stair = windows(1, 1.6, 3.3, 0.35, 0.4, 2.9, 0.2, 2.2, 0.12, [1.25, 1.25, 1.3], 38, 0.3);
    wall(CONCRETE, block, x0, z1, x1, z1, STREET, top);
    wall(CONCRETE, stair, x1, z1, x1, z1 - 3.2, STREET, top);
    wall(CONCRETE, block, x1, z1 - 3.2, x1, z0, STREET, top);
    wall(CONCRETE, block, x0, z0, x0, z1, STREET, top);
    wall(CONCRETE, block, x1, z0, x0, z0, STREET, top);
    plate(CONCRETE, roofing(8), x0, z0, x1, z1, top);
    relief(x0, x1, z0, z1, "s", (put, run) => {
      const su0 = screenRect.x0 - x0 - 0.9, su1 = screenRect.x1 - x0 + 0.9;
      for (let floor = 0; floor < 17; floor += 1) {
        const y = top - (floor + 1) * 3.3 + 2.86;
        if (y + 0.2 > screenRect.y0 - 0.6 && y < screenRect.y1 + 0.6) { put(CONCRETE, concretePlain, -0.25, su0, y, y + 0.16, 0.8); put(CONCRETE, concretePlain, su1, run + 0.25, y, y + 0.16, 0.8); }
        else put(CONCRETE, concretePlain, -0.25, run + 0.25, y, y + 0.16, 0.8);
      }
      for (const u of [0, run / 2 - 9.6, run]) put(CONCRETE, concretePlain, u - 0.22, u + 0.22, -10, top + 1.2, 1.05);
      // The video wall's cabinet and the brackets it hangs from.
      put(METAL, darkSteel, su0 + 0.5, su1 - 0.5, screenRect.y0 - 0.4, screenRect.y1 + 0.4, 0.52);
      for (const u of [su0 + 2, (su0 + su1) / 2, su1 - 2]) put(METAL, steel, u - 0.15, u + 0.15, screenRect.y1 + 0.4, screenRect.y1 + 1.5, 0.3);
    });
    relief(x0, x1, z0, z1, "e", (put, run) => {
      for (let floor = 0; floor < 17; floor += 1) put(CONCRETE, concretePlain, 3.4, run + 0.25, top - (floor + 1) * 3.3 + 2.86, top - (floor + 1) * 3.3 + 3.02, 0.8);
      for (const u of [0, 3.3, run]) put(CONCRETE, concretePlain, u - 0.22, u + 0.22, -10, top + 1.2, 1.05);
    });
    parapet(CONCRETE, concretePlain, x0, x1, z0, z1, top, 1.2, 0.3);
    slab(CONCRETE, concretePlain, x0 + 4, x0 + 13, top, top + 4.2, z0 + 5, z0 + 13, { skip: "b" });
    slab(CONCRETE, concretePlain, x1 - 9, x1 - 2.5, top, top + 3.2, z0 + 16, z0 + 23, { skip: "b" });
    tank(x0 + 17.5, z0 + 9, top, 1.9, 3.2);
    tank(x0 + 22.5, z0 + 9.4, top, 1.9, 3.2);
    mast(x0 + 8, z0 + 9, top + 4.2, 11, 2.1);
    // The lattice the roof sign stands on, at the roof edge so that both its lines clear the parapet from the firing line.
    for (let i = 0; i <= 6; i += 1) {
      const x = -34 + i * 3.1;
      bar(METAL, steel, [x, top, z1 - 0.45], [x, top + 7.6, z1 - 0.45], 0.09);
      bar(METAL, steel, [x, top + 6.8, z1 - 0.45], [x, top, z1 - 4.05], 0.06);
    }
    for (const y of [2.6, 7.3]) bar(METAL, steel, [-34.3, top + y, z1 - 0.45], [-15.1, top + y, z1 - 0.45], 0.07);
  }

  // D: a stone tower behind the glass one, stepped back twice, its crown floodlit.
  {
    const x0 = 6, x1 = 32, z0 = -104, z1 = -78, top = 86;
    footprints.push([x0, x1, z0, z1]);
    const stone = windows(1, 1.7, 3.6, 0.44, 0.7, 3.0, 0.3, 0.36, 0.72, [1.45, 1.36, 1.2], 41, 0.3);
    const stonePlain = plain([1.45, 1.36, 1.2], 0.3, 0.15);
    const flood: [V3, V3] = [scaled(WARM, 1.5), scaled(WARM, 0.12)];
    mass(PLASTER, stone, x0, x1, z0, z1, STREET, top, { roof: roofing(9) });
    mass(PLASTER, stone, x0 + 3, x1 - 3, z0 + 3, z1 - 3, top, top + 14.4, { roof: roofing(10), base: top, wash: flood });
    mass(PLASTER, stone, x0 + 7, x1 - 7, z0 + 7, z1 - 7, top + 14.4, top + 25.2, { roof: roofing(12), base: top + 14.4, wash: flood });
    slab(PLASTER, stonePlain, x0 + 10.4, x1 - 10.4, top + 25.2, top + 30, z0 + 10.4, z1 - 10.4, { skip: "b", wash: flood });
    tube(METAL, plain([0.4, 0.5, 0.46], 0.6, 0.6), (x0 + x1) / 2, (z0 + z1) / 2, 2.4, 0.2, top + 30, top + 41, 8, { wash: [scaled(WARM, 0.8), [0, 0, 0]] });
    mast((x0 + x1) / 2, (z0 + z1) / 2, top + 41, 9, 1.3);
    for (const side of ["s", "w", "e"] as const) relief(x0, x1, z0, z1, side, (put, run) => {
      const count = Math.round(run / 3.4);
      for (let i = 0; i <= count; i += 1) put(PLASTER, stonePlain, i * run / count - 0.42, i * run / count + 0.42, 20, top + 1.6, 0.55, i % 2 ? {} : { wash: [[0, 0, 0], scaled(WARM, 0.25)] });
      put(PLASTER, stonePlain, -0.5, run + 0.5, top - 0.3, top + 0.5, 0.8);
    });
    for (const [inset, y] of [[3, top + 14.4], [7, top + 25.2]]) for (const side of ["s", "w"] as const) relief(x0 + inset, x1 - inset, z0 + inset, z1 - inset, side, (put, run) => {
      const count = Math.max(2, Math.round(run / 3.4));
      for (let i = 0; i <= count; i += 1) put(PLASTER, stonePlain, i * run / count - 0.36, i * run / count + 0.36, y - (inset === 3 ? 14.4 : 10.8), y + 1.4, 0.45, { wash: flood });
    });
  }

  // E: a tower going up beyond the expressway: bare frame, open floors, a hoist, two cranes.

  {
    const { x0, x1, z0, z1, top } = site;
    footprints.push([x0, x1, z0, z1]);
    const frameFace = windows(4, 6.0, 3.6, 0.38, 0.02, 3.12, 0, 0.16, 0.2, [1.5, 1.5, 1.52], 53, 0.3);
    mass(CONCRETE, frameFace, x0, x1, z0, z1, STREET, top, { roof: roofing(13, [0.2, 0.2, 0.2]) });
    // Columns and starter bars stand above the last slab; the core is two floors ahead.
    for (let i = 0; i <= 4; i += 1) for (let j = 0; j <= 4; j += 1) {
      if (i > 0 && i < 4 && j > 0 && j < 4) continue;
      const x = x0 + 0.4 + i * (x1 - x0 - 0.8) / 4, z = z0 + 0.4 + j * (z1 - z0 - 0.8) / 4;
      slab(CONCRETE, concretePlain, x - 0.38, x + 0.38, top, top + 3.2, z - 0.38, z + 0.38, { ...far, skip: "b" });
      for (const [a, b] of [[-0.25, -0.25], [0.25, 0.25]]) bar(METAL, plain([0.5, 0.22, 0.1], 0), [x + a, top + 3.2, z + b], [x + a, top + 4.3, z + b], 0.025);
    }
    slab(CONCRETE, concretePlain, x0 + 8, x1 - 8, top, top + 8.6, z0 + 7, z1 - 9, { skip: "b", wash: [scaled(COOL, 0.6), [0, 0, 0]] });
    slab(PLASTER, plain([1.3, 0.95, 0.5], 0.2), x0 + 7.9, x1 - 7.9, top + 7.4, top + 8.7, z1 - 9, z1 - 8.86, { ...far, skip: "n" });
    // Site lights on poles at the slab edge, and the pools they throw.
    for (const [lx, lz] of [[x0 + 1.5, z1 - 1.5], [x1 - 1.5, z1 - 1.5], [x0 + 1.5, z0 + 6]]) {
      bar(METAL, steel, [lx, top, lz], [lx, top + 4.4, lz], 0.06);
      slab(METAL, glowing(COOL, 9), lx - 0.3, lx + 0.3, top + 4.2, top + 4.5, lz - 0.1, lz + 0.1, far);
      halo([lx, top + 4.35, lz], 0xe6f0ff, 0.9, true);
    }
    // The hoist up the face toward us: a lattice mast, ties, a lit cage.
    const hx = x0 - 1.3, hz = z1 - 6;
    for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) bar(METAL, plain([0.75, 0.5, 0.1], 0), [hx + a, -14, hz + b], [hx + a, top + 6, hz + b], 0.06);
    for (let y = -12; y < top + 5; y += 2.4) {
      bar(METAL, plain([0.75, 0.5, 0.1], 0), [hx - 0.6, y, hz + 0.6], [hx + 0.6, y + 2.4, hz + 0.6], 0.035);
      bar(METAL, plain([0.75, 0.5, 0.1], 0), [hx - 0.6, y, hz - 0.6], [hx - 0.6, y + 2.4, hz + 0.6], 0.035);
      if (Math.round(y / 2.4) % 3 === 0) bar(METAL, steel, [hx + 0.6, y, hz], [x0, y, hz], 0.05);
    }
    slab(METAL, plain([0.6, 0.6, 0.62], 0, 0.6), hx - 2.1, hx - 0.7, 38.2, 40.9, hz - 0.9, hz + 0.9, far);
    slab(METAL, glowing(COOL, 3.5), hx - 2.14, hx - 2.1, 39.5, 40.5, hz - 0.6, hz + 0.6, { ...far, skip: "e" });
    // A scaffold with debris netting on the lower floors facing the avenue.
    relief(x0, x1, z0, z1, "w", (put, run) => {
      const reach = run * 0.6;
      for (let i = 0; i <= 6; i += 1) put(METAL, steel, i * reach / 6 - 0.04, i * reach / 6 + 0.04, -14, 22, 1.25);
      for (let y = -12.4; y < 22; y += 2.0) put(METAL, plain([0.5, 0.38, 0.22], 0.4), 0, reach, y, y + 0.06, 1.25);
      put(METAL, plain([0.05, 0.3, 0.2], 0.9, 0.05), 0.3, reach * 0.6, -8, 20, 1.34, { wash: [scaled(WARM, 0.25), [0, 0, 0]] });
      put(METAL, plain([0.08, 0.2, 0.42], 0.9, 0.05), reach * 0.6, reach - 0.3, 2, 20, 1.34);
    });
  }

  // G: dark glass with light running up its fins, down range to the left.
  {
    const x0 = -63, x1 = -37, z0 = -76, z1 = -50, top = 92;
    footprints.push([x0, x1, z0, z1]);
    const dark = windows(2, 1.6, 4.0, 0.04, 0.7, 3.5, 0.06, 0.34, 0.15, [0.34, 0.4, 0.56], 61);
    mass(METAL, dark, x0, x1, z0, z1, STREET, top, { roof: roofing(14) });
    for (const side of ["s", "e"] as const) relief(x0, x1, z0, z1, side, (put, run) => {
      const count = Math.round(run / 6.5);
      for (let i = 0; i <= count; i += 1) {
        const u = Math.min(run - 0.2, Math.max(0.2, i * run / count));
        put(METAL, darkSteel, u - 0.2, u + 0.2, 0, top + 3.5, 0.7);
        put(METAL, glowing(i % 2 ? PINK : TEAL, 2.2), u - 0.09, u + 0.09, 22, top + 3.5, 0.78);
      }
    });
    parapet(METAL, plain([0.1, 0.12, 0.16], 0, 0.9), x0, x1, z0, z1, top, 3.5, 0.3, null);
    slab(METAL, louvre, x0 + 5, x1 - 5, top, top + 6, z0 + 5, z1 - 5, { skip: "b" });
    mast(x0 + 8, z1 - 8, top + 6, 20, 3.3);
  }

  // K: the tower that stands over the plant room: stone piers, three setbacks, a lit lantern.
  {
    const x0 = -66, x1 = -40, z0 = -40, z1 = -14, top = 84;
    footprints.push([x0, x1, z0, z1]);
    const stone = windows(1, 2.1, 3.7, 0.5, 0.75, 3.05, 0.3, 0.4, 0.86, [1.3, 1.16, 1.02], 67, 0.3);
    const stonePlain = plain([1.3, 1.16, 1.02], 0.3, 0.15);
    const flood: [V3, V3] = [scaled([1, 0.72, 0.42], 1.4), scaled(WARM, 0.1)];
    mass(PLASTER, stone, x0, x1, z0, z1, STREET, top, { roof: roofing(15) });
    mass(PLASTER, stone, x0 + 3.5, x1 - 3.5, z0 + 3.5, z1 - 3.5, top, top + 14.8, { roof: roofing(16), base: top, wash: flood });
    mass(PLASTER, stone, x0 + 7.5, x1 - 7.5, z0 + 7.5, z1 - 7.5, top + 14.8, top + 25.9, { roof: roofing(17), base: top + 14.8, wash: flood });
    // The lantern: a glazed room at the top, always lit.
    const lantern = windows(2, 1.1, 5.5, 0.05, 0.3, 5.2, 0.05, 3, 0.95, [1, 0.85, 0.6], 68);
    mass(METAL, lantern, x0 + 10, x1 - 10, z0 + 10, z1 - 10, top + 25.9, top + 31.4, { roof: roofing(18), base: top + 25.9 });
    tube(METAL, plain([0.3, 0.42, 0.38], 0.6, 0.6), (x0 + x1) / 2, (z0 + z1) / 2, 3.6, 0.15, top + 31.4, top + 44, 8, { wash: [scaled(WARM, 0.7), [0, 0, 0]] });
    mast((x0 + x1) / 2, (z0 + z1) / 2, top + 44, 8, 4.4);
    for (const side of ["e", "s", "n"] as const) relief(x0, x1, z0, z1, side, (put, run) => {
      const count = Math.round(run / 4.2);
      for (let i = 0; i <= count; i += 1) put(PLASTER, stonePlain, i * run / count - 0.5, i * run / count + 0.5, 12, top + 2, 0.7);
      for (const y of [top - 22.4, top - 0.4]) put(PLASTER, stonePlain, -0.75, run + 0.75, y, y + 0.7, 0.95);
    });
    for (const [inset, y0, y1] of [[3.5, top, top + 14.8], [7.5, top + 14.8, top + 25.9]]) for (const side of ["e", "s", "n"] as const) relief(x0 + inset, x1 - inset, z0 + inset, z1 - inset, side, (put, run) => {
      const count = Math.max(2, Math.round(run / 4.2));
      for (let i = 0; i <= count; i += 1) put(PLASTER, stonePlain, i * run / count - 0.42, i * run / count + 0.42, y0, y1 + 1.6, 0.5, { wash: flood });
    });
  }

  // M: a ribbon-window office slab beyond the expressway, sun shades at every floor.
  {
    const x0 = 64, x1 = 90, z0 = -36, z1 = -8, top = 86;
    footprints.push([x0, x1, z0, z1]);
    const ribbon = windows(3, 3.0, 3.8, 0.05, 1.0, 3.0, 0.14, 0.5, 0.4, [1.1, 1.12, 1.2], 71, 0.3);
    mass(CONCRETE, ribbon, x0, x1, z0, z1, STREET, top, { roof: roofing(19) });
    for (const side of ["w", "s"] as const) relief(x0, x1, z0, z1, side, (put, run) => {
      for (let floor = 0; floor < 19; floor += 1) put(CONCRETE, concretePlain, -0.3, run + 0.3, top - floor * 3.8 - 0.74, top - floor * 3.8 - 0.56, 0.9);
      for (const u of [0, run]) put(CONCRETE, concretePlain, u - 0.3, u + 0.3, 6, top + 1.4, 1.1);
    });
    parapet(CONCRETE, concretePlain, x0, x1, z0, z1, top, 1.4, 0.3);
    slab(METAL, louvre, x0 + 6, x1 - 6, top, top + 5, z0 + 6, z1 - 6, { skip: "b" });
    for (const cz of [z0 + 9, z0 + 14, z0 + 19]) coolingTower(x0 + 4, cz, top, 1.5, 2.2);
    mast(x1 - 8, z0 + 9, top + 5, 14, 5.2);
    // Rails for the sign on the face toward the range.
    relief(x0, x1, z0, z1, "w", (put) => put(METAL, plain([0.03, 0.03, 0.035], 0, 0.3), 5.6, 22.4, 41.4, 46.6, 0.94, { wash: scaled([1, 0.42, 0.24], 0.5) }));
    for (const y of [42.5, 45.5]) bar(METAL, steel, [63.0, y, -29.8], [63.0, y, -14.2], 0.05);
  }

  // The -x side: a hotel's podium roof with a lit pool, the apartment tower behind it.
  {
    const x0 = -72, x1 = -40, z0 = -6, z1 = 26, top = -7;
    footprints.push([x0, x1, z0, z1], [-106, -76, -12, 20]);
    const podium = windows(3, 3.4, 4.2, 0.06, 0.6, 3.5, 0.14, 0.7, 0.7, [1.2, 1.12, 1.0], 73, 0.3);
    const terrace = roofing(20, [0.11, 0.1, 0.09]);
    mass(PLASTER, podium, x0, x1, z0, z1, STREET, top, { roof: terrace });
    parapet(PLASTER, plain([1.2, 1.12, 1.0], 0.3), x0, x1, z0, z1, top, 1.1, 0.35);
    // The pool, its lit water, the deck round it, loungers and umbrellas.
    slab(PLASTER, stoneTrim, -66, -49, top, top + 0.42, 3, 12, { ...far, skip: "b" });
    slab(METAL, glowing([0.1, 0.85, 0.9], 1.5), -65.2, -49.8, top + 0.3, top + 0.47, 3.8, 11.2, { ...far, skip: "bnsew" });
    for (let i = 0; i < 6; i += 1) slab(PLASTER, plain([1.4, 1.36, 1.3], 0), -64 + i * 2.6, -63.2 + i * 2.6, top + 0.25, top + 0.4, 13.2, 15.2, { ...far, skip: "b" });
    for (const ux of [-61.5, -53.5]) { bar(METAL, steel, [ux, top, 16.5], [ux, top + 2.6, 16.5], 0.04); tube(PLASTER, plain([1.2, 0.5, 0.3], 0), ux, 16.5, 1.7, 0.1, top + 2.3, top + 2.9, 8, far); }
    stairHead(PLASTER, plain([1.2, 1.12, 1.0], 0.3), terrace, -47.5, 14.5, top);
    for (const lx of [-68.5, -46.5]) roofLamp(PLASTER, terrace, lx, 7.5, top, [0.4, 0.95, 0.9], 0x8ef5e3);
    for (const cx of [-66, -61.5]) coolingTower(cx, 21.5, top, 1.6, 2.3);
    condensers(-56, 22, top, 5, true);
    // The apartment tower.
    const flats = windows(1, 3.4, 3.1, 0.7, 0.5, 2.55, 0.2, 0.5, 0.88, [1.36, 1.2, 1.05], 79, 0.3);
    mass(PLASTER, flats, -106, -76, -12, 20, STREET, 78, { roof: roofing(21) });
    relief(-106, -76, -12, 20, "e", (put, run) => {
      for (let floor = 0; floor < 22; floor += 1) for (const u of [3.4, 13.6, 23.8]) {
        const y = 78 - floor * 3.1 - 2.7;
        put(CONCRETE, concretePlain, u, u + 4.8, y, y + 0.16, 1.5);
        put(METAL, plain([0.14, 0.2, 0.24], 0, 0.9), u + 0.05, u + 4.75, y + 0.16, y + 1.15, 1.45, { skip: "tb" });
      }
    });
    parapet(PLASTER, plain([1.36, 1.2, 1.05], 0.3), -106, -76, -12, 20, 78, 1.2, 0.3);
    slab(PLASTER, plain([1.36, 1.2, 1.05], 0.3), -98, -88, 78, 82.5, -4, 8, { skip: "b" });
    mast(-93, 2, 82.5, 12, 0.9);
  }

  // The +x side beyond the expressway: a low roof to look down on.
  {
    const x0 = 64, x1 = 100, z0 = -2, z1 = 30, top = -9;
    footprints.push([x0, x1, z0, z1]);
    const shed = windows(3, 4.0, 4.4, 0.08, 1.2, 3.4, 0.14, 0.3, 0.3, [1.1, 1.1, 1.15], 83, 0.3);
    const shedRoof = roofing(22);
    mass(CONCRETE, shed, x0, x1, z0, z1, STREET, top, { roof: shedRoof });
    parapet(CONCRETE, concretePlain, x0, x1, z0, z1, top, 0.9, 0.3);
    for (const [cx, cz] of [[72, 6], [77, 6], [82, 6]]) coolingTower(cx, cz, top, 1.9, 2.6);
    slab(METAL, ribbed, 70, 96, top + 0.6, top + 1.5, 12.5, 13.6, { ...far, skip: "b" });
    for (let i = 0; i < 6; i += 1) slab(METAL, darkSteel, 71 + i * 4.8, 71.2 + i * 4.8, top, top + 0.6, 12.6, 13.5, { ...far, skip: "tb" });
    // North lights: a saw-tooth of glazed strips glowing from the hall below.
    for (let i = 0; i < 5; i += 1) {
      slab(CONCRETE, concretePlain, 70, 94, top, top + 1.3, 17 + i * 2.5, 17.3 + i * 2.5, { ...far, skip: "b" });
      slab(METAL, glowing([1, 0.8, 0.55], 1.3), 70.3, 93.7, top + 0.2, top + 1.2, 17.3 + i * 2.5, 17.36 + i * 2.5, { ...far, skip: "bn" });
    }
    stairHead(CONCRETE, concretePlain, shedRoof, 92, 3, top);
    roofLamp(CONCRETE, shedRoof, 88, 9, top, WARM, 0xffa860);
  }

  // Behind the stair core: a hotel with balconies, and a bronze glass tower.
  {
    const x0 = -30, x1 = -2, z0 = 44, z1 = 70, top = 60;
    footprints.push([x0, x1, z0, z1]);
    const rooms = windows(1, 3.5, 3.2, 0.45, 0.12, 2.5, 0.12, 0.56, 0.9, [1.3, 1.2, 1.08], 89, 0.3);
    mass(PLASTER, rooms, x0, x1, z0, z1, STREET, top, { roof: roofing(23) });
    relief(x0, x1, z0, z1, "n", (put, run) => {
      for (let floor = 0; floor < 15; floor += 1) {
        const y = top - (floor + 1) * 3.2 - 0.12;
        put(CONCRETE, concretePlain, -0.2, run + 0.2, y, y + 0.18, 1.5);
        put(METAL, plain([0.15, 0.2, 0.22], 0, 0.9), -0.15, run + 0.15, y + 0.18, y + 1.2, 1.44, { skip: "tb" });
      }
      for (let i = 0; i <= 8; i += 1) put(PLASTER, plain([1.3, 1.2, 1.08], 0.3), i * run / 8 - 0.12, i * run / 8 + 0.12, 8, top + 1.2, 1.56);
    });
    parapet(PLASTER, plain([1.3, 1.2, 1.08], 0.3), x0, x1, z0, z1, top, 1.2, 0.3);
    slab(PLASTER, plain([1.3, 1.2, 1.08], 0.3), x0 + 9, x1 - 9, top, top + 4, z0 + 9, z1 - 8, { skip: "b" });
    // The sign's lattice stands at the roof edge, or the balconies below would hide the name from the range.
    for (let i = 0; i <= 5; i += 1) { bar(METAL, steel, [-27 + i * 4.4, top, z0 + 0.45], [-27 + i * 4.4, top + 8.5, z0 + 0.45], 0.09); bar(METAL, steel, [-27 + i * 4.4, top + 7.6, z0 + 0.45], [-27 + i * 4.4, top, z0 + 4.6], 0.06); }
    for (const y of [4.0, 8.2]) bar(METAL, steel, [-27.3, top + y, z0 + 0.45], [-4.7, top + y, z0 + 0.45], 0.07);
  }
  {
    const x0 = 6, x1 = 34, z0 = 44, z1 = 72, top = 90;
    footprints.push([x0, x1, z0, z1]);
    const bronze = windows(2, 1.4, 3.9, 0.04, 0.9, 3.4, 0.06, 0.42, 0.55, [0.8, 0.62, 0.42], 97);
    mass(METAL, bronze, x0, x1, z0, z1, STREET, top, { roof: roofing(24) });
    mass(METAL, bronze, x0 + 4, x1 - 4, z0 + 4, z1 - 4, top, top + 15.6, { roof: roofing(25), base: top, wash: [scaled(TEAL, 0.5), [0, 0, 0]] });
    for (const side of ["n", "w"] as const) relief(x0, x1, z0, z1, side, (put, run) => {
      for (let i = 0; i <= 7; i += 1) put(METAL, plain([0.4, 0.3, 0.2], 0, 0.8), i * run / 7 - 0.1, i * run / 7 + 0.1, 6, top + 1, 0.5);
    });
    slab(METAL, glowing(TEAL, 2), x0 + 3.9, x1 - 3.9, top + 15.6, top + 16.1, z0 + 3.9, z1 - 3.9, { skip: "b" });
    mast((x0 + x1) / 2, (z0 + z1) / 2, top + 16.1, 16, 2.8);
  }

  // The tower the canyon ends on: a slender shaft, a stepped glass crown lit from inside.
  {
    const cx = -1, cz = -180, half = 16, top = 138;
    footprints.push([cx - half, cx + half, cz - half, cz + half]);
    const shaft = windows(2, 1.6, 4.0, 0.2, 0.8, 3.4, 0.08, 0.46, 0.4, [0.5, 0.6, 0.78], 101);
    const crown = windows(2, 1.6, 4.0, 0.05, 0.3, 3.8, 0.05, 2.5, 0.2, [0.75, 0.9, 1.0], 102);
    mass(METAL, shaft, cx - half, cx + half, cz - half, cz + half, STREET, top, { roof: roofing(26) });
    mass(METAL, shaft, cx - 12, cx + 12, cz - 12, cz + 12, top, top + 16, { roof: roofing(27), base: top });
    mass(METAL, crown, cx - 8, cx + 8, cz - 8, cz + 8, top + 16, top + 32, { roof: roofing(28), base: top + 16 });
    mass(METAL, crown, cx - 4.5, cx + 4.5, cz - 4.5, cz + 4.5, top + 32, top + 44, { roof: roofing(29), base: top + 32 });
    tube(METAL, glowing(COOL, 1.6), cx, cz, 1.2, 0.3, top + 44, top + 70, 6, {});
    slab(METAL, glowing(RED, 8, 1.5, 0), cx - 0.6, cx + 0.6, top + 70, top + 71.2, cz - 0.6, cz + 0.6, {});
    relief(cx - half, cx + half, cz - half, cz + half, "s", (put, run) => {
      for (let i = 0; i <= 4; i += 1) put(METAL, aluminium, i * run / 4 - 0.6, i * run / 4 + 0.6, 20, top + 2, 1.2, { mirror: true });
      for (const u of [run / 8, run * 3 / 8, run * 5 / 8, run * 7 / 8]) put(METAL, glowing(TEAL, 1.6), u - 0.25, u + 0.25, 60, top, 0.3, { mirror: true });
    });
  }
  // Two more to wall the canyon on the way there.
  {
    footprints.push([-50, -16, -152, -118], [12, 44, -152, -120]);
    mass(BRICK, windows(1, 3.2, 3.4, 0.7, 0.8, 2.7, 0.24, 0.4, 0.8, [1.4, 1.2, 1.1], 107), -50, -16, -152, -118, STREET, 88, { roof: roofing(30) });
    mass(BRICK, windows(1, 3.2, 3.4, 0.7, 0.8, 2.7, 0.24, 0.4, 0.8, [1.4, 1.2, 1.1], 108), -44, -22, -146, -124, 88, 101.6, { roof: roofing(31), base: 88, wash: [scaled(WARM, 0.8), [0, 0, 0]] });
    mast(-33, -135, 101.6, 18, 3.9);
    mass(CONCRETE, windows(3, 3.0, 3.6, 0.05, 1.0, 2.9, 0.14, 0.5, 0.35, [1.15, 1.15, 1.22], 109, 0.3), 12, 44, -152, -120, STREET, 122, { roof: roofing(32) });
    slab(METAL, glowing(PINK, 2), 11.7, 44.3, 122, 122.7, -152.3, -119.7, { skip: "b" });
    mast(28, -136, 122.7, 14, 5.9);
  }
  // The corners behind: brick over the bar, stone over the pallets.
  {
    footprints.push([-76, -46, 42, 70], [64, 94, 44, 74]);
    const brickTower = windows(1, 2.8, 3.4, 0.62, 0.85, 2.75, 0.26, 0.46, 0.85, [1.5, 1.22, 1.1], 113);
    mass(BRICK, brickTower, -76, -46, 42, 70, STREET, 102, { roof: roofing(33) });
    mass(BRICK, brickTower, -71, -51, 47, 65, 102, 115.6, { roof: roofing(34), base: 102, wash: [scaled(WARM, 0.9), [0, 0, 0]] });
    for (const side of ["n", "e"] as const) relief(-76, -46, 42, 70, side, (put, run) => {
      for (let i = 0; i <= 5; i += 1) put(BRICK, brickPlain, i * run / 5 - 0.5, i * run / 5 + 0.5, 0, 103.5, 0.6);
      put(PLASTER, stoneTrim, -0.7, run + 0.7, 101.4, 102.3, 0.9);
    });
    tank(-61, 56, 115.6, 2.4, 4, timberTank);
    const greyTower = windows(1, 1.9, 3.7, 0.45, 0.7, 3.0, 0.28, 0.38, 0.6, [1.2, 1.2, 1.24], 127, 0.3);
    mass(PLASTER, greyTower, 64, 94, 44, 74, STREET, 96, { roof: roofing(35) });
    mass(PLASTER, greyTower, 69, 89, 49, 69, 96, 110.8, { roof: roofing(36), base: 96, wash: [scaled(COOL, 0.8), [0, 0, 0]] });
    mast(79, 59, 110.8, 20, 1.9);
  }

  // The rings beyond, out to where the haze takes them. Every tower draws its style, massing and crown from its index.
  const ringFaces = (style: number, seed: number): [number, Face] => {
    switch (style) {
      case 0: return [METAL, windows(2, 1.5, 3.9, 0.04, 0.9, 3.4, 0.06, 0.3 + (seed % 5) * 0.07, 0.25, [0.45, 0.66, 0.8], seed)];
      case 1: return [BRICK, windows(1, 3.0, 3.4, 0.7, 0.9, 2.75, 0.25, 0.3 + (seed % 4) * 0.06, 0.85, [1.45, 1.22, 1.1], seed)];
      case 2: return [CONCRETE, windows(3, 3.1, 3.6, 0.05, 1.0, 2.9, 0.14, 0.34 + (seed % 5) * 0.06, 0.45, [1.15, 1.15, 1.22], seed, 0.3)];
      case 3: return [PLASTER, windows(1, 1.9, 3.7, 0.46, 0.7, 3.0, 0.3, 0.3 + (seed % 4) * 0.06, 0.75, [1.4, 1.3, 1.14], seed, 0.3)];
      case 4: return [METAL, windows(2, 1.7, 4.0, 0.04, 0.7, 3.5, 0.06, 0.26 + (seed % 4) * 0.06, 0.12, [0.32, 0.38, 0.55], seed)];
      default: return [METAL, windows(2, 1.4, 3.9, 0.04, 0.9, 3.4, 0.06, 0.34 + (seed % 4) * 0.06, 0.6, [0.82, 0.62, 0.42], seed)];
    }
  };
  const crownColours: V3[] = [WARM, TEAL, [1, 0.8, 0.6], PINK, COOL, AMBER];
  const tower = (x: number, z: number, w: number, d: number, top: number, turn: number, n: number, distant: boolean) => at(x, z, turn, () => {
    const pick = rng(9000 + n * 131);
    const [sheet, face] = ringFaces(Math.floor(pick() * 6), 200 + n);
    const shape = pick(), colour = crownColours[Math.floor(pick() * crownColours.length)], lay: Lay = distant ? far : {};
    const hw = w / 2, hd = d / 2;
    let cw = hw, cd = hd, y = top;
    if (shape < 0.14) {
      tube(sheet, face, 0, 0, hw, hw, STREET, top, 18, { ...lay, cap: roofing(n) });
      cw = cd = hw * 0.6;
    } else {
      mass(sheet, face, -hw, hw, -hd, hd, STREET, top, { ...lay, roof: roofing(n) });
      const tiers = shape < 0.42 ? 0 : shape < 0.8 ? 1 : 2, washed = pick() < 0.55;
      for (let k = 0; k < tiers; k += 1) {
        cw *= 0.72; cd *= 0.72;
        const rise = (2 + Math.floor(pick() * 4)) * face.cell[1];
        mass(sheet, face, -cw, cw, -cd, cd, y, y + rise, { ...lay, roof: roofing(n + k + 1), base: y, wash: washed ? [scaled(colour, 0.9), [0, 0, 0]] : undefined });
        y += rise;
      }
      if (shape > 0.3 && shape < 0.42) {
        // A second slab alongside, a few floors shorter.
        const drop = (3 + Math.floor(pick() * 5)) * face.cell[1];
        mass(sheet, face, hw, hw + w * 0.45, -hd * 0.7, hd * 0.7, STREET, top - drop, { ...lay, roof: roofing(n + 5) });
      }
    }
    const finish = pick();
    if (finish < 0.3) {
      // A band of light round the crown.
      slab(METAL, glowing(colour, 2.1), -cw - 0.3, cw + 0.3, y - 1.4, y - 0.5, -cd - 0.3, cd + 0.3, { ...lay, skip: "tb" });
    } else if (finish < 0.5) {
      // A lantern: a lit glass storey on top.
      mass(METAL, windows(2, 1.4, 5, 0.05, 0.3, 4.7, 0.05, 3, 0.5 + pick() * 0.5, [0.9, 0.9, 0.85], n), -cw * 0.7, cw * 0.7, -cd * 0.7, cd * 0.7, y, y + 5, { ...lay, roof: roofing(n + 9), base: y });
      y += 5;
    } else if (finish < 0.75) {
      slab(METAL, louvre, -cw * 0.6, cw * 0.6, y, y + 4, -cd * 0.6, cd * 0.6, { ...lay, skip: "b" });
      y += 4;
    }
    if (pick() < (top > 95 ? 0.6 : 0.3)) {
      // A mast in two stages with its beacon; drawn stouter far off so it does not break up into dots.
      const spire = 8 + pick() * 22, stout = distant ? 0.34 : 0.22, lamp = distant ? 0.7 : 0.42;
      slab(METAL, darkSteel, -stout, stout, y, y + spire * 0.55, -stout, stout, { ...lay, skip: "tb" });
      slab(METAL, darkSteel, -stout * 0.5, stout * 0.5, y + spire * 0.55, y + spire, -stout * 0.5, stout * 0.5, { ...lay, skip: "tb" });
      slab(METAL, darkSteel, -stout * 2.2, stout * 2.2, y + spire * 0.55 - 0.15, y + spire * 0.55, -stout * 2.2, stout * 2.2, lay);
      slab(METAL, glowing(RED, 8, 1.2 + pick() * 0.9, pick() * 6.28), -lamp, lamp, y + spire, y + spire + lamp * 2, -lamp, lamp, lay);
    } else {
      slab(METAL, glowing(RED, 5), cw - 1.2, cw - 0.2, y, y + 1, cd - 1.2, cd - 0.2, { ...lay, skip: "b" });
    }
  });
  {
    const place = rng(6161);
    // [radius, count, lowest top, highest top, footprint]
    const rings: Array<[number, number, number, number, number]> = [[132, 15, 52, 120, 28], [196, 20, 70, 160, 30], [262, 26, 86, 190, 32], [340, 34, 100, 210, 36], [430, 40, 120, 240, 40], [515, 46, 140, 250, 44]];
    let index = 0;
    rings.forEach(([radius, count, low, high, size], ring) => {
      for (let i = 0; i < count; i += 1) {
        index += 1;
        const angle = (i + ring * 0.37 + (place() - 0.5) * 0.5) / count * Math.PI * 2, r = radius + (place() - 0.5) * (ring < 3 ? 34 : 50);
        const x = Math.sin(angle) * r, z = -9 + Math.cos(angle) * r;
        const w = size * (0.8 + place() * 0.45), d = size * (0.8 + place() * 0.45);
        // The tallest cluster stands in the afterglow, behind the bar.
        const downtown = THREE.MathUtils.smoothstep(Math.cos(angle + 0.66), 0.1, 0.75);
        let top = low + (high - low) * Math.pow(place(), 1.6);
        top = Math.max(top, r * (0.27 + 0.26 * downtown));
        const turn = ring < 2 ? (place() - 0.5) * 0.3 : (place() - 0.5) * 1.2;
        const reach = Math.max(w, d) * 0.75;
        if (footprints.some(([x0, x1, z0, z1]) => x + reach > x0 - 5 && x - reach < x1 + 5 && z + reach > z0 - 5 && z - reach < z1 + 5)) continue;
        tower(x, z, w, d, top, turn, index, ring > 1);
      }
    });
  }

  // The expressway on its viaduct along the +x avenue, a little below the deck.

  {
    plate(CONCRETE, { kind: 8, cell: [3.25, 28], win: [0, 0, 0, 0], look: [0, 0, 0, 0], tint: [1, 1, 1], seed: 0 }, roadX0 - 1, -roadRun, roadX1 + 1, roadRun, roadY, true, far);
    slab(CONCRETE, concretePlain, roadX0 - 1, roadX1 + 1, roadY - 0.6, roadY, -roadRun, roadRun, { ...far, skip: "tns" });
    slab(CONCRETE, concretePlain, roadX0 + 2, roadX1 - 2, roadY - 2.6, roadY - 0.6, -roadRun, roadRun, { ...far, skip: "tns" });
    // A kerb and an open steel rail on the side toward the range, so the carriageway shows; a wall on the far side.
    slab(CONCRETE, concretePlain, roadX0 - 1, roadX0 - 0.62, roadY, roadY + 0.2, -roadRun, roadRun, { ...far, skip: "bns" });
    slab(CONCRETE, concretePlain, roadX1 + 0.62, roadX1 + 1, roadY, roadY + 0.7, -roadRun, roadRun, { ...far, skip: "bns" });
    slab(CONCRETE, concretePlain, 51.82, 52.18, roadY, roadY + 0.8, -roadRun, roadRun, { ...far, skip: "bns" });
    for (const h of [0.62, 1.0]) bar(METAL, steel, [roadX0 - 0.8, roadY + h, -300], [roadX0 - 0.8, roadY + h, 300], 0.04);
    for (let z = -300; z <= 300; z += Math.abs(z) < 140 ? 4 : 12) bar(METAL, steel, [roadX0 - 0.8, roadY + 0.2, z], [roadX0 - 0.8, roadY + 1.0, z], 0.045);
    for (let z = -500; z <= 500; z += 40) {
      slab(CONCRETE, concretePlain, 50.4, 53.6, STREET, roadY - 2.6, z - 1.1, z + 1.1, { ...far, skip: "tb" });
      slab(CONCRETE, concretePlain, roadX0 + 0.6, roadX1 - 0.6, roadY - 3.5, roadY - 2.6, z - 1.3, z + 1.3, { ...far, skip: "t" });
    }
    // Lamp standards in pairs, where the carriageway's pools of light fall.
    for (let z = -294; z <= 294; z += 28) for (const side of [-1, 1]) {
      const x = side < 0 ? roadX0 - 0.8 : roadX1 + 0.8;
      if (Math.abs(z) < 150 || Math.round(z / 28) % 2 === 0) {
        bar(METAL, steel, [x, roadY, z], [x, roadY + 8.6, z], 0.09);
        bar(METAL, steel, [x, roadY + 8.6, z], [x - side * 2.4, roadY + 9, z], 0.06);
      }
      slab(METAL, glowing([1, 0.62, 0.28], 6), x - side * 2.4 - 0.45, x - side * 2.4 + 0.45, roadY + 8.84, roadY + 8.96, z - 0.18, z + 0.18, far);
      halo([x - side * 2.4, roadY + 8.8, z], 0xffa758, 0.75, true);
    }
    // A gantry with its sign lit from the walkway.
    for (const gz of [-88, 96]) {
      for (const x of [roadX0 - 1.2, roadX1 + 1.2]) bar(METAL, steel, [x, roadY, gz], [x, roadY + 7.4, gz], 0.14);
      for (const y of [6.2, 7.4]) bar(METAL, steel, [roadX0 - 1.2, roadY + y, gz], [roadX1 + 1.2, roadY + y, gz], 0.1);
      const facing = gz < 0 ? 1 : -1;
      slab(METAL, plain([0.02, 0.3, 0.16], 0, 0.3), roadX0 + 0.6, roadX0 + 5.8, roadY + 5.4, roadY + 8.2, gz + facing * 0.16, gz + facing * 0.26, { ...far, wash: scaled(COOL, 0.9) });
      slab(METAL, plain([0.02, 0.16, 0.34], 0, 0.3), roadX1 - 5.8, roadX1 - 0.6, roadY + 5.4, roadY + 8.2, gz - facing * 0.26, gz - facing * 0.16, { ...far, wash: scaled(COOL, 0.9) });
    }
  }

  // The ground far below, and the haze that closes the horizon over the sky photograph's own foreground.
  plate(CONCRETE, { kind: 9, cell: [1, 1], win: [0, 0, 0, 0], look: [0, 0, 0, 0], tint: [1, 1, 1], seed: 0 }, -640, -649, 640, 631, STREET, true, far);
  return quads;
}

export const SKY_INTENSITY = 1.1;


export const nightLook={
  sky: "/environment/rooftop_night-2k.hdr", skyIntensity: SKY_INTENSITY, skyRotation: 0, skyClamp: 12,
  background: 0x1a1430, fog: 0x775965, fogDensity: 0.0042,
};

// The same district is visible from both the roof and the high ward.
// Keep the road, roofs, room lights and skyline on the same datum.
export function nightDistrict(kit:Kit,options:RangeOptions,roof?:{
  brick:Sheet;board:Sheet;iron:Sheet;
  halo:(at:V3,colour:number,gain:number,big:boolean)=>void;
}){
  const {scene,high,anisotropy,track}=kit;
  const brick=roof?.brick??kit.wall("clinker",2.6);
  const board=roof?.board??kit.wall("aggregate");
  const iron=roof?.iron??kit.photoSet("/textures/corrugated_iron_02-2k",1,1,false);
  const halo=roof?.halo??(()=>{});
  const elevation=roof?0:69.6;
  // ---- The city --------------------------------------------------------------
  // Laid out around the roof like a real district: a lane and two close neighbours down range with
  // a canyon between them that ends on a tall tower, towers looming over both side walls, an
  // elevated expressway along the +x avenue, a hotel and an office tower behind the stair core,
  // then rings of towers out to where the haze takes them.
  const cityTexture = (url: string, colour: boolean) => {
    const texture = track(new THREE.TextureLoader(options.loadingManager).load(url));
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = anisotropy;
    if (colour) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  const plaster = { map: cityTexture("/textures/painted_plaster_wall-2k/diffuse.jpg", true), normalMap: cityTexture("/textures/painted_plaster_wall-2k/normal-gl.jpg", false) };
  const city = createCity(elevation,[brick, board, plaster, iron], !high, halo, options.skyline?.slice());
  city.bake(scene, kit.mirrorHidden, track);
  kit.updates.push((now) => {
    city.uniforms.time.value = now / 1000;
    city.uniforms.skyGain.value = Math.min(1, scene.backgroundIntensity / SKY_INTENSITY);
  });
  const horizon = new THREE.Mesh(track(new THREE.CylinderGeometry(600, 600, 300, 64, 1, true)), track(new THREE.ShaderMaterial({
    name: "city horizon", defines:{CITY_STREET:(STREET-elevation).toFixed(1)},uniforms: city.fogUniforms(), vertexShader: SCREEN_VERTEX, fragmentShader: HORIZON_FRAGMENT,
    fog: true, transparent: true, depthWrite: false, side: THREE.BackSide,
  })));
  horizon.position.set(0, 50, -9);
  horizon.renderOrder = -1;
  horizon.matrixAutoUpdate = false;
  horizon.updateMatrix();
  horizon.frustumCulled = false;
  scene.add(horizon);
  kit.mirrorHidden.push(horizon);

  expressway(kit, roadY-elevation, rng(515), options.cue);

  return {city,screenRect,site,horizon};
}
