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
 * ceiling over floor. Each face is mapped onto a physical room shell.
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

// Open-front shell. Back, side walls, floor and ceiling occupy separate
// atlas cells. Window transforms supply width and height in metres.
function roomShell() {
  const p: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  function wall(
    points: number[][],
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    const start = p.length / 3;
    for (const point of points) p.push(...point);
    uv.push(x, y, x + w, y, x + w, y + h, x, y + h);
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const a = 0.507,
    b = -0.507,
    f = -0.012,
    d = -2.56;
  wall(
    [
      [b, b, d],
      [a, b, d],
      [a, a, d],
      [b, a, d],
    ],
    0,
    0,
    0.5,
    1,
  );
  wall(
    [
      [b, b, f],
      [b, b, d],
      [b, a, d],
      [b, a, f],
    ],
    0.5,
    0,
    0.25,
    1,
  );
  wall(
    [
      [a, b, d],
      [a, b, f],
      [a, a, f],
      [a, a, d],
    ],
    0.5,
    0,
    0.25,
    1,
  );
  wall(
    [
      [b, b, f],
      [a, b, f],
      [a, b, d],
      [b, b, d],
    ],
    0.75,
    0,
    0.25,
    0.5,
  );
  wall(
    [
      [b, a, d],
      [a, a, d],
      [a, a, f],
      [b, a, f],
    ],
    0.75,
    0.5,
    0.25,
    0.5,
  );
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function furnishedWindows(kit: Kit, lit: Transform[], dim: Transform[]) {
  if (!lit.length && !dim.length) return;
  const map = kit.track(roomAtlas());
  map.anisotropy = kit.anisotropy;
  const shell = kit.track(roomShell());
  for (const sites of [lit, dim]) {
    if (!sites.length) continue;
    const material = kit.track(
      new THREE.MeshBasicMaterial({
        map,
        color:
          sites === lit
            ? new THREE.Color(1.37, 0.91, 0.56)
            : new THREE.Color(0.25, 0.29, 0.34),
      }),
    );
    const wall = kit.instances(shell, material, sites, true, false);
    wall.name = "Residence / walls";
    wall.userData.fixed = true;
    wall.userData.impact = "concrete";
    interiors(kit, sites, sites === lit);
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
  const glass = kit.instances(
    kit.track(new THREE.PlaneGeometry().translate(0, 0, 0.009)),
    panes,
    sites,
    false,
    false,
  );
  glass.name = "Residence / street panes";
  kit.targets.push({ parts: [glass], kind: "pane" });
}

// The bays are in window-local metres along Z and fractions of the opening
// along X/Y. Batch by object, so a broken shade can't erase the entire room.
function interiors(kit: Kit, sites: Transform[], lit: boolean) {
  const fittings: Transform[] = [],
    books: Transform[] = [],
    cushions: Transform[] = [],
    shades: Transform[] = [],
    vases: Transform[] = [];
  const oak = kit.track(
    new THREE.MeshStandardMaterial({
      color: 0x965934,
      roughness: 0.71,
      emissive: lit ? 0x40200c : 0x140e0c,
    }),
  );
  const fabric = kit.track(
    new THREE.MeshStandardMaterial({
      color: lit ? 0xedc296 : 0xa8babc,
      roughness: 0.88,
    }),
  );
  const curtains: Transform[] = [];
  for (const [i, site] of sites.entries()) {
    const origin = new THREE.Vector3(...site.position);
    const rotation = new THREE.Euler(...(site.rotation ?? [0, 0, 0]));
    const [w, h] = site.scale!;
    function place(
      list: Transform[],
      x: number,
      y: number,
      z: number,
      a: number,
      b: number,
      c: number,
    ) {
      const offset = new THREE.Vector3(x * w, y * h, z)
        .applyEuler(rotation)
        .add(origin);
      list.push({
        position: offset.toArray(),
        rotation: site.rotation,
        scale: [a * w, b * h, c],
      });
    }
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++)
        place(
          curtains,
          side * (0.465 - j * 0.041),
          0.08,
          -0.205 + (j % 2) * 0.034,
          0.047,
          0.84,
          0.05,
        );
    }
    const sign = i % 2 ? 1 : -1;
    // A settee, a reading chair or a tall bookcase along the rear wall.
    if (i % 3 === 2) {
      for (const side of [-1, 1])
        place(fittings, 0.32 * side, -0.06, -2.27, 0.04, 0.89, 0.41);
      for (let j = 0; j < 4; j++) {
        const level = -0.464 + j * 0.265;
        place(fittings, 0, level, -2.27, 0.62, 0.034, 0.41);
        for (let k = 0; k < 6; k++) {
          const tall = 0.125 + 0.022 * ((i + j + k) % 5);
          place(
            books,
            -0.24 + 0.084 * k,
            level + 0.017 + tall / 2,
            -2.24,
            0.073,
            tall,
            0.236,
          );
        }
      }
    } else {
      const width = i % 3 ? 0.77 : 0.46;
      place(fittings, 0, -0.45, -1.89, width, 0.1, 0.76);
      place(cushions, 0, -0.344, -1.89, width, 0.115, 0.74);
      place(cushions, 0, -0.196, -2.21, width, 0.23, 0.144);
      for (const d of [-1, 1])
        place(cushions, d * width * 0.47, -0.28, -1.9, 0.063, 0.22, 0.71);
    }
    const shelf = i % 3 === 0 ? -0.155 : -0.287;
    place(fittings, 0, shelf, -0.55, 0.91, 0.036, 0.47);
    for (const side of [-1, 1])
      place(
        fittings,
        side * 0.39,
        (shelf - 0.5) / 2,
        -0.44,
        0.044,
        0.5 + shelf,
        0.06,
      );
    const top = shelf + 0.018;
    for (let j = 0; j < 4; j++) {
      const height = 0.104 + 0.029 * ((i + j * 3) % 4);
      place(
        books,
        sign * (0.09 + j * 0.056),
        top + height / 2,
        -0.56,
        0.048,
        height,
        0.164,
      );
    }
    if (lit || i % 3 === 1) {
      place(fittings, -sign * 0.17, top + 0.085, -0.49, 0.025, 0.17, 0.029);
      place(shades, -sign * 0.17, top + 0.227, -0.49, 0.24, 0.14, 0.24);
    } else place(vases, -sign * 0.17, top + 0.105, -0.48, 0.13, 0.21, 0.15);
  }
  const box = kit.track(new THREE.BoxGeometry());
  const frame = kit.instances(box, oak, fittings, true, false);
  frame.userData.fixed = true;
  frame.userData.impact = "wood";
  if (cushions.length) {
    const seats = kit.instances(box, fabric, cushions, true, false);
    seats.userData.impact = "carpet";
    seats.userData.fixed = true;
  }
  kit.instances(box, fabric, curtains, true, false).userData.impact = "carpet";
  const volumes = kit.instances(box, oak, books, true, false);
  volumes.userData.fixed = true;
  for (let i = 0; i < books.length; i++)
    volumes.setColorAt(
      i,
      new THREE.Color(
        [0x5586a8, 0xffbb75, 0x7eac94, 0xaf4040, 0xfff0cc][i % 5],
      ),
    );
  if (shades.length) {
    const light = kit.instances(
      kit.track(new THREE.CylinderGeometry(0.36, 0.5, 1, 16)),
      kit.track(
        new THREE.MeshBasicMaterial({
          color: lit ? new THREE.Color(3.2, 1.58, 0.44) : 0xc6aa84,
        }),
      ),
      shades,
      true,
      false,
    );
    light.name = "Residence / table lamps";
    kit.targets.push({ parts: [light], kind: "bulb" });
  }
  if (vases.length) {
    const vase = kit.instances(
      kit.track(
        new THREE.LatheGeometry(
          [
            [0.001, -0.5],
            [0.32, -0.5],
            [0.49, -0.24],
            [0.44, 0.16],
            [0.23, 0.36],
            [0.24, 0.5],
          ].map(([x, y]) => new THREE.Vector2(x, y)),
          12,
        ),
      ),
      kit.track(
        new THREE.MeshStandardMaterial({ color: 0x6bb2b4, roughness: 0.21 }),
      ),
      vases,
      true,
      false,
    );
    vase.name = "Residence / glazed urns";
    kit.targets.push({ parts: [vase], kind: "ceramic" });
  }
}
