import type * as THREE from "three";

import { illustration } from "./finishProjection";

// Standard issue uses procedural paint. Unlocks project a panoramic illustration
// in the same rest space, under the same edge wear on every moving part.

/** One coat of a skin: what the surface becomes where the paint code says so. */
export type Coat = { color: THREE.ColorRepresentation; roughness: number; metalness: number };

/**
 * A painted scheme laid over a finish. `paint` is GLSL run for every pixel. It reads `p` (the
 * point in weapon space), `facing` (1 looking straight at the surface, 0 along it) and the
 * surface so far (`diffuseColor`, `roughnessFactor`, `metalnessFactor`), and sets `a`, `b`
 * and `c` (0–1): how much of each coat shows there. It may tint `coatA`, `coatB`, `coatC`.
 * Coats go on in that order and under the edge wear, so handling rubs through them.
 */
export type Skin = { key: string; paint: string; coats: Coat[] };

export const SKIN_COATS = 3;

/** Value noise shared by the edge wear and the skins. */
export const NOISE_GLSL = /* glsl */`
  float wearHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float wearNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(wearHash(i), wearHash(i + vec3(1, 0, 0)), f.x), mix(wearHash(i + vec3(0, 1, 0)), wearHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(wearHash(i + vec3(0, 0, 1)), wearHash(i + vec3(1, 0, 1)), f.x), mix(wearHash(i + vec3(0, 1, 1)), wearHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  float wearFbm(vec3 p) { return wearNoise(p) * 0.55 + wearNoise(p * 2.7 + 9.1) * 0.3 + wearNoise(p * 7.1 + 3.7) * 0.15; }
`;

export const SKIN_VERTEX_PARS = /* glsl */`
  uniform mat4 skinFrame;
  varying vec3 vSkin;
`;
/** `aRifle` is the vertex at rest in the model's own space; the frame carries it into weapon space. */
export const SKIN_VERTEX = "vSkin = (skinFrame * vec4(aRifle, 1.0)).xyz;";

export const SKIN_PARS = /* glsl */`
  uniform sampler2D skinArt;
  uniform sampler2D skinStencil;
  uniform vec4 skinFocal;
  uniform vec4 skinMotif;
  float skinHeight = 0.;
  uniform bool skinArtReady;
  uniform vec3 skinColor[${SKIN_COATS}];
  uniform vec2 skinFinish[${SKIN_COATS}];
  varying vec3 vSkin;
  // Antialiased tests: 1 above a level, and 1 between two.
  float skinOver(float v, float level) { float w = fwidth(v) + 1e-6; return smoothstep(level - w, level + w, v); }
  float skinIn(float v, float lo, float hi) { return skinOver(v, lo) * (1.0 - skinOver(v, hi)); }
  // A field drawn out along the bore and stirred once: its contours are the scrolls of cloud.
  float skinFlow(vec3 p) {
    vec3 q = p * vec3(1.0, 1.0, 0.42);
    vec3 stir = vec3(wearNoise(q * 15.0 + 3.1), wearNoise(q * 15.0 + 17.3), wearNoise(q * 15.0 + 29.7)) - 0.5;
    return wearFbm(q * 10.0 + stir * 1.5);
  }
  // Hairlines along the contours of a field, fading out where they would be finer than a pixel.
  float skinLines(float field, float count, float thin) {
    float g = field * count, w = fwidth(g);
    return (1.0 - smoothstep(thin, thin + w, abs(fract(g) - 0.5))) * clamp(1.6 - w * 2.4, 0.0, 1.0);
  }
  // Overlapping scales: 0 on the rim of each scale, 1 at its heart.
  float skinScales(vec2 uv) {
    vec2 a = fract(uv) - 0.5, b = fract(uv + 0.5) - 0.5;
    return 1.0 - smoothstep(0.3, 0.5, min(length(a * vec2(1.0, 1.35)), length(b * vec2(1.0, 1.35))) * 1.25);
  }
`;

// A shallow emboss on the foil and an incised pattern between the bands.
// Derive the surface gradient in view space after Three applies the base map.
export const SKIN_RELIEF = /* glsl */`
  if (skinArtReady) {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
    vec3 u = cross(dy,normal), v = cross(normal,dx);
    float det = dot(dx,u);
    vec3 grad = (dFdx(skinHeight)*u + dFdy(skinHeight)*v) * sign(det);
    grad *= .000105 / max(abs(det),1e-10);
    normal = normalize(normal - grad / max(1.,length(grad)*3.));
  }
`;

