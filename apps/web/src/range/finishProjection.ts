import type { WeaponId } from "./arsenalSpec";
import { compositions, fits } from "./finishComposition";
import type { RangeMapId } from "./mapList";

// Millimetres in the assembled weapon, including for parts that move on reload.
// q runs from muzzle to stock, then upwards. Adjoining parts share a portrait
// frame. Small companion motifs use a separate placement on the furniture.
type Layout = {
  portrait?: WeaponId;
  finish: string;
};

const frames: Record<WeaponId, [z: number, y: number, width: number, height: number]> = {
  ak47: [-74, 47, 254, 79],
  m4: [-65, 45, 261, 97],
  famas: [-42, 40, 320, 83],
  uzi: [-20, 33, 278, 73],
  deagle: [-107, 40, 227, 52],
  rifle: [-118, 20, 260, 78],
};
const receiver: Layout = {
  portrait: "ak47",
  finish: `
    track = vec2(q.x, q.y - 7. - .055*(q.x+85.));
    width = 8.;
    strength = .4;
    companion = (q-vec2(-190.,24.))/66.;
    collar = q.x+213.;
  `,
};

const stock = `
  track = vec2(q.x, q.y + .26*q.x - 39.);
  width = 17.;
  companion = vec2(q.x-154.,q.y+.26*q.x-33.)/96.;
  collar = q.x - .27*q.y - 249.;
  shade = .64;
  enamel = .075;
`;

const layouts: Record<string, Layout> = {
  "foundry-receiver": receiver,
  "foundry-cover": { portrait: "ak47", finish: `
    coverage = skinIn(q.x,-215.,42.) * skinIn(q.y,53.,88.) * (1.-skinOver(abs(p.x),.020));
    // Arc length around the rolled top. Keep the centre of the rib plain.
    float arc = atan(q.y-69., abs(p.x)*1000.+.01) * 19.;
    track = vec2(q.x,arc-15.);
    width = 12.;
    shade = .76;
    enamel = .095;
    collar = q.y - 57.;
    wrap = 1.;
  ` },
  "foundry-mag": { finish: `
    vec2 arm = q - vec2(-432.,8.);
    float radius = length(arm);
    float turn = atan(-arm.y, arm.x);
    coverage = skinIn(radius,228.,317.) * skinIn(turn,.02,.82);
    track = vec2(turn*272., radius-246.);
    companion = vec2(turn*272.-137.,radius-279.)/78.;
    width = 17.;
    collar = (turn-.735)*272.;
    shade = .46;
    enamel = .04;
  ` },
  "foundry-enamel": { finish: `
    if (q.x < -200.) {
      track = vec2(q.x, q.y - (q.y < 64. ? 32. : 81.));
      companion = (q-vec2(-351.,45.))/83.;
      width = 12.;
      shade = .7;
      enamel = .08;
      collar = q.x + 403.;
    } else { ${stock} }
  ` },
  "ak-steel": { ...receiver, finish: receiver.finish + `
    coverage = skinIn(q.x,-214.,40.) * skinIn(q.y,-36.,68.);
  ` },
  "ak-furniture": { finish: stock },
  "m4-hydro": {
    portrait: "m4",
    finish: `
      coverage = skinIn(q.y,-31.,97.);
      track = vec2(q.x,q.y-83.);
      width = 10.;
      strength = .5;
      if (q.x < -174.) {
        track.y = q.y-48.;
        companion = (q-vec2(-256.,65.))/90.;
        collar = q.x+357.;
        shade = .54;
        enamel = .075;
        width = 16.;
      } else if (q.x > 45.) {
        track.y = q.y-63.;
        shade = .48;
        collar = q.x-60.;
      }
    `,
  },
  "m4-grip": { finish: `
    if (q.x > 70.) {
      ${stock}
      track.y -= 52.;
      companion = (q-vec2(215.,49.))/76.;
    }
    else {
      bool magazine = q.x < -70.;
      track = vec2(-q.y, q.x - (magazine ? -113.+q.y*.11 : 4.-q.y*.24));
      companion = vec2(-q.y-93.,track.y)/71.;
      track.y += magazine ? 19. : 0.;
      width = magazine ? 12. : 10.;
      collar = q.y + (magazine ? 168. : 86.);
      shade = magazine ? .76 : .39;
      enamel = magazine ? .09 : 0.;
    }
  ` },
  "famas-shell": {
    portrait: "famas",
    finish: `
      // One continuous swoop from fore-end to cheekpiece.
      track = vec2(q.x, q.y-11.-.18*max(0.,q.x+60.));
      companion = (q-vec2(161.,32.))/88.;
      width = 13.;
      strength = .6;
      collar = q.x+.31*q.y-285.;
      if (q.y > 105.) {
        track.y = q.y-149.;
        shade = .57;
        enamel = .12;
        width = 9.;
        collar = q.x+155.;
      } else if (q.y < 0. && q.x < 81.) {
        track = vec2(-q.y, q.x - q.y*.27);
        shade = .54;
        enamel = .075;
        collar = q.y+94.;
      }
    `,
  },
  "famas-stripe": { finish: `
    coverage = skinIn(q.x,69.,162.) * (1.-skinOver(q.y,-4.));
    companion = vec2(-q.y-117.,q.x-118.)/62.;
    track = vec2(-q.y,q.x-143.-q.y*.045);
    collar = q.y+168.;
    width = 18.;
    shade = .5;
  ` },
  "uzi-stripe": {
    portrait: "uzi",
    finish: `
      coverage = skinIn(q.x,-161.,137.) * skinIn(q.y,3.,77.);
      companion = (q-vec2(96.,41.))/59.;
      track = vec2(q.x,q.y-11.);
      width = 9.;
      strength = .55;
      collar = q.x-111.;
    `,
  },
  "uzi-furniture": { finish: `
    coverage = 1.-skinOver(q.y,10.);
    track = vec2(q.x,q.y+14.);
    if (q.x > -45.) track = vec2(-q.y,q.x+3.);
    companion = (q-vec2(-3.,-67.))/49.;
    collar = q.x+144.;
    width = 12.;
    shade = .47;
    enamel = .08;
  ` },
  "uzi-mag": { finish: `
    coverage = 1.-skinOver(q.y,-90.);
    track = vec2(-q.y,q.x+7.);
    width = 10.;
    collar = q.y+204.;
    shade = .54;
  ` },
  "deagle-fold": {
    portrait: "deagle",
    finish: `
      companion = (q-vec2(-208.,42.))/56.;
      track = vec2(q.x,q.y-54.);
      width = 12.;
      collar = q.x+260.;
      strength = 1.-smoothstep(-188.,-142.,q.x);
    `,
  },
  "deagle-frame": { finish: `
    track = vec2(q.x,q.y-8.);
    width = 6.;
    shade = .39;
    strength = .42;
    collar = q.x+249.;
  ` },
  "deagle-inlay": { finish: `
    track = vec2(-q.y, q.x-2.+q.y*.26);
    companion = vec2(track.y, q.y+50.)/56.;
    width = 17.;
    collar = q.y+78.;
    shade = .75;
    enamel = .11;
  ` },
  "rifle-walnut": {
    portrait: "rifle",
    finish: `
      float timber = 1.-smoothstep(.3,.6,metalnessFactor);
      float magazine = skinIn(q.x,-183.,-104.) * skinIn(q.y,-30.,20.);
      coverage = max(timber,magazine);
      diffuseColor.rgb *= mix(.42,1.,coverage);
      companion = (q-vec2(-301.,37.))/65.;
      track = vec2(q.x, q.y - 29. + .24*max(0.,q.x+43.));
      width = 13.;
      collar = q.x+357.;
      strength = .73;
    `,
  },
  "rifle-scope": { finish: `
    float arc = atan(q.y-98.,abs(p.x)*1000.+.01)*11.;
    track = vec2(q.x,arc);
    width = 12.;
    shade = .49;
    enamel = .17;
    wrap = 1.;
    collar = min(abs(q.x+169.),abs(q.x+98.))-7.;
  ` },
};

