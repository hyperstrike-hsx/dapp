import type { WeaponId } from "./arsenalSpec";
import type { RangeMapId } from "./mapList";

// Registration in the 600 × 200 drawing. Center each crop on its visual mass,
// not the middle of the file. The angle is the slope of the gesture towards
// the stock. The small companion is traced from a different part of the print.
type Composition = {
  focal: [x: number, y: number, scale: number, slope: number];
  motif: [x: number, y: number, span: number];
  contour: string;
};

export const compositions: Record<RangeMapId, Composition> = {
  foundry: {
    focal: [295, 101, 1.12, .10],
    motif: [83, 106, 170],
    // A curling jet of magma.
    contour: "M5 108 Q35 83 54 101 C77 70 98 105 145 38 Q125 101 77 103 Q103 92 126 116 Q73 94 78 132 C83 156 144 135 159 174 Q117 154 98 159 Q49 148 45 117 Q37 98 5 108Z M13 133 Q31 105 46 132 Q29 117 13 133Z",
  },
  courtyard: {
    focal: [277, 102, 1.02, -.08],
    motif: [535, 70, 105],
    contour: "M542 97 Q508 99 488 82 L505 81 495 51 515 59 513 42 530 49 541 33 550 53 569 41 565 61 583 54 573 80 582 81 Q562 94 545 97 Q566 136 514 131 Q556 127 542 97Z",
  },
  reactor: {
    focal: [273, 100, 1.11, -.09],
    motif: [490, 121, 190],
    // Interlocking vertebrae and the edge of the scale field.
    contour: "M390 181 Q470 87 525 79 L586 62 559 81 590 81 546 96 576 100 525 114 543 122 484 141 508 144 450 163 461 165Z",
  },
  piazza: {
    focal: [248, 96, 1.11, -.1],
    motif: [508, 121, 182],
    contour: "M430 194 Q506 166 526 122 L503 117 536 108 522 87 546 91 538 65 557 77 572 41 572 87 591 78 572 104 593 104 559 131 572 134 540 150 566 154 515 167 520 175 467 184Z",
  },
  rooftop: {
    focal: [237, 96, 1.16, .075],
    motif: [106, 97, 180],
    contour: "M158 6 A94 94 0 0 0 160 193 L148 175 A80 80 0 0 1 152 22Z M22 59 H141 L125 75 H6Z M61 150 H161 L132 180 H31Z M6 113 H75 L88 101 H19Z",
  },
  metro: {
    focal: [238, 94, 1.08, .11],
    motif: [368, 120, 194],
    contour: "M271 172 L321 99 410 80 465 105 432 107 396 126Z M309 164 L439 118 393 146Z",
  },
  docks: {
    focal: [293, 101, 1.08, .075],
    motif: [478, 109, 222],
    contour: "M362 158 Q400 168 444 91 Q481 1 587 41 C467 43 500 145 428 192 Q391 163 362 158Z",
  },
  hangar: {
    focal: [266, 96, 1.05, .09],
    motif: [474, 72, 220],
    contour: "M366 112 Q465 22 579 4 L527 34 588 23 532 61 576 59 499 94 521 97 402 137 446 107 380 139Z",
  },
  bazaar: {
    focal: [238, 102, .97, .035],
    motif: [379, 106, 150],
    contour: "M378 29 L390 70 Q424 92 395 124 L386 129 394 183 362 184 374 132 Q333 97 368 70Z M352 61 L359 165 335 175Z M401 54 L418 148 403 143Z",
  },
  outpost: {
    focal: [273, 97, 1.1, .075],
    motif: [453, 148, 196],
    contour: "M351 189 L409 133 401 152 450 113 445 129 476 101 478 134 545 92 515 137 546 124 476 181 464 159 385 188 401 175Z",
  },
  yard: {
    focal: [247, 102, 1.07, .065],
    motif: [380, 106, 168],
    contour: "M292 118 L294 91 329 86 397 51 456 72 468 93 422 84 391 108 331 151 314 113Z",
  },
  vault: {
    focal: [234, 93, 1.11, -.07],
    motif: [491, 120, 170],
    contour: "M408 149 Q445 128 456 108 L442 88 474 96 497 71 512 93 555 79 536 110 575 123 539 136 551 165 508 148 493 175 476 148 439 160 452 142Z",
  },
  canal: {
    focal: [270, 99, 1.02, -.08],
    motif: [75, 96, 166],
    contour: "M6 105 Q-1 67 24 83 Q6 27 41 49 Q75 0 91 32 Q137 15 114 54 Q162 34 138 77 Q171 86 134 119 Q158 166 116 151 Q91 187 64 148 Q45 178 29 144 Q7 159 6 105Z",
  },
  ruin: {
    focal: [286, 96, 1.09, -.07],
    motif: [483, 62, 207],
    contour: "M392 9 L567 3 505 25 582 35 516 44 575 85 510 69 557 121 476 86 483 134 431 69 407 93Z",
  },
  glasshouse: {
    focal: [244, 98, 1.1, -.065],
    motif: [501, 63, 193],
    contour: "M410 93 Q390 59 445 46 Q425 5 471 2 L556 3 Q605 3 578 52 Q613 95 556 102 L521 85 488 138 465 111 470 87 Q444 118 410 93Z",
  },
  dam: {
    focal: [245, 100, 1.03, .06],
    motif: [417, 115, 128],
    contour: "M400 64 L407 39 427 45 423 69 A44 44 0 0 1 447 124 A23 23 0 1 1 420 146 A42 42 0 0 1 400 64Z",
  },
  cinema: {
    focal: [258, 104, 1.09, .11],
    motif: [495, 155, 181],
    contour: "M402 155 C470 227 493 106 586 147 L584 177 C479 132 470 244 402 155Z M445 131 L534 80 481 129Z",
  },
  atoll:{focal:[300,85,1.105,0],motif:[54,144,122],contour:"M1 194 L15 159 Q4 143 1 103 Q21 134 22 116 L24 91 L30 122 Q49 82 44 116 L78 97 L48 127 L33 154 L61 133 L52 151 L92 145 L62 165 Q109 182 108 160 L117 190 L78 177 L65 195 L61 174 L42 168 L28 196 Z"},
  hospital:{focal:[290,103,.995,0],motif:[61,97,128],contour:"M1 95 H33 L38 85 42 100 50 64 57 109 62 95 H81 L87 101 94 69 100 109 104 95 H124 V101 H107 L98 123 94 89 89 112 80 101 H66 L55 123 50 84 43 111 38 96 36 101 H1 Z"},
  jungle:{focal:[131,95,1.18,-.045],motif:[534,68,132],contour:"M473 68 A61 61 0 1 1 595 68 L574 109 Q537 88 489 94 Z"},
  matsuri:{focal:[283,103,1.03,-.04],motif:[421,143,93],contour:"M376 161 Q370 133 392 122 Q395 97 422 115 Q456 86 451 122 Q491 122 447 157 Q444 182 417 164 Q385 201 390 163 Z"},
  eclipse:{focal:[300,94,1.07,0],motif:[300,96,162],contour:"M220 96 A80 80 0 1 1 380 96 A80 80 0 1 1 220 96 Z"},
  cathedral:{focal:[300,83,1.02,0],motif:[300,84,123],contour:"M239 84 L263 75 L248 57 L276 66 L269 39 L290 62 L300 29 L310 62 L331 39 L324 66 L352 57 L337 75 L361 84 L337 95 L352 113 L324 104 L331 131 L310 108 L300 142 L290 108 L269 131 L276 104 L248 113 L263 95 Z"},
  office: {
    focal: [229, 94, 1.015, .105],
    motif: [86, 112, 82],
    contour: "M54 122 L96 74 118 107 76 150Z",
  },
};