/** The block that runs a skin's paint code and lays its coats on, placed before the edge wear. */
export const skinApply = (skin: Skin) => /* glsl */`
  {
    vec3 p = vSkin;
    float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
    float a = 0.0, b = 0.0, c = 0.0;
    vec3 coatA = skinColor[0], coatB = skinColor[1], coatC = skinColor[2];
    float texel = roughnessFactor;
    ${illustration(skin.key)} {
      { ${skin.paint} }
      a = clamp(a, 0.0, 1.0); b = clamp(b, 0.0, 1.0); c = clamp(c, 0.0, 1.0);
      // The base's own roughness texture still shows through a coat, so paint is not a flat sticker.
      float grain = mix(0.82, 1.18, texel);
      diffuseColor.rgb = mix(diffuseColor.rgb, coatA, a);
      roughnessFactor = mix(roughnessFactor, skinFinish[0].x * grain, a);
      metalnessFactor = mix(metalnessFactor, skinFinish[0].y, a);
      diffuseColor.rgb = mix(diffuseColor.rgb, coatB, b);
      roughnessFactor = mix(roughnessFactor, skinFinish[1].x * grain, b);
      metalnessFactor = mix(metalnessFactor, skinFinish[1].y, b);
      diffuseColor.rgb = mix(diffuseColor.rgb, coatC, c);
      roughnessFactor = mix(roughnessFactor, skinFinish[2].x * grain, c);
      metalnessFactor = mix(metalnessFactor, skinFinish[2].y, c);
    }
  }
`;

// ---- HS-BLUE20: green lacquer, a gilt serpent among clouds, ivory caps --------

const LACQUER: Coat = { color: "#0c3a26", roughness: 0.22, metalness: 0 };
const GILT: Coat = { color: "#e6aa42", roughness: 0.3, metalness: 1 };
const IVORY: Coat = { color: "#efe2c2", roughness: 0.42, metalness: 0 };
const lacquer = (key: string, paint: string): Skin => ({ key, paint, coats: [LACQUER, GILT, IVORY] });
const f = (n: number) => n.toFixed(4);

/** Lacquer is not one flat green: it pools a little darker and lighter. */
const DEPTH = "coatA *= 0.78 + 0.44 * wearNoise(p * 34.0 + 7.0);";
/**
 * The serpent every lacquered weapon carries: a scaled body winding along the bore from `tail` to
 * `head`, about the height `mid` (GLSL, may read p.z), swaying by `sway` and as thick as `girth`
 * (each given at the tail, then at the head), with a crest of fins along its back and scrolls of
 * cloud around it. Leaves `figure`: all of that gilt work together.
 */
const serpent = (tail: number, head: number, mid: string, sway: [number, number], girth: [number, number], coils = 46) => /* glsl */`
  float along = clamp((p.z - ${f(tail)}) / ${f(head - tail)}, 0.0, 1.0);
  float within = step(0.002, along) * step(along, 0.998);
  float wind = p.y - ((${mid}) + mix(${f(sway[0])}, ${f(sway[1])}, along) * sin(p.z * ${f(coils)} + 0.6));
  float girth = mix(${f(girth[0])}, ${f(girth[1])}, smoothstep(0.05, 0.9, along)) * smoothstep(0.0, 0.05, along) * (1.0 - smoothstep(0.93, 1.0, along));
  float snake = (1.0 - skinOver(abs(wind), girth)) * within;
  float scales = skinScales(vec2(p.z * 210.0, wind * 150.0));
  float crest = skinIn(wind, girth, girth + 0.0045) * step(0.35, fract(p.z * 95.0)) * within;
  float cloud = skinLines(skinFlow(p * 1.3 + 4.0), 7.0, 0.075) * (1.0 - skinIn(abs(wind), 0.0, girth + 0.006) * within);
  float figure = max(max(snake, crest), cloud);
  coatB *= mix(1.0, 0.5 + 0.6 * scales, snake);
  ${DEPTH}
`;
/** Clouds alone, for parts the serpent does not reach. */
const CLOUDS = /* glsl */`
  float figure = skinLines(skinFlow(p * 1.3 + 4.0), 7.0, 0.075);
  ${DEPTH}
`;
/** Gilt all over: bolt carriers and butt plates. */
const GILDED = lacquer("gilded", "b = 1.0;");

