import * as THREE from "three";
import { canvasTexture, type Kit, type Transform } from "../kit";
import { glazeSurface } from "../glazing";

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * The four surfaces of a lived-in room for the lit windows: far wall (left half), side wall, then
 * ceiling over floor. The window shader builds a box out of them, so they shift with the viewer.
 */
function roomAtlas() {
  return canvasTexture(2048, 1024, (context) => {
    const random = rng(515);
    const paper = (x: number, w: number, base: string, stripe: string) => {
      context.fillStyle = base;
      context.fillRect(x, 0, w, 1024);
      context.fillStyle = stripe;
      for (let k = 0; k < w; k += 32) context.fillRect(x + k, 0, 12, 1024);
      // Dado rail and panelled wainscot.
      context.fillStyle = "#6f5238";
      context.fillRect(x, 690, w, 334);
      context.fillStyle = "#3f2c1c";
      context.fillRect(x, 690, w, 12);
      context.fillRect(x, 1000, w, 24);
      context.strokeStyle = "rgba(30,18,10,.6)";
      context.lineWidth = 5;
      for (let k = 22; k < w - 60; k += 128)
        context.strokeRect(x + k, 730, 96, 244);
      // Cornice shadow under the ceiling.
      const cove = context.createLinearGradient(0, 0, 0, 70);
      cove.addColorStop(0, "rgba(40,24,10,.55)");
      cove.addColorStop(1, "rgba(40,24,10,0)");
      context.fillStyle = cove;
      context.fillRect(x, 0, w, 70);
    };
    const picture = (
      x: number,
      y: number,
      w: number,
      h: number,
      sky: string,
      land: string,
    ) => {
      context.fillStyle = "#a8853f";
      context.fillRect(x - 14, y - 14, w + 28, h + 28);
      context.fillStyle = "#5a431c";
      context.fillRect(x - 5, y - 5, w + 10, h + 10);
      context.fillStyle = sky;
      context.fillRect(x, y, w, h);
      context.fillStyle = land;
      context.beginPath();
      context.moveTo(x, y + h);
      context.lineTo(x, y + h * 0.62);
      context.quadraticCurveTo(
        x + w * 0.4,
        y + h * 0.38,
        x + w * 0.62,
        y + h * 0.6,
      );
      context.quadraticCurveTo(x + w * 0.8, y + h * 0.5, x + w, y + h * 0.66);
      context.lineTo(x + w, y + h);
      context.closePath();
      context.fill();
    };
    // Far wall.
    paper(0, 1024, "#d8c39a", "rgba(150,112,64,.16)");
    context.fillStyle = "#efe4cc";
    context.fillRect(78, 196, 250, 828);
    context.fillStyle = "#1b120c";
    context.fillRect(100, 218, 206, 806);
    context.fillStyle = "#7a5a3a";
    context.fillRect(100, 218, 74, 806);
    context.fillStyle = "#c9a24a";
    context.beginPath();
    context.arc(160, 640, 8, 0, Math.PI * 2);
    context.fill();
    picture(430, 236, 210, 150, "#8fb0c2", "#5f7a4a");
    context.fillStyle = "#3a2616";
    context.fillRect(404, 600, 270, 96);
    context.fillRect(416, 696, 16, 60);
    context.fillRect(646, 696, 16, 60);
    context.fillStyle = "#2f4f6a";
    context.beginPath();
    context.ellipse(470, 572, 22, 30, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#5a3a1c";
    context.fillRect(596, 540, 8, 60);
    context.fillStyle = "#fff0c8";
    context.beginPath();
    context.moveTo(566, 540);
    context.lineTo(634, 540);
    context.lineTo(620, 478);
    context.lineTo(580, 478);
    context.closePath();
    context.fill();
    context.fillStyle = "#2a1b10";
    context.fillRect(728, 150, 256, 548);
    for (let shelf = 0; shelf < 5; shelf += 1) {
      const y = 170 + shelf * 106;
      context.fillStyle = "#0f0906";
      context.fillRect(740, y, 232, 92);
      for (let x = 744; x < 964; ) {
        const w = 9 + random() * 15,
          h = 58 + random() * 30,
          tone = [
            [122, 47, 42],
            [38, 64, 94],
            [47, 90, 80],
            [176, 138, 60],
            [216, 200, 164],
            [74, 52, 35],
            [138, 90, 122],
          ][Math.floor(random() * 7)];
        context.fillStyle = `rgb(${tone[0]},${tone[1]},${tone[2]})`;
        context.fillRect(x, y + 92 - h, w, h);
        context.fillStyle = "rgba(255,240,200,.35)";
        context.fillRect(x + w * 0.3, y + 100 - h, w * 0.4, 5);
        x += w + 1.5;
      }
    }
    // Side wall.
    paper(1024, 512, "#d3bd94", "rgba(150,112,64,.16)");
    picture(1100, 250, 120, 170, "#c8b890", "#7a4a3a");
    context.fillStyle = "#33220f";
    context.fillRect(1290, 330, 190, 370);
    context.strokeStyle = "rgba(190,150,80,.5)";
    context.lineWidth = 4;
    context.strokeRect(1304, 346, 76, 338);
    context.strokeRect(1390, 346, 76, 338);
    context.fillStyle = "#c9a24a";
    context.fillRect(1380, 500, 6, 34);
    context.fillRect(1386, 500, 6, 34);
    // Ceiling: lime-washed boards between dark beams, a plaster rose in the middle.
    context.fillStyle = "#e6dcc4";
    context.fillRect(1536, 0, 512, 512);
    context.fillStyle = "#4a3320";
    for (let k = 0; k < 5; k += 1)
      context.fillRect(1536 + 20 + k * 110, 0, 32, 512);
    context.fillStyle = "rgba(60,40,20,.25)";
    for (let k = 0; k < 512; k += 26) context.fillRect(1536, k, 512, 2);
    context.fillStyle = "#f4ecd8";
    context.beginPath();
    context.arc(1792, 256, 62, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#b9a880";
    context.lineWidth = 6;
    context.beginPath();
    context.arc(1792, 256, 44, 0, Math.PI * 2);
    context.stroke();
    // Floor: terracotta tiles laid square, a bordered rug across them.
    for (let row = 0; row < 8; row += 1)
      for (let column = 0; column < 8; column += 1) {
        const tone = 0.82 + random() * 0.3;
        context.fillStyle = `rgb(${(170 * tone) | 0},${(88 * tone) | 0},${(56 * tone) | 0})`;
        context.fillRect(1536 + column * 64, 512 + row * 64, 62, 62);
      }
    context.fillStyle = "#6a1f24";
    context.fillRect(1626, 590, 332, 356);
    context.strokeStyle = "#d8b877";
    context.lineWidth = 10;
    context.strokeRect(1650, 614, 284, 308);
    context.fillStyle = "#274a5c";
    context.fillRect(1700, 664, 184, 208);
    context.fillStyle = "#d8b877";
    context.beginPath();
    context.moveTo(1792, 690);
    context.lineTo(1850, 768);
    context.lineTo(1792, 846);
    context.lineTo(1734, 768);
    context.closePath();
    context.fill();
  });
}

const ROOM_FRAGMENT = /* glsl */ `
  #ifdef USE_MAP
  {
    float seedB = fract(vPaneSeed * 7.31 + 0.17), seedC = fract(vPaneSeed * 13.7 + 0.41);
    float flip = vPaneSeed < 0.5 ? -1.0 : 1.0;
    vec3 from = vec3(vPaneAt.x * flip, vPaneAt.y, 0.0);
    vec3 ray = normalize(vPaneAt - vPaneEye);
    ray.x *= flip;
    // Parallel glass faces restore the outgoing angle after displacing the
    // entry point through the thickness of the pane.
    vec3 inside=refract(ray,vec3(0.,0.,1.),1./1.52);
    from.xy+=inside.xy*.018/max(.1,-inside.z);
    ray = mix(ray, vec3(1e-4), step(abs(ray), vec3(1e-4)));
    // The room is wider than its window, its floor a little below the sill, its ceiling above the head.
    vec3 low = vec3(-1.7 - seedB * 1.2, -roomPane.y * 0.5 - roomPane.z, -3.0 - seedC * 1.6);
    vec3 high = vec3(1.5 + seedC * 1.3, roomPane.y * 0.5 + 0.5, 0.0);
    vec3 reach = (mix(low, high, step(0.0, ray)) - from) / ray;
    float travel = min(min(reach.x, reach.y), reach.z);
    vec3 hit = from + ray * travel;
    vec3 q = clamp((hit - low) / (high - low), 0.0, 1.0) * 0.992 + 0.004;
    vec2 cell;
    if (reach.z <= reach.x && reach.z <= reach.y) cell = vec2(q.x * 0.5, q.y);
    else if (reach.x <= reach.y) cell = vec2(0.5 + q.z * 0.25, q.y);
    else if (ray.y > 0.0) cell = vec2(0.75 + q.x * 0.25, 0.5 + q.z * 0.5);
    else cell = vec2(0.75 + q.x * 0.25, q.z * 0.5);
    // Mip level from the pane's own footprint: the wall lookups jump at every corner of the room.
    float level = log2(max(length(fwidth(vPaneAt.xy)) * (1.0 + travel * 0.5) * 230.0, 1.0));
    vec3 lamp = vec3(mix(low.x, high.x, 0.42), high.y - 0.55, low.z * 0.45);
    vec3 away = hit - lamp;
    vec3 warmth = mix(vec3(1.0, 0.72, 0.4), vec3(1.0, 0.86, 0.64), seedB);
    vec3 room = textureLod(map, cell, level).rgb * warmth * (0.3 + 1.5 / (1.0 + dot(away, away) * 0.55));
    // Curtains hang just inside the glass: drawn right across in some rooms, held back in the rest.
    float across = vPaneAt.x / roomPane.x, up = vPaneAt.y / roomPane.y + 0.5;
    float drawn = seedC < 0.3 ? 1.0 : smoothstep(0.0, 0.05, abs(across) - (0.16 + 0.2 * seedB));
    float fold = 0.72 + 0.28 * sin(across * 70.0 + sin(up * 6.0 + vPaneSeed * 20.0) * 1.3);
    vec3 cloth = vec3(1.0, 0.82, 0.56) * fold * (0.55 + 0.35 * up) * mix(0.9, 1.25, seedB);
    diffuseColor.rgb *= mix(room, cloth, drawn * 0.86) * 0.95;
  }
  #endif
`;

/** A lit room behind a pane, found by walking the view ray into a box: true parallax from two triangles. */
function roomMaterial(atlas: THREE.Texture) {
  const material = new THREE.MeshBasicMaterial({
    map: atlas,
    toneMapped: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vPaneAt;\nvarying vec3 vPaneEye;\nvarying vec3 roomPane;\nvarying float vPaneSeed;",
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          mat4 paneWorld = modelMatrix * instanceMatrix;
        #else
          mat4 paneWorld = modelMatrix;
        #endif
        // The pane is a unit square scaled to its window, so one draw serves every size: tall windows have their
        // floor just under the sill, short ones sit high in the wall of the room.
        vec3 paneSize = vec3(length(paneWorld[0].xyz), length(paneWorld[1].xyz), 1.0);
        roomPane = vec3(paneSize.xy, paneSize.y > 1.8 ? 0.06 : 0.95);
        vPaneAt = position * paneSize;
        vPaneEye = (inverse(paneWorld) * vec4(cameraPosition, 1.0)).xyz * paneSize;
        vPaneSeed = fract(sin(dot(paneWorld[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 roomPane;\nvarying vec3 vPaneAt;\nvarying vec3 vPaneEye;\nvarying float vPaneSeed;",
      )
      .replace("#include <map_fragment>", ROOM_FRAGMENT);
  };
  material.customProgramCacheKey = () => "piazza-room-v2";
  return material;
}

// Back walls, side walls and the foreground curtain remain in the same
// instanced draw. A separate clear pane carries the reflection of the street.
export function furnishedWindows(kit: Kit, lit: Transform[], dim: Transform[]) {
  const map = kit.track(roomAtlas());
  map.anisotropy = kit.anisotropy;
  const unit = kit.track(new THREE.PlaneGeometry(1, 1));
  for (const sites of [lit, dim]) {
    if (!sites.length) continue;
    const m = kit.track(roomMaterial(map));
    if (sites === dim) m.color.setRGB(0.13, 0.16, 0.19);
    kit.instances(unit, m, sites, false, false);
  }
  windowGlass(kit, [...lit, ...dim]);
}
export function windowGlass(kit: Kit, sites: Transform[]) {
  if (!sites.length) return;
  const panes = kit.track(
    new THREE.MeshStandardMaterial({
      color: 0x9badbe,
      transparent: true,
      opacity: 0.08,
      roughness: 0.08,
      envMapIntensity: 1.13,
      depthWrite: false,
    }),
  );
  glazeSurface(panes);
  kit.instances(
    kit.track(new THREE.PlaneGeometry().translate(0, 0, 0.009)),
    panes,
    sites,
    false,
    false,
  );
}