// Offsets in assembled millimetres, positive toward the stock and up.
// Scale multiplies the family's original crop. Unlisted pairs keep it.
type Fit = [rear: number, up: number, scale: number, slopeDelta?: number];
export const fits: Record<WeaponId, Partial<Record<RangeMapId, Fit>>> = {
  // Put the eye between cover ribs and clear of the horizontal joint.
  ak47: {
    foundry: [-10, 8, .91], courtyard: [20, 12, .91], reactor: [16, 5, .91],
    piazza: [26, 12, .87], rooftop: [29, 12, .87], metro: [34, 12, .88],
    docks: [8, 14, .94], hangar: [7, -10, .91], bazaar: [6, 9, .95],
    outpost: [26, 10, .85], yard: [-26, 7, .91], vault: [22, 10, .93],
    canal: [26, 14, .91], ruin: [-4, 6, .92], glasshouse: [21, 4, .94],
    dam: [14, 10, .92], cinema: [20, 15, .85], office: [15, 5, .94],
    atoll: [3,13,.83], hospital: [16,11,.88], jungle: [15,14,.91], cathedral: [18,14,.86], matsuri: [8,20,.89], eclipse: [16,8,.91],
  },
  // Work around the selector and keep the open jaws on the magazine well.
  m4: {
    foundry: [-9, 3, .92], courtyard: [27, 10, .93], reactor: [-8, -4, .89],
    piazza: [39, 0, .87], rooftop: [-9, 6, .9], metro: [-12, 6, .9],
    docks: [12, 2, .92], hangar: [-14, 1, .9], bazaar: [4, 2, .91],
    outpost: [-14, -2, .88], yard: [21, -1, .89], vault: [-13, 1, .9],
    canal: [18, 6, .86], ruin: [-6, -2, .91], glasshouse: [9, -3, .92],
    dam: [7, 5, .91], cinema: [30, -2, .87], office: [8, 2, .94],
    atoll: [5,4,.9], hospital: [10,1,.95], jungle: [7,2,.97], cathedral: [6,4,.93], matsuri: [8,4,.93], eclipse: [7,3,.94],
  },
  // Move snouts away from the vent slots, below the folded bipod.
  famas: {
    foundry: [31, 0, .89], courtyard: [49, -1, .89], reactor: [42, -4, .84],
    piazza: [49, -1, .86], rooftop: [21, 0, .88], metro: [16, 1, .9],
    docks: [12, -1, .93], hangar: [42, -2, .9], bazaar: [29, 0, .9],
    outpost: [38, 0, .87], yard: [36, -3, .91], vault: [24, 0, .92],
    canal: [54, -1, .9], ruin: [28, 1, .88], glasshouse: [18, 0, .95],
    dam: [34, 2, .93], cinema: [34, -3, .86], office: [39, -2, .89],
    atoll: [31,2,.85], hospital: [35,-1,.88], jungle: [39,1,.88], cathedral: [37,0,.9], matsuri: [30,1,.9], eclipse: [31,1,.91],
  },
  // The foregrip steps over the bottom of the receiver ahead of the thumb.
  uzi: {
    foundry: [6, 5, .84], courtyard: [-4, 3, .88], reactor: [-4, 5, .8],
    piazza: [5, 6, .83], rooftop: [-2, 8, .81], metro: [4, 8, .82],
    docks: [-12, 6, .88], hangar: [-4, 5, .88], bazaar: [-11, 5, .89],
    outpost: [4, 6, .81], yard: [-9, 4, .86], vault: [-4, 7, .85],
    canal: [-3, 4, .85], ruin: [-4, 5, .81], glasshouse: [-8, 3, .91],
    dam: [-13, 6, .84], cinema: [-8, 4, .82], office: [-9, 4, .86],
    atoll: [-14,3,.8], hospital: [-9,5,.85], jungle: [-8,5,.86], cathedral: [-11,6,.83], matsuri: [-8,6,.86], eclipse: [-6,5,.88],
  },
  // Keep the jaw inside the magazine, with the brow below the bolt.
  rifle: {
    foundry: [2, -2, .87], courtyard: [-7, 5, .88, -.055], reactor: [19, -3, .82, .09],
    piazza: [1, -2, .86], rooftop: [3, -1, .88], metro: [3, -1, .87],
    docks: [-8, 0, .94], hangar: [7, -3, .86], bazaar: [-2, 0, .91],
    outpost: [5, 0, .88], yard: [1, -1, .87], vault: [2, -1, .89],
    canal: [-2, 3, .87, -.065], ruin: [2, 0, .85], glasshouse: [-7, 0, .92],
    dam: [-5, 0, .88], cinema: [0, -2, .85], office: [11, 0, .86],
    atoll: [-4,0,.77], hospital: [3,-2,.83], jungle: [2,0,.81], cathedral: [0,-1,.78], matsuri: [1,-1,.78], eclipse: [0,0,.81],
  },
  // Give the muzzle ornament space. Keep the crown below the slide bevel.
  deagle: {
    foundry: [9, -1, .86], courtyard: [15, -1, .91], reactor: [10, -2, .83],
    piazza: [8, -2, .87], rooftop: [9, 0, .85], metro: [11, 1, .87],
    docks: [7, 0, .92], hangar: [8, -1, .9], bazaar: [15, -1, .91],
    outpost: [13, -1, .86], yard: [16, -2, .89], vault: [12, -1, .88],
    canal: [16, -1, .88], ruin: [10, -1, .85], glasshouse: [12, -1, .92],
    dam: [9, 0, .88], cinema: [7, -2, .83], office: [16, -2, .89],
    atoll: [11,-2,.81], hospital: [12,0,.87], jungle: [14,0,.9], cathedral: [13,-2,.87], matsuri: [9,1,.87], eclipse: [11,0,.91],
  },
};