/** The AK's serpent runs from the butt, up the stock and along the receiver. */
const AK_SERPENT = serpent(0.25, -0.2, "mix(0.022, 0.004 - 0.3 * (p.z - 0.06), smoothstep(0.02, 0.08, p.z))", [0.011, 0.017], [0.003, 0.0105], 44);
/** AK-47, by the model's material names. */
export const AK_SKINS: Record<string, Skin> = {
  Material_1: lacquer("ak-steel", /* glsl */`
    ${AK_SERPENT}
    float low = 1.0 - skinOver(p.y, -0.036);
    float receiver = skinIn(p.z, -0.214, 0.04) * (1.0 - low);
    // The magazine follows an arc: two gilt lines along its curve, an ivory foot closed with a band.
    vec2 arm = p.zy - vec2(-0.39, 0.037);
    float reach = length(arm), turn = atan(arm.y, arm.x);
    float magazine = low * skinIn(p.z, -0.3, -0.1);
    float curve = max(skinIn(reach, 0.2105, 0.2137), skinIn(reach, 0.2575, 0.2607)) * skinOver(turn, -0.77);
    a = max(receiver, magazine);
    c = magazine * (1.0 - skinOver(turn, -0.8));
    b = max(receiver * figure, magazine * max(curve, skinIn(turn, -0.8, -0.775)));
    // Gilt furniture on the blacked steel: crown and foresight, the rear sight, the selector.
    float furniture = max(max(1.0 - skinOver(p.z, -0.59), skinOver(p.y, 0.0865) * skinIn(p.z, -0.28, -0.214)), skinOver(p.x, 0.0185) * skinIn(p.z, -0.15, -0.02));
    b = max(b, (1.0 - a) * furniture);
  `),
  Material_2: lacquer("ak-furniture", /* glsl */`
    ${AK_SERPENT}
    float guard = 1.0 - skinOver(p.z, -0.2);
    float grip = skinIn(p.z, -0.1, 0.047) * (1.0 - skinOver(p.y, 0.008));
    float stock = skinOver(p.z, 0.02) * (1.0 - grip);
    a = 1.0;
    // Ivory at the nose of the handguard, the foot of the grip and the butt, each closed with a gilt band.
    c = max(max(guard * (1.0 - skinOver(p.z, -0.38)), grip * (1.0 - skinOver(p.y, -0.088))), stock * skinOver(p.z, 0.25));
    float bands = max(max(guard * max(skinIn(p.z, -0.38, -0.373), skinIn(p.z, -0.213, -0.206)), grip * skinIn(p.y, -0.088, -0.082)), stock * skinIn(p.z, 0.243, 0.25));
    b = max(figure * (1.0 - c), bands);
  `),
  Material_3: GILDED,
  Material_5: GILDED,
};

function finishSet(base:Coat, trim:Coat, accent:Coat){
  return (key:string,paint:string):Skin=>({key,paint,coats:[base,trim,accent]});
}
// Bathymetric contour lines in silver over marine anodizing. Leave the optic
// dark on top so the red dot has a neutral surround.
const marine=finishSet({color:0x15426a,roughness:.34,metalness:.59},{color:0xc2e8fd,roughness:.31,metalness:.79},{color:0xff6935,roughness:.41,metalness:.14});
export const M4_SKINS:Record<string,Skin>={
 anodized:marine("m4-hydro",`
   a=1.-skinOver(p.y,.1);
   float contour=skinLines(skinFlow(p*1.6)+p.y*1.4,8.,.065);
   b=a*contour*.88;
   c=a*max(skinIn(p.z,-.197,-.19),skinIn(p.z,-.358,-.354));
 `),
 polymer:marine("m4-grip",`
   a=.38;
   float stripe=p.z-.13*p.y;
   float mag=skinIn(p.z,-.18,-.08);
   b=.75*skinIn(stripe,-.126,-.122)*mag;
   c=max(mag*skinIn(p.y,-.181,-.173),skinIn(p.z,.241,.248));
 `),
};
// Porcelain composite panels and vermilion chevrons around a graphite bridge.
const ceramic=finishSet({color:0xe1dfd2,roughness:.44,metalness:.08},{color:0xad2720,roughness:.33,metalness:.34},{color:0x262f39,roughness:.33,metalness:.64});
export const FAMAS_SKINS:Record<string,Skin>={
 grey:ceramic("famas-shell",`
   float line=p.z-.53*abs(p.y-.047);
   float bridge=skinOver(p.y,.083);
   a=1.;
   c=max(bridge,max(skinOver(p.z,.204),skinIn(p.z,-.219,-.18)));
   b=max(skinIn(line,-.133,-.085),skinIn(line,-.144,-.138));
   b=max(b,bridge*skinIn(p.y,.147,.152));
   c*=1.-b;
 `),
 parkerized:ceramic("famas-stripe",`
   b=skinIn(p.y,-.171,-.161)*skinIn(p.z,.063,.17);
   a=skinIn(p.z,-.285,-.262);
 `),
};
// Phosphate, warm brass and diagonal safety enamel on the folded receiver.
const hazard=finishSet({color:0x363938,roughness:.46,metalness:.7},{color:0xe9a835,roughness:.39,metalness:.23},{color:0xc3a36a,roughness:.28,metalness:.85});
export const UZI_SKINS:Record<string,Skin>={
 parkerized:hazard("uzi-stripe",`
   a=.87;
   float cut=p.z+.68*p.y;
   b=skinIn(cut,-.099,-.003)*skinIn(fract(cut*32.),.13,.72);
   c=max(skinIn(p.z,.097,.101),skinIn(p.z,.111,.113));
 `),
 polymer:hazard("uzi-furniture",`
   b=max(skinIn(p.z,-.155,-.139),skinIn(p.y,-.107,-.101));
   c=skinOver(p.y,.085);
 `),
 blued:hazard("uzi-mag",`
   b=skinIn(p.y,-.221,-.205);
   c=skinIn(p.z,-.19,-.186);
 `),
};
// Layered steel follows the flats of the slide. Pearl stays confined to the grips.
const damask=finishSet({color:0x531d32,roughness:.23,metalness:.53},{color:0xe5ac61,roughness:.24,metalness:.87},{color:0xf0d6b3,roughness:.3,metalness:.16});
export const DEAGLE_SKINS: Record<string,Skin>={
 anodized:damask("deagle-fold",`
   float fold=skinFlow(p*2.7)+p.y*7.+.085*sin(p.z*170.);
   a=1.;
   coatA*=.8+.54*sin(fold*29.);
   b=max(.68*skinLines(fold,6.,.074),max(skinIn(p.z,-.078,-.073),skinIn(p.z,.035,.038)));
 `),
 parkerized:damask("deagle-frame",`
   a=.4;b=skinIn(p.z,-.255,-.249);
 `),
 polymer:damask("deagle-inlay",`
   b=max(skinIn(p.y,-.014,-.011),skinIn(p.y,-.083,-.08));
   c=1.-b;
   coatC*=.8+.35*wearNoise(vec3(p.z*49.,p.y*253.,3.));
 `),
};