// Fold translation into the existing UV origin once at equip time. Account
// for the shear so a horizontal adjustment alone never moves the eye up.
export function portraitFocal(key: string, id: RangeMapId): [number, number, number, number] {
  const gun = layouts[key]?.portrait;
  const [x, y, size, angle] = compositions[id].focal;
  const fit = gun && fits[gun][id];
  if (!gun || !fit) return [x/600, 1-y/200, size, angle];
  const [, , width, height] = frames[gun];
  const [dx, dy, factor, tilt = 0] = fit;
  const scale = size * factor, slope = angle + tilt;
  return [x/600 - dx/(width*scale), 1-y/200 - (dy-dx*slope)/(height*scale), scale, slope];
}

export function illustration(key: string) {
  const layout = layouts[key];
  if (!layout) return "";
  const rect = layout.portrait && frames[layout.portrait].map(v => v.toFixed(1)).join(",");
  // Only compile the full portrait on parts that share its frame.
  const figure = rect ? /* glsl */`
      vec4 frame = vec4(${rect});
      vec2 delta = q-frame.xy;
      delta.y -= delta.x*skinFocal.w;
      vec2 uv = delta/(frame.zw*skinFocal.z) + skinFocal.xy;
      // Lift projecting beaks and tusks up the narrow front of the stock.
      ${key === "rifle-walnut" ? "uv.y += min(q.x+161.,0.)*.005;" : ""}
      vec2 margin = min(uv,1.-uv);
      float fade = smoothstep(0.,.025, min(margin.x,margin.y)) * flank;
      ${key === "m4-hydro" ? "fade *= 1.-smoothstep(24.,42.,q.x);" : ""}
      vec2 plate = texture2D(skinStencil,uv).rg * fade;
      vec3 ink = texture2D(skinArt,uv).rgb;
      float tone = dot(ink,vec3(.24,.67,.09));
      // Continue only the silhouette onto the receiver hardware, leaving
      // the exposed action outside the design in its original material.
      ${key === "rifle-walnut" ? "coverage = max(coverage,max(plate.r,plate.g));" : ""}
      // Carry the actual inks out of the outline as a tapered, low-contrast
      // engraving. Keep the face in full colour against the enamel.
      float sweep = abs(uv.y-.50+.11*sin(uv.x*7.));
      float wash = (1.-smoothstep(.10,.51,sweep)) * fade *
                   smoothstep(.015,.23,margin.x);
      float glint = smoothstep(.16,.76,tone);
      pigment = mix(pigment, mix(ink,coatB,.14), wash*(.13+.22*glint));
      foil = max(foil, glint*wash*.20);
      pigment = mix(pigment, ink, plate.r);
      foil = mix(foil,0.,plate.r);
      foil = max(foil,plate.g);
      relief = mix(relief,smoothstep(.15,.83,tone),plate.r);
      lift = mix(lift,ink*(.19 + .18*relief),plate.r);
  ` : "";

  return /* glsl */`
    if (skinArtReady) {
      vec2 q = p.zy * 1000.;
      // Pieces without a secondary motif keep this constant outside the
      // design so the compiler can eliminate the isolated ink sample.
      vec2 track, companion = vec2(2.);
      float coverage = 1., width = 12., shade = 1., strength = 1.;
      float collar = 999., wrap = 0., enamel = 0.;
      ${layout.finish}

      vec3 plane = abs(normalize(cross(dFdx(p),dFdy(p))));
      float flank = smoothstep(.32,.75,plane.x);
      float edge = abs(track.y)/width;
      float line = max(skinIn(collar,-1.7,.8),skinIn(collar,3.2,3.95));
      float ribbon = 1. - skinOver(edge,.54);
      vec2 st = vec2(track.x/(width*9.375), .14 + .28*track.y/width);
      float etch = texture2D(skinStencil,st).b * ribbon;
      float detail = strength*mix(flank,1.,wrap);
      // A finer, offset row follows the same curvature as the broad inlay.
      vec2 weave = vec2(st.x*1.72,track.y/width*1.65);
      vec2 repeatUV = vec2(weave.x + floor(weave.y)*.163,.28*fract(weave.y));
      // Use the unwrapped gradients across row boundaries, and let the
      // damask recede into plain enamel away from the main trim.
      vec2 gradient = weave*vec2(1.,.28);
      float lace = textureGrad(skinStencil,repeatUV,dFdx(gradient),dFdy(gradient)).b;
      lace *= detail*smoothstep(.55,.88,edge)*(1.-smoothstep(1.,4.8,edge));
      float border = skinIn(edge,.51,.56);
      float foil = max(line,max(lace*.17,detail*(.57*border + .84*etch)));
      // Mix the two enamel colours in perceptual space. Light porcelain
      // needs a darker ground under the cut line to keep it legible.
      float porcelain = smoothstep(.49,.78,dot(coatA,vec3(.24,.67,.09)));
      float underlay = detail*ribbon;
      float tint = enamel*(1.+porcelain*2.) + underlay*(.16+.30*porcelain) + lace*.085;
      vec3 glaze = mix(sqrt(coatA*shade),sqrt(coatB),tint);
      vec3 pigment = glaze*glaze*(.93+.14*texel);
      vec3 trim = mix(coatC,coatB,porcelain*.42);
      // Sample the hand-traced secondary detail from the same artwork.
      vec2 sampleUV = skinMotif.xy + companion*skinMotif.zw;
      float clipEdge = max(abs(companion.x),abs(companion.y));
      float isolate = 1.-smoothstep(.45,.55,clipEdge);
      vec2 safeUV = clamp(sampleUV,.002,.998);
      float stamp = texture2D(skinStencil,vec2(safeUV.x,.30+.70*safeUV.y)).b;
      vec2 inset = min(safeUV,1.-safeUV);
      stamp *= isolate*flank*smoothstep(.002,.026,min(inset.x,inset.y));
      vec3 enamelInk = texture2D(skinArt,safeUV).rgb;
      float relief = dot(enamelInk,vec3(.24,.67,.09))*stamp;
      pigment = mix(pigment,enamelInk,stamp*.9);
      foil *= 1.-stamp;
      vec3 lift = enamelInk*.16*stamp;
      ${figure}
      pigment = mix(pigment,trim,foil);
      skinHeight = coverage*(foil*.85 + relief*.32 - underlay*.12 - lace*.28);
      float sheen = clamp(skinFinish[0].x*.58+.17+(texel-.5)*.16-.105*relief+.11*lace,.18,.52);
      diffuseColor.rgb = mix(diffuseColor.rgb,pigment,coverage);
      roughnessFactor = mix(roughnessFactor,mix(sheen,.21,foil),coverage);
      metalnessFactor = mix(metalnessFactor,.15+.10*relief+.56*foil,coverage);
      totalEmissiveRadiance += (lift + pigment*(.055+.06*foil))*coverage;
    } else
  `;
}