const WALNUT:Coat={color:0x894627,roughness:.39,metalness:.03};
const BRONZE:Coat={color:0xd19c56,roughness:.28,metalness:.88};
const GRAPHITE:Coat={color:0x272d33,roughness:.42,metalness:.66};

/** Bolt-action rifle, by the model's material names. Its baked maps say which texels are timber. */
export const RIFLE_SKINS: Record<string, Skin> = {
  bolt_action_rifle_7_62: {
    key: "rifle-walnut",
    coats: [WALNUT, BRONZE, GRAPHITE],
    paint: /* glsl */`
      float timber = 1.0 - smoothstep(0.3, 0.6, metalnessFactor);
      float stockGrain=wearFbm(vec3(p.x*97.,p.y*204.,p.z*8.));
      coatA*=.49+stockGrain*.48+dot(diffuseColor.rgb,vec3(.8,1.1,.3));
      a=timber*.86;
      b=timber*max(skinIn(p.z,-.648,-.643),skinIn(p.z,-.661,-.658));
      c=timber*max(skinOver(p.z,.268),1.-skinOver(p.z,-.84));
      // Steel is blacked, with gilt furniture: crown and foresight, bolt handle, guard and butt plate.
      float metal = 1.0 - timber;
      diffuseColor.rgb *= mix(1.0, 0.42, metal);
      float furniture = max(max(1.0 - skinOver(p.z, -0.9), skinOver(p.x, 0.021)), max(skinOver(p.z, 0.283), (1.0 - skinOver(p.y, 0.0)) * skinIn(p.z, -0.2, 0.0)));
      b = max(b, metal * furniture);
    `,
  },
  bolt_action_rifle_7_62_accesories: {
    key: "rifle-scope",
    coats: [GRAPHITE, BRONZE, {color:0x48515b,roughness:.34,metalness:.73}],
    paint: /* glsl */`
      // The scope: a graphite tube, steel collars, bronze rings and mount.
      float tube = skinOver(p.y, 0.089);
      a = tube;
      c = tube * max(skinIn(p.z, -0.176, -0.162), skinIn(p.z, -0.104, -0.092));
      b = max(tube * max(max(skinIn(p.z, -0.18, -0.176), skinIn(p.z, -0.162, -0.158)), max(skinIn(p.z, -0.108, -0.104), skinIn(p.z, -0.092, -0.088))), 1.0 - tube);
      b = max(b, tube * max(1.0 - skinOver(p.z, -0.184), skinOver(p.z, -0.083)));
    `,
  },
};
