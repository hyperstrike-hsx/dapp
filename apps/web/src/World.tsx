import { prepareContacts } from "./range/contactSurfaces";
import { soils } from "./range/looseGround";
import { present } from "./range/presentation";
import {practicals} from "./range/practicals";
import { dressSurfaces } from "./range/grain";
import {vehicleSound} from './range/vehicleSound';
import {instruments, type Device} from "./range/instruments";
import { performanceWindow, type IndicativeIndex } from "@hyperstrike/market-types";
import { lanes } from "../../../packages/range-drill/index";
import { shotQuery, throughGlass } from "./range/shotQuery";
import { FinishSwap, type FinishEvent, type FinishReward } from "./FinishReveal";
import { finishFanfare } from "./range/sound";
import { earnFinish, getCollection, cycleFinish, families, issue } from "./range/families";
import { loadFinishArt } from "./range/weapon";
import { surfaceQueue } from "./range/surfaceQueue";
import { fireStress } from "./range/fireStress";
import { destruction } from "./range/fracture";
import { warmPasses } from "./range/warmPasses";
import { practice } from "./range/practice";
import { flashlight } from "./range/practical";
import { rangeFauna } from "./range/fauna";
import { localWildlife } from "./range/wildlife";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { fetchProbe } from "./range/probes";
import { useRangeLighting } from "./range/pointLights";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { flashTexture } from "./range/foundryFx";
import { FOUNDRY_GRADE, protectBloom, foundryBounce, classifyFoundryDetails } from "./range/foundryLook";
import { paintFoundryPanel, stationHardware } from "./range/foundryStation";
import { handling } from "./range/weaponDetails";
import { createBallistics } from "./range/ballistics";
import { localReflections } from "./range/roomLight";
import { displayMaterial, projectUv } from "./range/environment";
import { directions } from "./range/maps/venue";
import { workshop, type RoomAction } from "./range/maps/workshop";
import { mountGallery } from "./range/gallery";
import { addLandmarks } from "./range/maps/landmarks";
import { loadDistrict } from "./range/skyline";
import { profile } from "./range/architecture";
import { loadSections, withSections, type Pack } from "./range/sections";
import { loadMap, type BuildMap } from "./range/maps";
import { batchVisibility } from "./range/batchVisibility";
import { leanShadowMaps, releasePictures } from "./range/memory";
import { createRangeSound } from "./range/sound";
import { createAmbience } from "./range/ambience";
import { rangeFov } from "./range/fov";
import { onRangeVolume, rangeVolume, setRangeVolume, toggleRangeMute } from "./range/volume";
import { createSkyBackdrop, type SkyBackdrop } from "./range/skyBackdrop";
import { MultisampledRenderPass } from "./range/msaaPass";
import { surveySolids, type Solids } from "./range/solids";
import type { RangeMapId } from "./range/mapList";
import { VolumetricPass } from "./range/volumetric";
import { createArsenal, type ReloadSound, type RigPose, type Timeline, type WeaponRig } from "./range/arsenal";
import { buildContact, type Contact } from "./range/collider";
import { createTrigger, nextMode, pressTrigger, releaseTrigger, resetTrigger, takeShot, type FireMode, type WeaponSpec } from "./range/arsenalSpec";
import { createArms, emptyPose } from "./range/hands";
import { RangeHud, type WeaponHud } from "./RangeHud";
import { RangeTouch } from "./RangeTouch";
import { leanAssets, leanCanvas, leanTextureSize, leanUrl, textureLimit, touchControls, type RangeControl, type TouchApi } from "./range/touch";
import { createStrikeFx } from "./range/strikeFx";
import { ALARM_FROM, createHorde, type HordeHud } from "./range/horde";
import { createSequenceDetector } from "./range/konami";
import { withOpaqueOccluders } from "./opaqueOcclusion";
import { BUY_HSX, hitsHsxBuy, drawHsxChart, subscribeHsxChart } from "./hsxChart";
import type { PortfolioDisplayEntry, IndexMarket, VoteCount, VoteSide } from "./types";

type Props = {
  quality?: "HIGH" | "PERFORMANCE";
  map?: RangeMapId;
  markets: IndexMarket[];
  quotes?: IndicativeIndex[];
  onSelect: (market: IndexMarket) => void;
  onReward: (event: FinishReward) => void;
  onDevice?: (id:Device) => void;
  onRoomAction?: (label: string | null) => void;
  onProximity: (market: IndexMarket | null) => void;
  presenting?: boolean;
  entered: boolean;
  onEntered: () => void;
  onLockChange: (locked: boolean) => void;
  onAmmoChange: (magazine: number, reserve: number, reloading: boolean) => void;
  onVote: (market: IndexMarket, side: VoteSide) => void;
  votes: Record<string, VoteCount>;
  portfolio: PortfolioDisplayEntry[];
  onFurnace: () => void;
  onFurnaceProximity: (nearby: boolean) => void;
  onChart: () => void;
  onChartProximity: (nearby: boolean) => void;
  onReady: () => void;
  /** How many of the map's files have arrived, of how many asked for so far. */
  onProgress?: (done: number, total: number) => void;
  /** Filled in with what the app shell may ask of the range: start play, pause, use. */
  control?: MutableRefObject<RangeControl | null>;
  /** The browser took the graphics context away, which on a phone means it ran out of memory. */
  onContextLost?: () => void;
  onStartError?: (message: string) => void;
};

const BRAND = 0x8ef5e3;
const STRIKE_ORANGE = 0xe89a42;
const YES_LIGHT = 0x6df3b6;
const NO_LIGHT = 0xf06d63;

/** One index on the position wall: every call held on it, market by market. */
function indexLcdTexture(ticker: string, entries: PortfolioDisplayEntry[], lcd: number, offered: number, live: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, "#071f24");
  gradient.addColorStop(1, "#02090b");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = lcd % 2 ? "#e89a42" : "#8ef5e3";
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = "#668d8f";
  ctx.font = "800 25px monospace";
  ctx.fillText(`PORTFOLIO CONTROL / LCD ${String(lcd + 1).padStart(2, "0")}`, 46, 66);
  ctx.textAlign = "right";
  ctx.fillText(`${offered} ${live ? "LIVE" : "PAPER"} MARKET${offered === 1 ? "" : "S"}`, 978, 66);
  ctx.textAlign = "left";
  ctx.fillStyle = "#eff3ee";
  ctx.font = "italic 900 74px Arial";
  ctx.fillText(ticker.replace("HS-", ""), 46, 158, 520);
  const exposure = entries.reduce((sum, entry) => sum + entry.amount, 0);
  ctx.textAlign = "right";
  ctx.fillStyle = entries.length ? "#e89a42" : "#55787a";
  ctx.font = "900 54px monospace";
  ctx.fillText(entries.length ? `$${exposure.toFixed(2)}` : "NO CALLS", 978, 154);
  ctx.textAlign = "left";
  ctx.strokeStyle = "#1d4047";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(46, 190); ctx.lineTo(978, 190); ctx.stroke();
  if (!entries.length) {
    ctx.fillStyle = "#55787a";
    ctx.font = "700 26px monospace";
    ctx.fillText("SHOOT YES OR NO TO STAGE A CALL", 48, 262);
    if (offered > 1) ctx.fillText("SHOOT THE DIAL TO TURN TO THE NEXT MARKET", 48, 306);
  }
  entries.slice(0, 3).forEach((entry, row) => {
    const y = 258 + row * 92;
    ctx.fillStyle = entry.side === "YES" ? "#6df3b6" : "#f06d63";
    ctx.font = "900 50px monospace";
    ctx.fillText(entry.side, 46, y);
    ctx.fillStyle = "#eff3ee";
    ctx.font = "800 36px monospace";
    ctx.fillText(entry.label, 176, y - 4, 500);
    ctx.textAlign = "right";
    ctx.fillStyle = "#e89a42";
    ctx.fillText(`$${entry.amount.toFixed(2)}`, 978, y - 4);
    ctx.textAlign = "left";
    ctx.fillStyle = "#668d8f";
    ctx.font = "700 21px monospace";
    ctx.fillText(`${entry.contracts} CONTRACTS · ${Math.round(entry.entryPrice)}¢ ENTRY`, 178, y + 28);
  });
  if (entries.length > 3) {
    ctx.fillStyle = "#9fb7b8";
    ctx.font = "800 22px monospace";
    ctx.textAlign = "right";
    ctx.fillText(`+${entries.length - 3} MORE`, 978, 540);
  }
  const texture = new THREE.CanvasTexture(leanCanvas(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The dial that turns a station to its next market: which one is up, out of how many. */
function paintDial(canvas: HTMLCanvasElement, shown: number, total: number, accent: string) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = "#07191e";
  ctx.beginPath(); ctx.arc(128, 128, 126, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 9;
  // A ring broken into one arc per market, the one on show drawn solid.
  for (let i = 0; i < total; i += 1) {
    const from = -Math.PI / 2 + (i / total) * Math.PI * 2 + 0.09, to = -Math.PI / 2 + ((i + 1) / total) * Math.PI * 2 - 0.09;
    ctx.globalAlpha = i === shown ? 1 : 0.28;
    ctx.beginPath(); ctx.arc(128, 128, 110, from, to); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#f4fffa";
  ctx.textAlign = "center";
  ctx.font = "900 76px Arial";
  ctx.fillText(`${shown + 1}/${total}`, 128, 150);
  ctx.fillStyle = accent;
  ctx.font = "800 21px monospace";
  ctx.fillText("SHOOT · NEXT", 128, 192);
  ctx.textAlign = "left";
}

function controlCenterTexture(entry: PortfolioDisplayEntry | null, index: number, total: number, committed: number, lcd = index) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, "#071f24");
  gradient.addColorStop(1, "#02090b");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = lcd % 2 ? "#e89a42" : "#8ef5e3";
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  ctx.fillStyle = "#668d8f";
  ctx.font = "800 25px monospace";
  ctx.fillText(`PORTFOLIO CONTROL / LCD ${String(lcd + 1).padStart(2, "0")}`, 46, 66);
  if (!entry) {
    ctx.fillStyle = "#8ef5e3";
    ctx.font = "italic 900 58px Arial";
    ctx.fillText(index === 0 ? `${total} REGISTERED CALLS` : "LATEST CALLS", 46, 172);
    ctx.fillStyle = "#eff3ee";
    ctx.font = "900 94px monospace";
    ctx.fillText(index === 0 ? `$${committed.toFixed(2)}` : "—", 45, 300);
    ctx.fillStyle = "#55787a";
    ctx.font = "700 24px monospace";
    ctx.fillText(index === 0 ? "TOTAL PAPER EXPOSURE" : "FIRE A MARKET · ARM · SUBMIT", 48, 354);
  } else {
    const sideColor = entry.side === "YES" ? "#6df3b6" : "#f06d63";
    ctx.fillStyle = "#eff3ee";
    ctx.font = "italic 900 54px Arial";
    ctx.fillText(`${entry.marketName.replace("HS-", "")} ${entry.label}`.toUpperCase(), 46, 160, 910);
    ctx.fillStyle = sideColor;
    ctx.font = "900 104px monospace";
    ctx.fillText(entry.side, 44, 292);
    ctx.fillStyle = "#9fb7b8";
    ctx.font = "800 27px monospace";
    ctx.fillText(`${entry.contracts} CONTRACTS · ${Math.round(entry.entryPrice)}¢ ENTRY`, 48, 356);
    ctx.fillStyle = "#e89a42";
    ctx.font = "900 42px monospace";
    ctx.fillText(`$${entry.amount.toFixed(2)} EXPOSURE`, 48, 424);
    ctx.fillStyle = "#55787a";
    ctx.font = "700 21px monospace";
    ctx.fillText(`RESOLVES ${entry.resolves}`, 48, 484);
  }
  const texture = new THREE.CanvasTexture(leanCanvas(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function marketLightColor(market: IndexMarket, count?: VoteCount) {
  if (!count || count.YES === count.NO) return market.accent;
  return count.YES > count.NO ? YES_LIGHT : NO_LIGHT;
}

function wordmarkTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 320;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = "center";
  const wordGradient = ctx.createLinearGradient(290, 0, 1240, 0);
  wordGradient.addColorStop(0, "#cffff6");
  wordGradient.addColorStop(0.48, "#8ef5e3");
  wordGradient.addColorStop(1, "#e89a42");
  ctx.save();
  ctx.translate(768, 0);
  ctx.transform(1, 0, -0.14, 1, 0, 0);
  ctx.fillStyle = wordGradient;
  ctx.strokeStyle = "rgba(3,15,18,.9)";
  ctx.lineWidth = 8;
  ctx.font = "italic 950 152px Arial Black, Arial";
  ctx.letterSpacing = "-12px";
  ctx.strokeText("HYPERSTRIKE", 0, 172);
  ctx.fillText("HYPERSTRIKE", 0, 172);
  ctx.restore();
  ctx.strokeStyle = "rgba(142,245,227,.76)";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(250, 205);
  ctx.bezierCurveTo(480, 158, 570, 252, 790, 204);
  ctx.bezierCurveTo(980, 164, 1090, 221, 1278, 188);
  ctx.stroke();
  ctx.strokeStyle = "rgba(232,154,66,.7)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(306, 218);
  ctx.bezierCurveTo(505, 188, 620, 264, 846, 215);
  ctx.stroke();
  ctx.fillStyle = "#78a7aa";
  ctx.font = "700 21px monospace";
  ctx.letterSpacing = "7px";
  ctx.fillText("TRADE THE CS2 ECONOMY / CANONICAL INDEX MARKETS", 768, 274);
  const texture = new THREE.CanvasTexture(leanCanvas(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A YES / NO target: the side, and under it the contracts staged on it so far and what they cost. */
function paintOutcome(canvas: HTMLCanvasElement, side: VoteSide, staged: number, cents: number, live = false) {
  const ctx = canvas.getContext("2d")!;
  const yes = side === "YES";
  const accent = yes ? "#6df3b6" : "#ff776f";
  const gradient = ctx.createLinearGradient(0, 0, 512, 192);
  gradient.addColorStop(0, yes ? "#102d2b" : "#301b20");
  gradient.addColorStop(1, "#07191e");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, 506, 186);
  ctx.textAlign = "left";
  ctx.fillStyle = accent;
  ctx.font = "900 78px Arial";
  ctx.letterSpacing = "0px";
  ctx.fillText(side, 28, 112);
  ctx.font = "700 19px monospace";
  ctx.letterSpacing = "3px";
  if (staged > 0) {
    // Staged: the count is the headline, with the price and the stake it adds up to.
    ctx.textAlign = "right";
    ctx.font = "900 78px Arial";
    ctx.letterSpacing = "0px";
    ctx.fillStyle = "#f4fffa";
    ctx.fillText(`×${staged}`, 486, 112);
    ctx.font = "700 19px monospace";
    ctx.letterSpacing = "2px";
    ctx.fillStyle = accent;
    ctx.fillText(`$${((staged * cents) / 100).toFixed(2)} STAKE`, 484, 153);
    ctx.textAlign = "left";
    ctx.fillStyle = "#b6cecf";
    ctx.fillText(`@ ${cents}¢ · SHOOT +1`, 29, 153);
  } else {
    ctx.fillStyle = "#b6cecf";
    ctx.fillText(live ? "PRESS E · WALLET TICKET" : `SHOOT · +1 @ ${cents}¢`, 29, 153);
  }
}

function outcomeTexture(side: VoteSide, staged: number, cents: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  paintOutcome(canvas, side, staged, cents);
  const texture = new THREE.CanvasTexture(canvas); // repainted in place, so it keeps its own canvas
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function environmentSignTexture(title: string, subtitle: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createLinearGradient(0, 0, 1024, 256);
  gradient.addColorStop(0, "#0b252b");
  gradient.addColorStop(1, "#07171b");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = "#8ef5e3";
  ctx.fillRect(0, 0, 11, 256);
  ctx.fillStyle = "#effffc";
  let titleSize = 72;
  ctx.font = `900 ${titleSize}px Arial`;
  while (ctx.measureText(title).width > 900 && titleSize > 42) {
    titleSize -= 2;
    ctx.font = `900 ${titleSize}px Arial`;
  }
  ctx.fillText(title, 52, 120);
  ctx.fillStyle = "#c1ddd7";
  ctx.font = "700 25px monospace";
  ctx.letterSpacing = "2px";
  ctx.fillText(subtitle, 55, 180, 910);
  const texture = new THREE.CanvasTexture(leanCanvas(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function rangeDecalTexture(label: string, detail: string, orange = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 448;
  const ctx = canvas.getContext("2d")!;
  const accent = orange ? "#e89a42" : "#8ef5e3";
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, "#07171b");
  gradient.addColorStop(1, "#02090c");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 9;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);
  ctx.fillStyle = accent;
  ctx.fillRect(10, 10, 22, canvas.height - 20);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#effffc";
  ctx.font = "italic 900 146px Arial";
  ctx.fillText(label, 72, 220);
  ctx.fillStyle = accent;
  ctx.font = "800 35px monospace";
  ctx.letterSpacing = "5px";
  ctx.fillText(detail, 78, 324);
  ctx.fillStyle = "#668d8f";
  ctx.font = "700 22px monospace";
  ctx.letterSpacing = "3px";
  ctx.fillText("HYPEREVM NATIVE / WAYFINDING", 79, 377);
  const texture = new THREE.CanvasTexture(leanCanvas(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function smooth01(value: number) {
  const clamped = THREE.MathUtils.clamp(value, 0, 1);
  return clamped * clamped * (3 - 2 * clamped);
}

export function World({ quality="HIGH", map="foundry", markets, quotes, onSelect, onProximity, onDevice, onRoomAction, onReward, presenting=false, entered, onEntered, onLockChange, onAmmoChange, onVote, votes, portfolio, onFurnace, onFurnaceProximity, onChart, onChartProximity, onReady, onProgress, control, onContextLost, onStartError }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const scopeRef = useRef<HTMLDivElement>(null);
  const preview = useRef(presenting);
  useEffect(() => { preview.current = presenting; }, [presenting]);
  const enteredRef = useRef(entered);
  const selectRef = useRef(onSelect);
  const proximityRef = useRef(onProximity);
  // A range can outlive its HUD during a hot reload or a map change.
  const wildlifeTrips = useRef(new Map<RangeMapId,number>());
  const checkpoint = useRef<{map: RangeMapId; x:number; z:number; yaw:number; pitch:number} | null>(null);
  const roomPrompt = useRef<string | null>(null);
  const roomSink = useRef<Props["onRoomAction"]>(undefined);
  useEffect(() => {
    const sink = typeof onRoomAction === "function" ? onRoomAction : undefined;
    roomSink.current = sink;
    sink?.(roomPrompt.current);
    return () => {
      if (roomPrompt.current !== null) sink?.(null);
      roomSink.current = undefined;
    };
  }, [onRoomAction]);
  const enteredEventRef = useRef(onEntered);
  const lockRef = useRef(onLockChange);
  const ammoRef = useRef(onAmmoChange);
  const voteRef = useRef(onVote);
  const votesRef = useRef(votes);
  const furnaceRef = useRef(onFurnace);
  const furnaceProximityRef = useRef(onFurnaceProximity);
  const chartRef = useRef(onChart);
  const chartProximityRef = useRef(onChartProximity);
  const readyRef = useRef(onReady);
  const progressRef = useRef(onProgress);
  const lostRef = useRef(onContextLost);
  const quotesRef=useRef(quotes);
  const refreshQuotes=useRef<(() => void)|null>(null);
  useEffect(()=>{
    const before=quotesRef.current;
    quotesRef.current=quotes;
    if(quotes?.some((q,i)=>q.observedAt!==before?.[i]?.observedAt||q.status!==before?.[i]?.status)) refreshQuotes.current?.();
  },[quotes]);
  const portfolioRef = useRef(portfolio);
  const lcdRefreshRef = useRef<(() => void) | null>(null);
  // Play is either a captured mouse or, on a touch screen, the on-screen controls being up. The
  // capture is held by the mount rather than the canvas, and the touch state lives here rather than
  // in the scene, so the same input bindings survive renderer rebuilds.
  const [touch] = useState(touchControls);
  const touchPlayRef = useRef(false);
  /** When a click last asked for the pointer and has not been answered yet (0 otherwise). */
  const askedRef = useRef(0);
  const touchApiRef = useRef<TouchApi | null>(null);
  const syncPlayRef = useRef<() => void>(() => {});
  const useActionRef = useRef<() => void>(() => {});
  /** The scene is built and drawing (false while a map loads). */
  const [live, setLive] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [weaponHud, setWeaponHud] = useState<WeaponHud | null>(null);
  const [hordeHud, setHordeHud] = useState<HordeHud | null>(null);
  /** The last YES / NO target struck: which market and side, and how many in a row. */
  const [finishEvent, setFinishEvent] = useState<FinishEvent | null>(null);
  const marker = useRef<HTMLDivElement>(null);
  const [score, setScore] = useState<string|null>(null);
  const [strike, setStrike] = useState<{ id: number; market: number; side: VoteSide; streak: number } | null>(null);

  useEffect(() => { enteredRef.current = entered; }, [entered]);
  useEffect(() => { selectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { proximityRef.current = onProximity; }, [onProximity]);
  useEffect(() => { enteredEventRef.current = onEntered; }, [onEntered]);
  useEffect(() => { lockRef.current = onLockChange; }, [onLockChange]);
  useEffect(() => { ammoRef.current = onAmmoChange; }, [onAmmoChange]);
  useEffect(() => { voteRef.current = onVote; }, [onVote]);
  useEffect(() => { votesRef.current = votes; }, [votes]);
  useEffect(() => { furnaceRef.current = onFurnace; }, [onFurnace]);
  useEffect(() => { furnaceProximityRef.current = onFurnaceProximity; }, [onFurnaceProximity]);
  useEffect(() => { chartRef.current = onChart; }, [onChart]);
  useEffect(() => { chartProximityRef.current = onChartProximity; }, [onChartProximity]);
  useEffect(() => { readyRef.current = onReady; }, [onReady]);
  useEffect(() => { progressRef.current = onProgress; }, [onProgress]);
  useEffect(() => { lostRef.current = onContextLost; }, [onContextLost]);
  useEffect(() => { portfolioRef.current = portfolio; lcdRefreshRef.current?.(); }, [portfolio]);
  useEffect(() => {
    if (!control) return;
    control.current = {
      engage: () => {
        const mount = mountRef.current;
        if (touch) { touchPlayRef.current = true; syncPlayRef.current(); return Promise.resolve(); }
        if (!mount || document.pointerLockElement === mount) return Promise.resolve();
        const ask = (): Promise<void> => {
          try { return Promise.resolve(mount.requestPointerLock()); } catch (error) { return Promise.reject(error); }
        };
        askedRef.current = performance.now();
        // A browser refuses the pointer for about a second after Escape, while the click that asked
        // still counts for a few more: ask once again before calling it refused.
        return ask().catch(() => new Promise<void>((resolve, reject) => {
          window.setTimeout(() => {
            if (!askedRef.current || document.pointerLockElement === mount) resolve();
            else ask().then(resolve, reject);
          }, 1300);
        }));
      },
      pause: () => {
        askedRef.current = 0;
        if (touch) { touchPlayRef.current = false; syncPlayRef.current(); }
        else if (document.pointerLockElement === mountRef.current) document.exitPointerLock();
      },
      use: () => useActionRef.current(),
    };
    // Answered either way: the pointer was taken, or the player let go of it.
    const answered = () => { askedRef.current = 0; };
    document.addEventListener("pointerlockchange", answered);
    return () => { control.current = null; document.removeEventListener("pointerlockchange", answered); };
  }, [control, touch]);

  const [sections, setSections] = useState<{id: RangeMapId; pack: Pack; build: BuildMap; skyline?: Float32Array; high:boolean}>();
  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    const high = quality === "HIGH";
    Promise.all([loadSections(map,signal).catch(error => {
      if (!signal.aborted) console.warn("Using fallback range sections", error);
      return {};
    }), loadDistrict(map, high, signal).catch(error => {
      if (!signal.aborted) console.warn("Using fallback skyline", error);
      return undefined;
    }), loadMap(map)]).then(([pack,skyline,build]) => {
      if (!signal.aborted) setSections({id:map,pack,skyline,high,build});
    }).catch(error => {
      if (!signal.aborted) {
        console.error("Could not load range", map, error);
        onStartError?.("Could not load this range. Please retry.");
      }
    });
    return () => controller.abort();
  }, [map,quality]);
  useEffect(() => {
    if (sections?.id !== map || sections.high !== (quality === "HIGH")) return;
    const mount = mountRef.current;
    if (!mount) return;
    let disposed = false;
    let live = false;
    setLive(false);
    setPlaying(false);
    /** The player means to be playing: the mouse is captured, or the touch controls are up. */
    const wanted = () => (touch ? touchPlayRef.current : document.pointerLockElement === mount);
    /** ...and the map is there to play in. */
    const playing = () => live && wanted();
    // Overrun by the horde: the player can still look around, but no longer moves, shoots or handles anything.
    const fallen = () => horde.phase === "over";
    const acting = () => playing() && !fallen();

    const loadingManager = new THREE.LoadingManager();
    if (leanAssets()) loadingManager.setURLModifier(leanUrl);
    loadingManager.onProgress = (_url, done, total) => { if (!disposed) progressRef.current?.(done, total); };
    loadingManager.itemStart("hyperstrike-world-bootstrap");

    const scene = new THREE.Scene();

    const art = map === "foundry" ? null : directions[map];
    const camera = new THREE.PerspectiveCamera(rangeFov(), mount.clientWidth / mount.clientHeight, 0.16, 110);
    camera.position.set(0, 1.62, 7.2);
    camera.rotation.order = "YXZ";
    const viewModelScene = new THREE.Scene();
    const viewModelCamera = new THREE.PerspectiveCamera(54, mount.clientWidth / mount.clientHeight, 0.01, 12);
    viewModelCamera.position.set(0, 0, 0);
    viewModelScene.add(viewModelCamera);
    viewModelScene.add(new THREE.HemisphereLight(0xd9ecec, 0x2a2622, .43));

    // Every frame is drawn into the composer's own buffers and reaches the canvas as one flat picture, so the
    // canvas wants neither multisampling nor depth of its own: at this size they would be 130 MB held for nothing.
    const renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, powerPreference: "high-performance", stencil: false });
    // Internal resolution: HIGH renders close to a retina panel's native pixels and supersamples a
    // little on standard-density screens. Keep the chosen resolution throughout play.
    const pixelBudget=quality==="HIGH"?4_000_000:1_800_000;
    const initialPixelRatio = Math.min(quality==="HIGH"?Math.max(window.devicePixelRatio,1.25):window.devicePixelRatio, quality==="HIGH"?2:1.4, Math.sqrt(pixelBudget / (mount.clientWidth * mount.clientHeight)));
    renderer.setPixelRatio(initialPixelRatio);
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = false;
    renderer.debug.checkShaderErrors = import.meta.env.DEV;
    // A phone's browser closes a page that holds a desktop's worth of textures. three.js scales any
    // image or canvas down to this limit as it uploads it, so one number caps the whole range.
    // (Shadow maps read the real limit when the renderer was made and are not affected.)
    if (leanAssets()) renderer.capabilities.maxTextureSize = Math.min(renderer.capabilities.maxTextureSize, leanTextureSize());
    mount.appendChild(renderer.domElement);
    // Say so rather than leave a black view. (Unloading a map drops its own context; that is not this.)
    const onLost = (event: Event) => { event.preventDefault(); if (!disposed) lostRef.current?.(); };
    renderer.domElement.addEventListener("webglcontextlost", onLost);

    const restoreLights = useRangeLighting();
    const probeRequest = new AbortController();
    const lighting = fetchProbe(map, probeRequest.signal);
    const sound = createRangeSound(map);
    sound.setVolume(rangeVolume());
    const offVolume = onRangeVolume((level) => sound.setVolume(level));
    const ambience = createAmbience(sound, map);
    // The map's own props, read off a plan of the floor once everything has loaded (range/solids.ts).
    let solids: Solids | null = null;
    let animals: ReturnType<typeof localWildlife> = null;
    let alarm = false;
    const mapOptions = {
      skyline: sections.skyline,
      scene, renderer, quality, loadingManager,
      cue: ambience.cue,
      blocked: (x:number, z:number) => solids?.blocked(x, z) ?? false,
    };
    const surfaces = surfaceQueue(loadingManager);
    const range = withSections(sections.pack, () => surfaces.build(() => sections.build(mapOptions)));
    setScore(null);
    setFinishEvent(null);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let reveal: FinishEvent | null = null;
    let inspectAfter = -1;
    const sweep = new THREE.Color();
    const announce = (event: FinishEvent) => {
      const { at, id } = event;
      reveal = event;
      sweep.setHex((id ? families[id] : issue)[2]);
      if (event.kind !== "swap") {
        releaseTrigger(trigger);
        resetTrigger(trigger);
        finishFanfare(sound);
        inspectAfter = reducedMotion ? -1 : at + 340;
        // The reward belongs to the shell so the mouse can be released without
        // tearing it down along with the active-play HUD.
        onReward(event);
        release();
      } else {
        setFinishEvent(event);
        inspectAfter = -1;
        ambience.cue("relayClack", null, { gain: 0.44 });
      }
    };
    const clearReveal = () => {
      if (!reveal) return;
      weaponRim.position.x = 2.79;
      weaponRim.color.copy(rimColor);
      weaponRim.intensity = 2.25;
      inspectAfter = -1;
      reveal = null;
      setFinishEvent(null);
    };
    const changeFinish = (direction: 1 | -1) => announce({ id: cycleFinish(direction), at: performance.now(), kind: "swap" });
    const drill = practice(scene, map, ambience.cue, setScore, (id) => {
      const known = getCollection().owned.includes(id);
      const result = earnFinish(id);
      announce({ id, at: performance.now(), kind: known ? "repeat" : "unlock" });
      return result;
    }, camera);
    const props = surfaces.build(() => workshop(map, range, mapOptions, sound, drill));
    let roomAction: RoomAction | null = null;
    const setRoomPrompt = (label: string | null) => {
      if (label === roomPrompt.current) return;
      roomPrompt.current = label;
      roomSink.current?.(label);
    };
    const stress = import.meta.env.DEV && new URLSearchParams(location.search).has("fireStress")
      ? fireStress(scene, range) : undefined;
    const motors=vehicleSound(scene,sound);
    const extinguishLights=practicals(scene,range);
    const damage = destruction(scene,range,quality === "HIGH",ambience.cue,stress?.roll);
    const look = range.look;
    const exposure = look.exposure * .946;
    if (quality === "HIGH") localReflections(scene, range.probeAt, Math.max(6, Math.min(16, look.hazeCeiling)));
    const releaseGrain = dressSurfaces(mapOptions, map);
    scene.background = new THREE.Color(look.background);
    scene.fog = new THREE.FogExp2(look.fog, look.fogDensity * .78);
    renderer.toneMappingExposure = exposure;
    camera.far = look.far;
    camera.updateProjectionMatrix();

    const ballistics = createBallistics(scene, ambience.cue);
    range.mirrorHidden.push(...ballistics.transient);
    const strikeFx = createStrikeFx(scene);
    range.mirrorHidden.push(...strikeFx.transient);
    let strikeId = 0, strikeStreak = 0, lastStrikeAt = -1e6;
    const strikeNormal = new THREE.Vector3();
    const soil = soils.get(scene);
    const shootableObjects = range.shootable;
    const furnaceMeshes = range.furnaceMeshes;
    const environmentTextures: THREE.Texture[] = [];

    // The scene pass is multisampled on HIGH (see MultisampledRenderPass); `?msaa=N` overrides for testing.
    const requestedSamples = Number(new URLSearchParams(window.location.search).get("msaa") ?? NaN);
    const samples = Math.min(renderer.capabilities.maxSamples, Number.isFinite(requestedSamples) ? requestedSamples : quality === "HIGH" ? 4 : 0);
    const composer = new EffectComposer(renderer);
    const scenePass = new MultisampledRenderPass(scene, camera, samples);
    composer.addPass(scenePass);
    composer.setPixelRatio(initialPixelRatio);
    const aoPass = new GTAOPass(scene, camera, mount.clientWidth, mount.clientHeight);
    const renderAO = aoPass.render.bind(aoPass);
    // The sharp sky dome (HIGH only) stands in for the background, so it stays out of the depth passes.
    let backdrop: SkyBackdrop | null = null;
    let smallDetails: ReadonlySet<THREE.Object3D> | undefined;
    // The global normal override cannot skin the animal rigs. Reuse each
    // animated vertex program and its live bone uniforms in the depth pass.
    const animalNormals: {mesh:THREE.Mesh, color:THREE.ShaderMaterial, normal:THREE.ShaderMaterial}[]=[];
    aoPass.render = (...args: Parameters<typeof aoPass.render>) => {
      const dome = backdrop?.mesh, shown = dome?.visible ?? false;
      if (dome) dome.visible = false;
      for(const entry of animalNormals) entry.mesh.material=entry.normal;
      try {
        withOpaqueOccluders(scene, () => renderAO(...args), smallDetails);
      } finally {
        for(const entry of animalNormals) entry.mesh.material=entry.color;
        if (dome) dome.visible = shown;
      }
    };
    aoPass.enabled = quality === "HIGH";
    aoPass.updateGtaoMaterial({ radius: 0.55, samples: 8, distanceExponent: 1.4, thickness: 0.6, distanceFallOff: 1 });
    aoPass.updatePdMaterial({ samples: 8, rings: 2, radius: 4 });
    aoPass.blendIntensity = 0.82;
    // Keep contact occlusion at half resolution independently of the sharp scene.
    const sizeAO = aoPass.setSize.bind(aoPass);
    aoPass.setSize = (w: number, h: number) => sizeAO(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
    composer.addPass(aoPass);
    // Sun shafts are marched against the opaque depth the occlusion pass already produced.
    const volumetricPass = new VolumetricPass(camera, range.sun, aoPass.depthTexture, look.haze.clone());
    volumetricPass.density = look.hazeDensity * .79;
    if (quality === "HIGH") {
      // GTAO still computes normals, occlusion and denoising. Apply its multiply
      // before scattering in the same shader, avoiding three full-size HDR passes.
      scenePass.directResolve = true;
      aoPass.output = GTAOPass.OUTPUT.Off;
      aoPass.needsSwap = false;
      volumetricPass.useOcclusion(aoPass.pdRenderTarget.texture, aoPass.blendIntensity, scenePass.resolvedColor);
      volumetricPass.useDensityVolume();
    }
    volumetricPass.resolutionScale = quality === "HIGH" ? .55 : .4;
    volumetricPass.sunScatter = art?.scatter ?? 1.6;
    if (!art) volumetricPass.skylightPitch = 1.15;
    volumetricPass.ceiling = look.hazeCeiling;
    volumetricPass.ceilingFade = look.hazeFade;
    volumetricPass.enabled = quality === "HIGH";
    volumetricPass.glows.push(...range.glows);
    composer.addPass(volumetricPass);
    const weaponPass = new RenderPass(viewModelScene, viewModelCamera);
    weaponPass.clear = false;
    weaponPass.clearDepth = true;
    const renderWeapon = weaponPass.render.bind(weaponPass);
    weaponPass.render = (...args: Parameters<typeof weaponPass.render>) => {
      // World shadows are static; only the rifle's own shadow map refreshes each frame.
      if (quality === "HIGH") renderer.shadowMap.needsUpdate = true;
      renderWeapon(...args);
    };
    composer.addPass(weaponPass);
    const bloomStrength = (art?.bloom ?? .128) * .81;
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(mount.clientWidth, mount.clientHeight), bloomStrength, .28, 1.32);
    protectBloom(bloomPass.materialHighPassFilter);
    composer.addPass(bloomPass);
    const bodycamPass = new ShaderPass(FOUNDRY_GRADE);
    if (art) {
      bodycamPass.uniforms.shadowTint.value.lerp(new THREE.Color(art.shadow), .23).multiplyScalar(.84);
      bodycamPass.uniforms.lightTint.value.lerp(new THREE.Color(art.key), .11).multiplyScalar(1.035);
    }
    bodycamPass.uniforms.toneMappingExposure.value = exposure;
    composer.addPass(bodycamPass);
    // Anti-alias the display-referred image: edge detection is unreliable on HDR values.
    const fxaaPass = new ShaderPass(FXAAShader);
    fxaaPass.uniforms.resolution.value.set(
      1 / (mount.clientWidth * initialPixelRatio),
      1 / (mount.clientHeight * initialPixelRatio),
    );
    composer.addPass(fxaaPass);
    range.reflection.setSize(mount.clientWidth * initialPixelRatio * 0.6, mount.clientHeight * initialPixelRatio * 0.6);

    // The HDR sky is the backdrop; image-based light comes from a probe of the lit map itself.
    let pmrem: THREE.PMREMGenerator | undefined;
    let roomProbe: THREE.WebGLRenderTarget | null = null;
    let skyMap: THREE.Texture | null = null, skyCube: THREE.WebGLCubeRenderTarget | null = null;
    if (look.sky) new HDRLoader(loadingManager).load(look.sky, (hdr) => {
      if (disposed) { hdr.dispose(); return; }
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      if (look.skyClamp && hdr.image.data instanceof Uint16Array) {
        // Positive half floats order the same as their bit patterns, so the cap is an integer compare.
        const data = hdr.image.data, cap = THREE.DataUtils.toHalfFloat(look.skyClamp);
        for (let i = 0; i < data.length; i += 1) if (i % 4 !== 3 && data[i] > cap && data[i] < 0x8000) data[i] = cap;
      }
      // three.js turns the sky into a cube as tall as the picture: 48 MB from a 2K sky. A phone
      // shows it across a few hundred pixels. Cap the panorama before generating the cube.
      if (leanAssets() && hdr.image.data instanceof Uint16Array) {
        let { data, width, height } = hdr.image as { data: Uint16Array; width: number; height: number };
        while (Math.max(width, height) > textureLimit() && width % 2 === 0 && height % 2 === 0) {
          const w = width / 2, h = height / 2, out = new Uint16Array(w * h * 4), below = width * 4;
          for (let y = 0; y < h; y += 1) {
            let from = y * 2 * below, to = y * w * 4;
            for (let x = 0; x < w; x += 1, from += 8) for (let channel = 0; channel < 4; channel += 1, to += 1) {
              const at = from + channel;
              out[to] = THREE.DataUtils.toHalfFloat((THREE.DataUtils.fromHalfFloat(data[at]) + THREE.DataUtils.fromHalfFloat(data[at + 4]) + THREE.DataUtils.fromHalfFloat(data[at + below]) + THREE.DataUtils.fromHalfFloat(data[at + below + 4])) / 4);
            }
          }
          data = out; width = w; height = h;
        }
        hdr.image = { data, width, height };
        hdr.needsUpdate = true;
      }
      // three.js would turn the sky into a cube on the frame that first shows it, give that cube six depth
      // buffers nothing reads and keep the flat picture beside it. Made here it is the same cube, by itself.
      skyCube = new THREE.WebGLCubeRenderTarget(hdr.image.height, { depthBuffer: false }).fromEquirectangularTexture(renderer, hdr);
      hdr.dispose();
      skyMap = skyCube.texture;
      scene.background = skyMap;
      scene.backgroundIntensity = look.skyIntensity;
      scene.backgroundRotation.y = look.skyRotation;
    });
    const flatBackground = new THREE.Color(look.background);
    if (look.sky && quality === "HIGH" && map!=="atoll") {
      backdrop = createSkyBackdrop(renderer, loadingManager, look.sky, look.skyRotation, look.skyClamp);
      if (backdrop) { scene.add(backdrop.mesh); range.mirrorHidden.push(backdrop.mesh); }
    }

    const signFrame = new THREE.MeshStandardMaterial({ color: 0x0c1416, metalness: 0.85, roughness: 0.38 });
    // Alarm bulkheads on the west wall: a caged red lens on a backplate. They idle at a dim standby
    // glow (a flat bright box reads as a rendering fault in daylight) and pulse in wave mode.
    const alarmLens = new THREE.MeshStandardMaterial({ color: 0x3a0609, emissive: 0xff2c50, emissiveIntensity: 0.3, roughness: 0.22, metalness: 0 });
    {
      const turn = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
      const lens = new THREE.CapsuleGeometry(0.055, 0.24, 6, 16).applyMatrix4(turn);
      const bar = new THREE.CylinderGeometry(0.006, 0.006, 0.36, 6).applyMatrix4(turn);
      // The middle one sits clear of the RANGE A sign, whose frame ends at z = -8.53.
      for (const z of [3.5, -7.7, -20.5]) {
        const fixture = new THREE.Group();
        fixture.position.set(-9.555, 3.62, z);
        fixture.rotation.y = Math.PI / 2;
        const plate = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.19, 0.05, 2, 0.015), signFrame);
        const glass = new THREE.Mesh(lens, alarmLens);
        glass.position.z = 0.05;
        fixture.add(plate, glass);
        for (const y of [-0.045, 0, 0.045]) {
          const guard = new THREE.Mesh(bar, signFrame);
          guard.position.set(0, y, 0.105 - Math.abs(y) * 0.35);
          fixture.add(guard);
        }
        for (const x of [-0.17, 0.17]) {
          const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.006, 6, 14, Math.PI), signFrame);
          hoop.position.set(x, 0, 0.045);
          hoop.rotation.set(Math.PI / 2, Math.PI / 2, 0);
          fixture.add(hoop);
        }
        scene.add(fixture);
      }
    }
    const mountSign = (texture: THREE.Texture, width: number, height: number, position: [number, number, number], rotation: number, parent: THREE.Object3D = scene) => {
      texture.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      environmentTextures.push(texture);
      const housing = new THREE.Mesh(new RoundedBoxGeometry(width + 0.14, height + 0.14, 0.09, 2, 0.02), signFrame);
      housing.position.set(...position);
      housing.rotation.y = rotation;
      housing.castShadow = true;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), displayMaterial(texture));
      face.position.z = 0.047;
      housing.add(face);
      parent.add(housing);
      return face;
    };
    // Keep signs centered in clear six-metre bays so structural columns never crop the copy.
    if (map !== "atoll" && map !== "matsuri" && map !== "jungle") mountSign(rangeDecalTexture("RANGE A  →", "CS2 INDEX MARKETS", true), 4.8, 2.1, [-9.45, 2.45, -11], Math.PI / 2);
    mountSign(rangeDecalTexture("←  CONTROL", "PORTFOLIO / INDEX INTELLIGENCE", false), 4.8, 2.1, [9.45, 2.45, -23], -Math.PI / 2);
    if (map !== "matsuri") mountSign(environmentSignTexture("1 HIT = 1 CONTRACT", "AIM YES / NO · E TO REVIEW · CONFIRM TO SUBMIT"), 4.6, 1.15, [-9.45, 2.6, -17], Math.PI / 2);
    mountSign(environmentSignTexture("HSX → STRIKE", "MINT CAPACITY · CREATE MARKETS"), 4.6, 1.15, [9.45, 2.6, -17], -Math.PI / 2);
    const furnaceSign = mountSign(environmentSignTexture("STRIKE FOUNDRY", "E · EXPLORE MARKET CAPACITY"), 3.25, 0.82, [0, 4.15, 0.62], 0, range.furnace);
    furnaceSign.userData.utility = "furnace";
    furnaceMeshes.push(furnaceSign);

    // The entrance end of the room is a physical market-tape wall.
    const chartFrame = new THREE.Mesh(new RoundedBoxGeometry(12.5, 6.5, 0.18, 2, 0.04), signFrame);
    chartFrame.position.set(0, 3.8, 9.62);
    chartFrame.castShadow = true;
    scene.add(chartFrame);
    const chartCanvas = document.createElement("canvas");
    // The chart is painted 1920 wide. A phone keeps it at the size it will be shown.
    const paintChart = (data: Parameters<typeof drawHsxChart>[1]) => {
      const limit = textureLimit();
      if (!Number.isFinite(limit)) { drawHsxChart(chartCanvas, data, true); return; }
      const full = document.createElement("canvas");
      drawHsxChart(full, data, true);
      const small = leanCanvas(full, limit);
      chartCanvas.width = small.width; chartCanvas.height = small.height;
      chartCanvas.getContext("2d")?.drawImage(small, 0, 0);
      small.width = small.height = 0;
    };
    paintChart(null);
    const chartTexture = new THREE.CanvasTexture(chartCanvas);
    chartTexture.colorSpace = THREE.SRGBColorSpace;
    chartTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    environmentTextures.push(chartTexture);
    const chartScreen = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), displayMaterial(chartTexture));
    // 3 cm off the frame face (z = 9.53): a 1 cm gap ties in depth when seen from the far end of the range.
    chartScreen.position.set(0, 3.8, 9.5);
    chartScreen.rotation.y = Math.PI;
    scene.add(chartScreen);
    shootableObjects.push(chartScreen);
    const unsubscribeChart = subscribeHsxChart(data => {
      if (disposed) return;
      paintChart(data);
      chartTexture.needsUpdate = true;
    });
    const wordmark = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 2.5),
      new THREE.MeshBasicMaterial({ map: wordmarkTexture(), transparent: true, toneMapped: false }),
    );
    wordmark.position.set(0, 4.98, -25.78);
    wordmark.scale.setScalar(0.72);
    scene.add(wordmark);



    // A station stands for an index. The markets on that index take turns on its display.
    const stations: IndexMarket[][] = [];
    markets.forEach((market) => {
      const station = stations.find((list) => list[0].definition.indexId === market.definition.indexId);
      if (station) station.push(market); else stations.push([market]);
    });
    const shown = stations.map(() => 0);
    const marketAt = (station: number) => stations[station][shown[station]];
    const marketPositions = stations.map(([market]) => {
      const centre = new THREE.Vector3(...market.position);
      // The bottom of a vote panel is 42 cm above the station base. Clear the
      // highest wave crest and the tall grass without moving a station in plan.
      if (map === "atoll" && centre.x > 0) centre.y += .72;
      if (map === "jungle") centre.y += 1.08;
      return centre;
    });
    const heads: THREE.Group[] = [];
    const dialMeshes: THREE.Mesh[] = [];
    const dialTextures: THREE.CanvasTexture[] = [];
    /** A station mid-turn: when it began, and whether the next market is on the screen yet. */
    const turns = stations.map(() => ({ at: -1, swapped: false }));
    const TURN_MS = 900;
    // The display is wider than the gap above the exhibit, so it rises clear of it before it swings.
    const HEAD_Y = 2.72, HEAD_LIFT = 0.56;
    const exhibitGroups: THREE.Group[] = [];
    const screenMaterials: THREE.MeshPhysicalMaterial[] = [];
    const stationLights: THREE.PointLight[] = [];
    const stationRingMaterials: THREE.MeshBasicMaterial[] = [];
    const stationMajorities: string[] = [];
    const interactiveMeshes: THREE.Mesh[] = [];
    const voteMeshes: THREE.Mesh[] = [];
    const voteFrames: THREE.Mesh[] = [];
    const skinTextures: THREE.Texture[] = [];
    const voteTextures: THREE.Texture[] = [];
    const { darkMetal, machine, structural, brushed } = range.materials;
    const solid = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const gear=instruments(scene,map,(id)=>{onDevice?.(id);release();});
    const terminals: THREE.Mesh[] = [];
    scene.traverse(o=>{
      if(!(o instanceof THREE.Mesh) || !o.userData.rangeAction)return;
      terminals.push(o);
      if(!shootableObjects.includes(o))shootableObjects.push(o);
    });
    const controlHits: THREE.Intersection[]=[];
    const terminalAction=():RoomAction|null=>{
      controlHits.length=0;
      const hit=raycaster.intersectObjects(terminals,false,controlHits).find(h=>!h.object.userData.broken && h.distance<4.4);
      return hit?.object.userData.rangeAction ?? null;
    };
    // Turned-steel plinth: stepped foot, waist and a chamfered deck.
    const plinthGeometry = new THREE.LatheGeometry([
      [0, 0], [1.96, 0], [1.98, 0.03], [1.98, 0.1], [1.9, 0.13], [1.72, 0.17], [1.66, 0.3],
      [1.64, 0.36], [1.6, 0.4], [1.5, 0.42], [1.46, 0.42], [1.42, 0.4], [0, 0.4],
    ].map(([x, y]) => new THREE.Vector2(x, y)), 56);
    projectUv(plinthGeometry, 1.3);
    const riserHeight = map === "atoll" ? .72 : map === "jungle" ? 1.08 : 0;
    const riser = riserHeight ? projectUv(new THREE.LatheGeometry([
      [0,-riserHeight],[1.94,-riserHeight],[1.94,-riserHeight+.08],
      [1.73,-riserHeight+.16],[1.63,-riserHeight+.17],[1.63,-.18],
      [1.76,-.17],[1.87,-.08],[1.87,0],
    ].map(([x,y])=>new THREE.Vector2(x,y)),56),1.3) : null;
    const screenShell = profile("display", 3.56, 2.19, 0.2, 1.3);
    const voteShell = profile("switch", 1.5, 0.61, 0.06, 0.65);

    const installHardware = stationHardware(range.materials);
    const withQuote=(market:IndexMarket)=>{
      const q=quotesRef.current?.find(i=>i.indexId===market.definition.indexId);
      return {...market,currentPrice:q?.value?.toFixed(2)??"—",stale:q?.status==="STALE",change:q?.value?performanceWindow(q.history,"24H").change:null};
    };
    const stationLabel = (market: IndexMarket, slot: number, total: number, lower = false) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = 512;
      paintFoundryPanel(canvas, withQuote(market), slot, total, lower);
      const texture = new THREE.CanvasTexture(leanCanvas(canvas));
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      return texture;
    };
    stations.forEach((list, index) => {
      const market = list[0];
      const group = new THREE.Group();
      group.position.copy(marketPositions[index]);
      const initialVoteCount = votesRef.current[market.id];
      const initialLightColor = marketLightColor(market, initialVoteCount);
      const stationLight = new THREE.PointLight(initialLightColor, 7, 6, 2);
      stationLight.position.set(0, 2.2, 1.1);
      group.add(stationLight);
      stationLights.push(stationLight);
      stationMajorities.push(initialVoteCount?.YES === initialVoteCount?.NO ? "TIE" : initialVoteCount?.YES > initialVoteCount?.NO ? "YES" : "NO");
      if (riser && group.position.y > 0) {
        const support = solid(riser, structural, 0, 0, 0, group);
        support.userData.marketIndex = index;
        interactiveMeshes.push(support);
      }
      const base = solid(plinthGeometry, darkMetal, 0, 0, 0, group);
      base.userData.marketIndex = index;
      interactiveMeshes.push(base);
      const ringMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(initialLightColor).multiplyScalar(3.2), toneMapped: false });
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.52, 0.028, 8, 96),
        ringMaterial,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.425;
      group.add(ring);
      stationRingMaterials.push(ringMaterial);

      // The display turns about its own upright when the station moves on to its next market.
      const head = new THREE.Group();
      head.position.set(0, HEAD_Y, -0.42);
      group.add(head);
      heads.push(head);
      // The spindle it rises and turns on, out of sight behind the exhibit until then.
      if (list.length > 1) solid(new THREE.CylinderGeometry(0.055, 0.055, 0.9, 16), brushed, 0, -1.5, 0, head);
      const screenFrame = solid(screenShell, machine, 0, 0, 0, head);
      screenFrame.userData.marketIndex = index;
      interactiveMeshes.push(screenFrame);
      const screenMaterial = displayMaterial(stationLabel(market, 0, list.length));
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(3.28, 1.78), screenMaterial);
      screen.position.set(0, 0, 0.105);
      screen.userData.marketIndex = index;
      head.add(screen);
      interactiveMeshes.push(screen);
      screenMaterials.push(screenMaterial);

      const skinTexture = stationLabel(market, 0, list.length, true);
      skinTexture.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      skinTextures.push(skinTexture);
      const officialSkin = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.5), displayMaterial(skinTexture));
      officialSkin.position.set(0, 1.3, 0.2);
      officialSkin.userData.marketIndex = index;
      group.add(officialSkin);
      interactiveMeshes.push(officialSkin);

      (["YES", "NO"] as VoteSide[]).forEach((side, sideIndex) => {
        const staged = initialVoteCount?.[side] ?? 0, cents = side === "YES" ? market.yes : 100 - market.yes;
        const texture = outcomeTexture(side, staged, cents);
        if (market.provenance === "CANONICAL") paintOutcome(texture.image as HTMLCanvasElement, side, 0, cents, true);
        voteTextures.push(texture);
        const x = sideIndex === 0 ? -0.88 : 0.88;
        const surround = solid(voteShell, darkMetal, x, 0.73, 0.485, group);
        const target = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.53), displayMaterial(texture));
        target.position.set(x, 0.73, 0.52);
        target.userData.marketIndex = index;
        voteFrames.push(surround);
        target.userData.voteSide = side;
        target.userData.staged = staged;
        target.userData.cents = cents;
        target.userData.hitAt = -1000;
        group.add(target);
        voteMeshes.push(target);
      });

      // The dial: a round target beside the exhibit. A shot turns the station to its next market.
      const dialCanvas = document.createElement("canvas");
      dialCanvas.width = 256; dialCanvas.height = 256;
      const accentCss = `#${market.accent.toString(16).padStart(6, "0")}`;
      paintDial(dialCanvas, 0, list.length, accentCss);
      const dialTexture = new THREE.CanvasTexture(dialCanvas);
      dialTexture.colorSpace = THREE.SRGBColorSpace;
      dialTextures.push(dialTexture);
      const dial = new THREE.Mesh(new THREE.CircleGeometry(0.29, 48), displayMaterial(dialTexture));
      dial.position.set(1.93, 1.3, 0.2);
      dial.userData.marketIndex = index;
      dial.userData.marketDial = true;
      dial.userData.accent = accentCss;
      dial.userData.hitAt = -1000;
      dial.visible = list.length > 1;
      if (list.length > 1) {
        const backing = solid(new THREE.CylinderGeometry(0.33, 0.33, 0.07, 40), darkMetal, 1.93, 1.3, 0.16, group);
        backing.rotation.x = Math.PI / 2;
        solid(profile("backplane", 0.62, 0.15, 0.115, 0.6), brushed, 1.69, 1.3, 0.068, group);
      }
      group.add(dial);
      dialMeshes.push(dial);

      scene.add(group);
      exhibitGroups.push(group);
    });

    const releaseHardware = installHardware(scene, exhibitGroups, heads);
    addLandmarks(map, mapOptions, range, heads);
    refreshQuotes.current=()=>stations.forEach((list,i)=>{
      const texture=screenMaterials[i].emissiveMap;
      if(!texture)return;
      paintFoundryPanel(texture.image as HTMLCanvasElement,withQuote(marketAt(i)),shown[i],list.length,false);
      texture.needsUpdate=true;
    });
    /** Puts a station's next market on its display, its targets and its light. */
    const showNext = (index: number) => {
      const list = stations[index];
      shown[index] = (shown[index] + 1) % list.length;
      const market = list[shown[index]];
      const material = screenMaterials[index];
      material.emissiveMap?.dispose();
      {
        paintFoundryPanel(skinTextures[index].image as HTMLCanvasElement, market, shown[index], list.length, true);
        skinTextures[index].needsUpdate = true;
      }
      material.emissiveMap = stationLabel(market, shown[index], list.length);
      material.needsUpdate = true;
      for (let sideIndex = 0; sideIndex < 2; sideIndex += 1) {
        const target = voteMeshes[index * 2 + sideIndex];
        target.userData.cents = sideIndex === 0 ? market.yes : 100 - market.yes;
        target.userData.staged = -1; // repainted on the next frame from this market's own count
      }
      stationMajorities[index] = "";
      paintDial(dialTextures[index].image as HTMLCanvasElement, shown[index], list.length, String(dialMeshes[index].userData.accent));
      dialTextures[index].needsUpdate = true;
      if (index === lastTargeted) proximityRef.current(market);
    };
    const turnStation = (index: number, now: number) => {
      if (stations[index].length < 2 || turns[index].at >= 0) return false;
      turns[index] = { at: now, swapped: false };
      setStrike(null); // the readout of the market being turned away must not linger
      return true;
    };

    // What stands on the floor is solid to the player too: without this the camera walks through
    // the station displays and the furnace, and the near plane slices them open.
    const BODY = 0.4;
    const keepOut = (position: THREE.Vector3) => {
      gear.collide(position);
      // The display and its stays reach 1.85 m from a station's centre.
      for (const station of marketPositions) {
        const dx = position.x - station.x, dz = position.z - station.z, reach = 1.85 + BODY, distance = Math.hypot(dx, dz);
        if (distance >= reach) continue;
        if (distance < 1e-4) { position.z = station.z + reach; continue; }
        position.x = station.x + (dx / distance) * reach;
        position.z = station.z + (dz / distance) * reach;
      }
      // The furnace: a box against the east wall (kit.ts places it at x 9.18, z -11.6, plinth 3.6 x 1.4).
      const face = 8.43 - BODY, south = -9.8 + BODY, north = -13.4 - BODY;
      if (position.x > face && position.z < south && position.z > north) {
        const inX = position.x - face, inSouth = south - position.z, inNorth = position.z - north;
        if (inX <= inSouth && inX <= inNorth) position.x = face;
        else if (inSouth < inNorth) position.z = south;
        else position.z = north;
      }
    };

    const targetMeshes: THREE.Mesh[] = [];
    const lcdMaterials: THREE.MeshPhysicalMaterial[] = [];
    const controlCenter = new THREE.Group();
    controlCenter.position.set(0, 0, -25.7);
    mountGallery(map, mapOptions, controlCenter, shootableObjects, environmentTextures, () => disposed, () => {
      const controlRack = solid(profile("backplane", 17.2, 5.3, 0.62, 1.6), machine, 0, 2.65, -0.7, controlCenter);
      const marquee = solid(profile("marquee", 8.6, 1.34, 0.30, 1.3), darkMetal, 0, 5.17, -0.24, controlCenter);
      shootableObjects.push(marquee);
      const consoleDesk = solid(new RoundedBoxGeometry(16.4, 1.05, 2.25, 3, 0.06), machine, 0, 0.55, 0.2, controlCenter);
      solid(new RoundedBoxGeometry(16.6, 0.07, 2.4, 2, 0.02), darkMetal, 0, 1.09, 0.2, controlCenter);
      solid(new THREE.BoxGeometry(16.5, 0.12, 2.3), darkMetal, 0, 0.06, 0.2, controlCenter);
      shootableObjects.push(controlRack, consoleDesk);
    });
    const lcdLayouts = [
      [-5.75, 3.65], [-2.88, 3.65], [0, 3.65], [2.88, 3.65], [5.75, 3.65],
      [-4.35, 1.91], [-1.45, 1.91], [1.45, 1.91], [4.35, 1.91],
    ] as Array<[number, number]>;
    const lcdShell = profile("display", 2.72, 1.58, 0.22, 1.3);
    // The top row is the indexes, one screen each, in the order they stand on the floor. Below
    // them: the total, then the three latest calls.
    const tickers = stations.map((list) => list[0].name);
    const wallTexture = (lcd: number, entries: PortfolioDisplayEntry[]) => {
      if (lcd < tickers.length && lcd < 5)
        return indexLcdTexture(tickers[lcd], entries.filter((entry) => entry.marketName === tickers[lcd]), lcd, stations[lcd].length, stations[lcd][0].provenance === "CANONICAL");
      const committed = entries.reduce((sum, entry) => sum + entry.amount, 0);
      if (lcd <= 5) return controlCenterTexture(null, 0, entries.length, committed, lcd);
      return controlCenterTexture(entries[entries.length - (lcd - 5)] ?? null, lcd, entries.length, committed, lcd);
    };
    lcdLayouts.forEach(([x, y], index) => {
      solid(lcdShell, darkMetal, x, y, -0.28, controlCenter);
      const lcdTexture = wallTexture(index, portfolio);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.36), displayMaterial(lcdTexture, 1.12));
      screen.position.set(x, y, -0.165);
      controlCenter.add(screen);
      lcdMaterials.push(screen.material);
    });
    lcdRefreshRef.current = () => {
      const entries = portfolioRef.current;
      lcdMaterials.forEach((material, index) => {
        material.emissiveMap?.dispose();
        material.emissiveMap = wallTexture(index, entries);
        material.needsUpdate = true;
      });
    };
    const consoleStrip = new THREE.Mesh(
      new THREE.BoxGeometry(15.6, 0.045, 0.12),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(BRAND).multiplyScalar(3.4), toneMapped: false }),
    );
    consoleStrip.position.set(0, 1.133, 1.15);
    controlCenter.add(consoleStrip);
    scene.add(controlCenter);

    const scanningLine = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.014, 0.025),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(BRAND).multiplyScalar(2.8), transparent: true, opacity: 0.78, toneMapped: false }),
    );
    scanningLine.position.set(0, 0.04, -3);
    scene.add(scanningLine);

    // Viewmodel: `viewWeapon` carries sway and recoil, `weaponBody` the reload tilt.
    // Weapons and hands are built in real metres and scaled up into view units.
    const VIEW_SCALE = 2.5;
    const viewWeapon = new THREE.Group();
    viewWeapon.scale.setScalar(VIEW_SCALE);
    const shoulder = new THREE.Vector3(0.41, -0.45, -0.96);
    const weaponRotation = new THREE.Euler(0.03, 0.065, 0.015);
    // On a narrow screen the weapon comes in toward the middle: the firing hand is held within
    // `HAND_REACH` of the way from the centre of the view to its edge, which a wide screen never reaches.
    const HAND_REACH = 0.79;
    let inward = 1;
    const frameWeapon = () => {
      const halfWidth = Math.tan(THREE.MathUtils.degToRad(viewModelCamera.fov / 2)) * viewModelCamera.aspect * -shoulder.z;
      inward = Math.min(1, (HAND_REACH * halfWidth) / shoulder.x);
    };
    frameWeapon();
    viewWeapon.position.copy(shoulder);
    viewWeapon.rotation.copy(weaponRotation);
    viewModelScene.add(viewWeapon);
    const weaponBody = new THREE.Group();
    viewWeapon.add(weaponBody);
    const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    const arsenal = surfaces.build(() => createArsenal(anisotropy, loadingManager, () => disposed));
    const arms = createArms(anisotropy, loadingManager, () => disposed);
    weaponBody.add(arms.hands);
    viewWeapon.add(arms.sleeves);
    arsenal.rigs.forEach((rig, index) => { rig.root.visible = index === 0; weaponBody.add(rig.root); });
    const contacts = new Map<WeaponRig, Contact>();
    /** What the hands collide with on a weapon. Built once, and the resting grips are seated on it then. */
    const contactOf = (rig: WeaponRig) => {
      let contact = contacts.get(rig);
      if (contact || !rig.ready || !arms.ready()) return contact;
      const stowed = !rig.root.visible;
      rig.root.visible = true;
      rig.pose(null, 0, rigPose);
      contact = buildContact(rig.root, arms.hands, rig.movers());
      rig.root.visible = !stowed;
      contacts.set(rig, contact);
      const built = contact;
      rig.fit((pose, left) => arms.fit(pose, left, built));
      return contact;
    };
    const rigPose: RigPose = { left: emptyPose(), right: emptyPose(), bodyPosition: new THREE.Vector3(), bodyRotation: new THREE.Euler() };
    const muzzleAnchor = new THREE.Object3D();
    muzzleAnchor.scale.setScalar(1 / VIEW_SCALE);
    weaponBody.add(muzzleAnchor);

    // The rifle is lit by the room: an overhead key that stays world-anchored as the
    // player looks around, plus direct sun whenever they stand in a sun patch.
    const bounce = foundryBounce(viewModelScene, stationLights);
    const weaponKey = new THREE.DirectionalLight(art?.key ?? 0xcbe4ff, 3.15);
    weaponKey.castShadow = quality === "HIGH";
    weaponKey.shadow.mapSize.set(1024, 1024);
    weaponKey.shadow.camera.left = -1.3; weaponKey.shadow.camera.right = 1.3;
    weaponKey.shadow.camera.top = 1.3; weaponKey.shadow.camera.bottom = -1.3;
    weaponKey.shadow.camera.near = 0.5; weaponKey.shadow.camera.far = 9;
    weaponKey.shadow.bias = -0.0015;
    weaponKey.shadow.normalBias = 0.012;
    weaponKey.target.position.set(0.25, -0.35, -1.25);
    const weaponSun = new THREE.DirectionalLight(0xfff0d8, 0);
    weaponSun.target.position.copy(weaponKey.target.position);
    const weaponRim = new THREE.DirectionalLight(art?.rim ?? 0xffc89a, 2.25);
    const rimColor = weaponRim.color.clone();
    weaponRim.position.set(2.79, 1.06, -3.72);
    weaponRim.target.position.copy(weaponKey.target.position);
    viewModelScene.add(weaponKey, weaponKey.target, weaponSun, weaponSun.target, weaponRim, weaponRim.target);
    const overhead = new THREE.Vector3(), sunward = new THREE.Vector3(), inverseView = new THREE.Quaternion();
    let weaponSunAmount = 0;
    const muzzle = new THREE.PointLight(0xff9c43, 0, 5, 2);
    muzzleAnchor.add(muzzle);
    const muzzleFireMap = flashTexture();
    environmentTextures.push(muzzleFireMap);
    const muzzleFlash = new THREE.Group();
    const muzzleCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.48, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffffdf, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    muzzleCore.rotation.x = -Math.PI / 2;
    muzzleCore.position.z = -0.22;
    muzzleFlash.add(muzzleCore);
    const muzzleOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.19, 0.68, 9, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff6817, transparent: true, opacity: 0.66, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    muzzleOuter.rotation.x = -Math.PI / 2;
    muzzleOuter.position.z = -0.31;
    muzzleFlash.add(muzzleOuter);
    const muzzleBurst = new THREE.Sprite(new THREE.SpriteMaterial({ map: muzzleFireMap, color: 0xffb13b, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    muzzleBurst.position.z = -0.1;
    muzzleBurst.scale.set(0.62, 0.62, 1);
    muzzleFlash.add(muzzleBurst);
    {
      muzzleCore.scale.set(.55,.48,.55);
      muzzleCore.position.z = -.1;
      muzzleOuter.visible = false;
      muzzleBurst.material.color.setRGB(6,4.4,2.4);
      muzzleBurst.scale.setScalar(.78);
    }
    muzzleFlash.visible = false;
    muzzleAnchor.add(muzzleFlash);
    const roomMuzzleLight = new THREE.PointLight(0xff7a24, 0, 13, 2);
    scene.add(roomMuzzleLight);
    scene.add(camera);
    const torch = flashlight(camera, renderer, quality === "HIGH", ambience.cue);
    const roomShadows: THREE.LightShadow[] = [];
    scene.traverse(object => {
      // The torch owns both of its shadow maps. It already refreshes them
      // on activation, motion and damage. Do not resubmit the whole room
      // from two unlit viewpoints when a prop breaks.
      if (object.parent !== camera && (object instanceof THREE.DirectionalLight || object instanceof THREE.SpotLight) && object.castShadow) {
        roomShadows.push(object.shadow);
      }
    });
    let batches: ReturnType<typeof batchVisibility>;
    let reflectedBatches: typeof batches | undefined;
    let darkness = 0;

    const keys = new Set<string>();
    const raycaster = new THREE.Raycaster();
    const reticle = new THREE.Vector2();
    const focusHits: THREE.Intersection[] = [];
    const tracerRaycaster = new THREE.Raycaster();
    raycaster.far = Infinity;
    let yaw = 0;
    let pitch = 0.06;
    let lastYaw = yaw, lastPitch = pitch;
    if(checkpoint.current?.map === map) {
      const pose=checkpoint.current;
      camera.position.set(pose.x,1.62,pose.z);
      yaw=pose.yaw;
      pitch=pose.pitch;
    }
    let lookKickX = 0;
    let lookKickY = 0;
    let muzzleEnergy = 0;
    let lastShotAt = -1e6, gaitWeight = 0;
    let lastTargeted = -1;
    let furnaceTargeted = false;
    let chartTargeted = false;
    let lastFrameTime = performance.now();
    let current = 0;
    let previous = 1;
    let switchingTo = -1;
    let switchStartedAt = 0;
    const SWITCH_DOWN = 190, SWITCH_UP = 300;
    const finishArt = loadFinishArt(weaponBody, anisotropy, map);
    const magazines = arsenal.rigs.map((rig) => rig.spec.magazine);
    const modes: FireMode[] = arsenal.rigs.map((rig) => rig.spec.modes[0]);
    const trigger = createTrigger();
    const reserve = Number.POSITIVE_INFINITY;
    let reloading = false;
    let reloadStartedAt = 0;
    let reloadCursor = 0;
    let cycleStartedAt = -1;
    let cycleCursor = 0;
    let cycleEjected = false;
    let autoReloadAt = -1;
    let climbDebt = 0;
    let forceFire = false;
    let lastStride = 0, strideTravel = 0;
    // Aiming: held on the right mouse button. `aim` eases 0→1; looking slows by the magnification.
    let forceScope = false, aim = 0, lookScale = 1, hideCrosshair = false, aimHeld = false;
    // Stance: eye height standing and ducked, and a jump (height off the floor, and how fast it is changing).
    const EYE = 1.62, DUCK = map==="jungle" ? .69 : 1.1, JUMP = 4.1, GRAVITY = 13.5;
    const RUN = 5.1, WALK = 2.65, CREEP = 1.9;
    let eye = EYE, lift = 0, rise = 0, airborne = false, landedAt = -1e6, gait = 0;
    // Looking a weapon over (F): how far it is turned, eased so whatever interrupts it lets go gently.
    const INSPECT_MS = 3400;
    let inspectStartedAt = -1, inspecting = false;
    const inspect = { turn: 0, roll: 0, tip: 0, up: 0 };
    // Weapons can be dropped (G) and picked up again; the last one carried is never let go.
    type Dropped = {
      index: number; model: THREE.Group;
      motion: ReturnType<typeof damage.toss>;
      resting: boolean;
      /** Walking over it picks it up, but only once the player has stepped away from where they let it go. */
      armed: boolean;
    };
    const owned = arsenal.rigs.map(() => true);
    const dropped: Dropped[] = [];
    let frozenReload: number | null = null;

    const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    const finishPrograms = async () => {
      const programs = () => (renderer.info.programs ?? []) as Array<THREE.WebGLProgram & { isReady?: () => boolean }>;
      // Submit the batch before polling. On ANGLE a synchronous query issued
      // while the preceding draws are queued can serialize all pending compiles.
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const patience = performance.now() + 12000;
      if (fence) {
        while (!disposed && performance.now() < patience && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
          await new Promise(resolve => setTimeout(resolve, 8));
        }
        if (!disposed) gl.deleteSync(fence);
      }
      while (!disposed && performance.now() < patience && programs().some((program) => program.isReady?.() === false)) {
        await new Promise((resolve) => { setTimeout(resolve, 16); });
      }
      // Uniform discovery can still block after linking. Bound the work between paints.
      let batch = performance.now();
      for (const program of [...programs()]) {
        if (disposed) return;
        program.getUniforms();
        program.getAttributes();
        if (performance.now() - batch > (live ? 2 : 12)) { await nextFrame(); batch = performance.now(); }
      }
    };

    /**
     * Compiles the shaders of everything under `root`, as the scene pass and the occlusion pass will
     * draw it, without holding up a frame: the driver builds them in the background and this waits
     * for it. Left to the renderer, each is built on the frame that first shows it, which stalls.
     */
    const warm = async (root: THREE.Object3D) => {
      const bound = renderer.getRenderTarget();
      // The passes draw into render targets, and that selects other shader variants than the canvas does.
      try {
        renderer.setRenderTarget(composer.renderTarget1);
        renderer.compile(root, camera, scene);
        if (aoPass.enabled) {
          // The occlusion pass draws every mesh with one normal material; a skinned body is a variant of it.
          const kinds = new Set<string>();
          root.traverse((child) => {
            const mesh = child as THREE.SkinnedMesh;
            if (!mesh.isSkinnedMesh) return;
            const kind = Object.keys(mesh.geometry.attributes).sort().join();
            if (kinds.has(kind)) return;
            kinds.add(kind);
            const own = mesh.material;
            mesh.material = aoPass.normalMaterial;
            try { renderer.compile(mesh, camera, scene); }
            finally { mesh.material = own; }
          });
        }
      } finally {
        renderer.setRenderTarget(bound);
      }
      await finishPrograms();
    };

    const trips = wildlifeTrips.current;
    if (checkpoint.current?.map !== map) trips.set(map, (trips.get(map) ?? -1) + 1);
    const fauna = rangeFauna(scene, map, trips.get(map) ?? 0, quality === "HIGH", ambience.cue, renderer);

    // Wave mode (unlocked with the Konami code).
    let shake = 0;
    const horde = createHorde({
      concealed: (now) => map==="jungle" && camera.position.y<.85 && now-lastShotAt>1750,
      scene,
      // The alarm beacons are the stations' own lights, borrowed: the stations go dark for the mode.
      lamps: stationLights,
      warm,
      obstacles: [...marketPositions.map((position) => ({ x: position.x, z: position.z, r: 2.15 })), { x: 9.18, z: -11.6, r: 2.6 }],
      solid: (x, z) => solids?.blocked(x, z) ?? false,
      audio: () => sound.context(),
      bus: () => sound.bus(0.3),
      onHud: (hud) => { if (!disposed) setHordeHud(hud); },
      onHurt: (amount) => { shake = Math.max(shake, amount <= 1 ? 0.25 + amount * 0.5 : 1); },
    });
    volumetricPass.glows.push(...horde.glows);
    // Four arrows in, the rest of the code is coming: fetch the bodies and compile them already.
    const konami = createSequenceDetector(undefined, (matched) => { if (matched === 4) horde.prepare(); });
    const calm = {
      fog: (scene.fog as THREE.FogExp2).color.clone(), fogDensity: (scene.fog as THREE.FogExp2).density,
      sun: range.sun.color.clone(), sunIntensity: range.sun.intensity,
      haze: volumetricPass.haze.clone(), density: volumetricPass.density,
      fills: range.fills.map((light) => light.intensity),
    };
    const dread = { fog: new THREE.Color(0x140303), sun: new THREE.Color(1, 0.34, 0.24), haze: new THREE.Color(0.05, 0.012, 0.01) };
    const toggleHorde = () => {
      if (horde.active) horde.stop();
      else horde.start(performance.now());
    };
    const moveDirection = new THREE.Vector3();
    const reportWeapon = () => {
      const spec = arsenal.rigs[current].spec;
      ammoRef.current(magazines[current], reserve, reloading);
      setWeaponHud({ slot: current, name: spec.name, calibre: spec.calibre, mode: modes[current], modes: spec.modes, magazine: magazines[current], capacity: spec.magazine, reloading, scope: spec.scope, owned: owned.slice() });
    };
    reportWeapon();

    const burst = (frequency: number, q: number, length: number, gain: number, delay = 0, type: BiquadFilterType = "bandpass") => {
      const context = sound.context();
      const at = context.currentTime + delay;
      const buffer = context.createBuffer(1, Math.max(1, Math.floor(context.sampleRate * length)), context.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let i = 0; i < channel.length; i += 1) channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length) ** 2;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const volume = context.createGain();
      volume.gain.value = gain;
      noise.connect(filter).connect(volume).connect(sound.bus(0.12));
      noise.start(at);
    };
    /** A short bright tone: the confirmation that a contract was staged. */
    const chime = (frequency: number) => {
      const context = sound.context(), at = context.currentTime;
      [1, 2.01].forEach((harmonic, index) => {
        const oscillator = context.createOscillator(), volume = context.createGain();
        oscillator.type = index === 0 ? "triangle" : "sine";
        oscillator.frequency.setValueAtTime(frequency * harmonic, at);
        volume.gain.setValueAtTime(index === 0 ? 0.09 : 0.035, at);
        volume.gain.exponentialRampToValueAtTime(0.0001, at + (index === 0 ? 0.34 : 0.2));
        oscillator.connect(volume).connect(sound.bus(0.12));
        oscillator.start(at);
        oscillator.stop(at + 0.36);
      });
    };
    const playAction = (kind: ReloadSound | "select" | "draw" | "dry") => {
      if (kind === "magOut") { burst(900, 2, 0.05, 0.3); burst(2600, 4, 0.03, 0.14, 0.04); }
      else if (kind === "magIn") { burst(520, 1.5, 0.07, 0.42); burst(2100, 5, 0.025, 0.2, 0.03); }
      else if (kind === "rack") { burst(1700, 3, 0.05, 0.3); burst(1100, 2, 0.06, 0.38, 0.11); burst(3200, 6, 0.02, 0.16, 0.13); }
      else if (kind === "slap") { burst(320, 1, 0.07, 0.5, 0, "lowpass"); burst(1500, 3, 0.04, 0.24, 0.015); }
      else if (kind === "boltUp") burst(2300, 5, 0.035, 0.26);
      else if (kind === "boltBack") { burst(1250, 2.5, 0.09, 0.3); burst(3400, 7, 0.02, 0.14, 0.085); }
      else if (kind === "boltHome") { burst(950, 2, 0.08, 0.32); burst(2500, 5, 0.03, 0.22, 0.09); }
      else if (kind === "cloth") burst(700, 0.6, 0.16, 0.08, 0, "lowpass");
      else if (kind === "select") burst(3100, 8, 0.02, 0.22);
      else if (kind === "draw") { burst(600, 0.7, 0.14, 0.12, 0, "lowpass"); burst(1900, 4, 0.03, 0.14, 0.12); }
      else burst(2800, 9, 0.018, 0.2);
    };

    const startReload = () => {
      if (reloading || switchingTo >= 0 || magazines[current] === arsenal.rigs[current].spec.magazine) return;
      reloading = true;
      reloadStartedAt = performance.now();
      reloadCursor = 0;
      cycleStartedAt = -1;
      autoReloadAt = -1;
      inspectStartedAt = -1;
      resetTrigger(trigger);
      reportWeapon();
    };
    const switchWeapon = (index: number) => {
      if (index === current || index < 0 || index >= arsenal.rigs.length || !owned[index] || switchingTo >= 0) return;
      reloading = false;
      cycleStartedAt = -1;
      autoReloadAt = -1;
      inspectStartedAt = -1;
      resetTrigger(trigger);
      switchingTo = index;
      switchStartedAt = performance.now();
      playAction("draw");
    };
    /** The next weapon still carried, going up (1) or down (-1) the slots. */
    const cycleWeapon = (way: 1 | -1) => {
      const count = arsenal.rigs.length;
      for (let step = 1; step < count; step += 1) {
        const index = (current + way * step + count * step) % count;
        if (owned[index]) { switchWeapon(index); return; }
      }
    };
    /** Lets go of the weapon in hand: it is tossed ahead, lands on the floor and can be picked up again. */
    const dropWeapon = (now: number) => {
      const index = current, rig = arsenal.rigs[index];
      if (switchingTo >= 0 || owned.filter(Boolean).length < 2) return;
      owned[index] = false;
      reloading = false;
      cycleStartedAt = -1;
      autoReloadAt = -1;
      inspectStartedAt = -1;
      resetTrigger(trigger);
      // The weapon the world sees is the one that was in view, at its true size, without the hands.
      const model = new THREE.Group(), copy = rig.root.clone(true);
      copy.visible = true;
      copy.traverse((child) => { child.castShadow = false; child.frustumCulled = true; });
      model.add(copy);
      // A little over life size, as things on the floor of a shooter are: it has to be found again.
      model.scale.setScalar(1.25);
      camera.updateMatrixWorld(true);
      const from = camera.localToWorld(new THREE.Vector3(0.26, -0.3, -0.75));
      // Thrown the way the player faces, whatever they are looking at: it always lands a few steps ahead.
      const velocity = new THREE.Vector3(-Math.sin(yaw) * 4.2, 1.9 + pitch * 1.4, -Math.cos(yaw) * 4.2);
      model.position.copy(from);
      model.rotation.set(pitch, yaw, 0, "YXZ");
      const motion = damage.toss(model, velocity, (x,z) =>
        Math.abs(x) > 8.6 || z < -24.4-BODY || z > 8 || !!solids?.blocked(x,z));
      const item: Dropped = { index, model, motion, resting: false, armed: false };
      dropped.push(item);
      // Its shaders are built for the room's lights before it is shown, so letting go does not stall a frame.
      void warm(model).then(() => { if (!disposed && dropped.includes(item)) scene.add(model); });
      playAction("cloth");
      // Bring up what is left: the weapon held before, else the next one along.
      let next = owned[previous] && previous !== index ? previous : -1;
      for (let step = 1; next < 0 && step < owned.length; step += 1) if (owned[(index + step) % owned.length]) next = (index + step) % owned.length;
      rig.root.visible = false;
      switchingTo = next;
      switchStartedAt = now - SWITCH_DOWN;
    };
    const pickUp = (item: Dropped) => {
      item.motion.remove();
      dropped.splice(dropped.indexOf(item), 1);
      scene.remove(item.model);
      owned[item.index] = true;
      playAction("draw");
      // It is slung: the weapon in hand stays up.
      reportWeapon();
    };
    /** The nearest dropped weapon lying within reach of the player; `underfoot` asks for one they have walked back onto. */
    const withinReach = (reach: number, underfoot: boolean) => {
      let found: Dropped | null = null, best = reach;
      for (const item of dropped) {
        if (!item.resting) continue;
        const distance = Math.hypot(item.model.position.x - camera.position.x, item.model.position.z - camera.position.z);
        if (distance > 1.3) item.armed = true;
        if (distance < best && (item.armed || !underfoot)) { best = distance; found = item; }
      }
      return found;
    };
    const cycleMode = () => {
      const spec = arsenal.rigs[current].spec;
      const next = nextMode(spec, modes[current]);
      if (next === modes[current]) return;
      modes[current] = next;
      resetTrigger(trigger);
      playAction("select");
      reportWeapon();
    };

    const projectPort = (rig: WeaponRig, port: THREE.Vector3) => {
      weaponBody.updateWorldMatrix(true, false);
      port.copy(rig.port).applyMatrix4(weaponBody.matrixWorld).project(viewModelCamera);
      tracerRaycaster.setFromCamera(new THREE.Vector2(port.x, port.y), camera);
      return tracerRaycaster.ray.at(.56, port);
    };
    const spawnShotEffects = (now: number, endpoint: THREE.Vector3, hit: THREE.Intersection<THREE.Object3D> | undefined, eject: boolean) => {
      camera.updateMatrixWorld(true);
      viewModelCamera.updateMatrixWorld(true);
      muzzleAnchor.updateWorldMatrix(true, false);
      const muzzleNdc = muzzleAnchor.getWorldPosition(new THREE.Vector3()).project(viewModelCamera);
      tracerRaycaster.setFromCamera(new THREE.Vector2(muzzleNdc.x, muzzleNdc.y), camera);
      const start = tracerRaycaster.ray.origin.clone().addScaledVector(tracerRaycaster.ray.direction, 1.15);
      roomMuzzleLight.position.copy(start);
      muzzleBurst.material.rotation = Math.random() * Math.PI * 2;
      ballistics.fire(now, start, endpoint, hit);
      if (!eject) return;
      const rig = arsenal.rigs[current];
      const port = new THREE.Vector3();
      projectPort(rig, port);
      ballistics.eject(
        now, port,
        new THREE.Vector3(1.5 + Math.random() * 0.9, 1.5 + Math.random() * 0.6, 0.25).applyQuaternion(camera.quaternion),
        handling[rig.spec.id].caseSize,
      );
    };

    const requestLock = () => {
      if (touch) return;
      if (!enteredRef.current) enteredEventRef.current();
      if (document.pointerLockElement !== mount) void mount.requestPointerLock()?.catch(() => { releaseTrigger(trigger); });
    };
    // Thumbs: the movement stick and whether AIM is latched.
    const stick = { x: 0, y: 0 };
    let touchAim = false;
    /** Brings the scene, the sound and the app shell in line with whether the player is playing. */
    const syncPlay = () => {
      const on = wanted();
      if (!on) { if (reveal?.kind === "swap") clearReveal(); releaseTrigger(trigger); resetTrigger(trigger); stick.x = stick.y = 0; touchAim = false; aimHeld = false; keys.clear(); }
      // Taking the pointer follows a click or a tap, which is what lets a browser start audio.
      if (on && live) ambience.start();
      ambience.setActive(on && live);
      motors.setActive(on && live);
      lockRef.current(on);
      if (!disposed) setPlaying(on && live);
    };
    syncPlayRef.current = syncPlay;
    /** A context made while a map loaded may still be waiting for a gesture; any input in play is one. */
    const wake = () => { if (playing()) ambience.start(); };
    const release = () => {
      if (touch) { touchPlayRef.current = false; syncPlay(); }
      else if (document.pointerLockElement === mount) document.exitPointerLock();
    };
    const onHidden = () => { if (touch && document.hidden && touchPlayRef.current) release(); };
    const onMouseMove = (event: MouseEvent) => {
      if (touch || !playing()) return;
      yaw -= event.movementX * 0.00165 * lookScale;
      pitch -= event.movementY * 0.00165 * lookScale;
      lookKickX = THREE.MathUtils.clamp(lookKickX + event.movementX * 0.00032, -0.035, 0.035);
      lookKickY = THREE.MathUtils.clamp(lookKickY + event.movementY * 0.00026, -0.028, 0.028);
      pitch = THREE.MathUtils.clamp(pitch, -1.28, 1.28);
    };
    let traceRoom: ReturnType<typeof shotQuery>;
    const projected = new THREE.Vector3();
    // A sight cue follows the top of the next silhouette. At narrow FOVs
    // it becomes an edge arrow, including when aiming away from the rack.
    const updateMarker = () => {
      const node = marker.current;
      if (!node) return;
      if (!drill.sightPoint(projected)) {
        if (!node.hidden) node.hidden = true;
        return;
      }
      projected.applyMatrix4(camera.matrixWorldInverse);
      const depth = -projected.z;
      const x = depth < 0.01 ? (projected.x >= 0 ? 2 : -2) : projected.x * camera.projectionMatrix.elements[0] / depth;
      const y = depth < 0.01 ? 0 : projected.y * camera.projectionMatrix.elements[5] / depth;
      const edge = Math.abs(x) > 0.93 || Math.abs(y) > 0.88;
      const angle = edge ? Math.atan2(-y, x * camera.aspect) - Math.PI / 2 : 0;
      const rise = edge ? 0 : 0.8 * camera.projectionMatrix.elements[5] / depth;
      const left = 50 + 50 * THREE.MathUtils.clamp(x, -0.93, 0.93);
      const top = 50 - 50 * THREE.MathUtils.clamp(y + rise, -0.88, 0.88);
      node.hidden = false;
      node.style.left = left + "%";
      node.style.top = top + "%";
      node.style.transform = "rotate(" + angle + "rad)";
    };
    const fireShot = (now: number, firstRound = false) => {
      clearReveal();
      const rig = arsenal.rigs[current], spec = rig.spec;
      inspectStartedAt = -1;
      magazines[current] -= 1;
      reportWeapon();
      climbDebt += spec.climb;
      pitch = THREE.MathUtils.clamp(pitch + spec.climb, -1.28, 1.28);
      lookKickX = THREE.MathUtils.clamp(lookKickX + (Math.random() - 0.5) * spec.climb * 1.6, -0.035, 0.035);
      muzzleEnergy = 1;
      lastShotAt = now;
      sound.shot(spec.id);
      // The report carries: wildlife bolts and the soundscape ducks under it.
      ambience.bang();
      range.startle?.(camera.position, 1);
      alarm = true;
      raycaster.far = Infinity;
      raycaster.setFromCamera(reticle, camera);
      const plate = drill.target();
      const direct = raycaster.intersectObjects([...voteMeshes, ...dialMeshes.filter((dial) => dial.visible), ...targetMeshes, ...interactiveMeshes, ...(plate ? [plate] : []), ...(horde.active ? horde.targets : [])], false);
      const { hits, damage: power } = throughGlass(raycaster, direct, traceRoom,
        (front, amount) => damage.strike(front, amount, ballistics.erase, traceRoom), spec.damage);
      // Bullets stop in the first zombie; the bolt-action punches through a line of them.
      let hit: THREE.Intersection<THREE.Object3D> | undefined;
      let flesh: THREE.Vector3 | null = null;
      const struck = new Set<number>();
      for (const candidate of hits) {
        if (candidate.object.userData.broken) continue;
        const zombie = candidate.object.userData.zombie as number | undefined;
        if (zombie === undefined) { hit = candidate; break; }
        if (struck.has(zombie)) continue;
        struck.add(zombie);
        if (horde.hit(candidate.object, candidate.point, raycaster.ray.direction, power, spec.headshot, now)) flesh ??= candidate.point.clone();
        if (modes[current] !== "BOLT" || struck.size >= 4) { hit = undefined; break; }
      }
      if (flesh && modes[current] !== "BOLT") hit = undefined;
      const endpoint = hit?.point.clone() ?? flesh ?? raycaster.ray.origin.clone().addScaledVector(raycaster.ray.direction, 45);
      if (hit && targetMeshes.includes(hit.object as THREE.Mesh)) hit.object.userData.hitAt = now;
      if (hit && !horde.active && !drill.active() && dialMeshes.includes(hit.object as THREE.Mesh)) {
        hit.object.userData.hitAt = now;
        if (turnStation(Number(hit.object.userData.marketIndex), now)) chime(659);
      }
      // A live market is never staged by gunfire: it is traded from the wallet ticket (E).
      if (hit && !horde.active && !drill.active() && voteMeshes.includes(hit.object as THREE.Mesh) && marketAt(Number(hit.object.userData.marketIndex)).provenance !== "CANONICAL") {
        const marketIndex = Number(hit.object.userData.marketIndex);
        const side = hit.object.userData.voteSide as VoteSide;
        hit.object.userData.hitAt = now;
        voteRef.current(marketAt(marketIndex), side);
        // Make it land: effects on the panel, a rising chime for a run of hits, and the live contract readout.
        strikeStreak = now - lastStrikeAt < 1400 ? strikeStreak + 1 : 1;
        lastStrikeAt = now;
        strikeFx.hit(now, hit.point, hit.object.getWorldDirection(strikeNormal), side, strikeStreak);
        stationLights[marketIndex].userData.hitAt = now;
        chime((side === "YES" ? 784 : 523) * 2 ** (Math.min(strikeStreak - 1, 7) / 12));
        strikeId += 1;
        setStrike({ id: strikeId, market: markets.indexOf(marketAt(marketIndex)), side, streak: strikeStreak });
      }
      // A map can own what was hit (a chicken, a hanging lamp): then it reacts and no hole is left in the air.
      const scored = hit?.object === plate && drill.hit();
      // Only a deliberate opening round can leave the game. A sustained
      // burst crossing the chart, horde combat and the drill never open tabs.
      const purchase = firstRound && !horde.active && !drill.active() &&
        hit?.object === chartScreen && hitsHsxBuy(hit.uv);
      if (purchase) {
        resetTrigger(trigger);
        chime(880);
        // Keep a regular link available when a browser blocks a game-loop
        // popup (especially before pointer-up on touch).
        chartRef.current();
        if (navigator.userActivation?.isActive)
          window.open(BUY_HSX, "_blank", "noopener,noreferrer");
      }
      const claimed = purchase || scored || hit !== undefined && range.shootable.includes(hit.object) &&
        damage.strike(Object.assign(hit, { direction: raycaster.ray.direction.clone() }), power, ballistics.erase, traceRoom);
      if (map === "jungle" && range.footfall) {
        // Brush the reeds along the shot without treating individual blades as armour.
        const ray = raycaster.ray;
        const reach = Math.min(7, ray.origin.distanceTo(endpoint));
        for (let d = .6; d < reach; d += 1.15) {
          const y = ray.origin.y + d * ray.direction.y;
          if (y > .04 && y < 1.25) range.footfall(ray.at(d, strikeNormal), -.46);
        }
      }
      spawnShotEffects(now, endpoint, claimed && !(hit && "scar" in hit) && !hit?.object.userData.pulp ? undefined : hit, modes[current] !== "BOLT");
      // What the action does after the shot. A bolt is only worked if there is a round to chamber, and throws
      // its case out as it opens; a self-loader has already thrown its own.
      const manual = modes[current] === "BOLT";
      if (rig.cycle && (!manual || magazines[current] > 0)) { cycleStartedAt = now; cycleCursor = 0; cycleEjected = !manual; }
      // An empty magazine is changed once the action has come to rest.
      if (magazines[current] === 0) { autoReloadAt = now + (manual ? 420 : rig.cycle ? spec.cycleMs : 160); resetTrigger(trigger); }
    };
    const onMouseDown = (event: MouseEvent) => {
      if (touch || !acting()) return;
      // The right button is the secondary: sights, or the optic.
      if (event.button === 2) { clearReveal(); aimHeld = true; inspectStartedAt = -1; return; }
      if (event.button !== 0) return;
      wake();
      pressTrigger(trigger);
    };
    const onMouseUp = (event: MouseEvent) => {
      if (event.button === 0) releaseTrigger(trigger);
      if (event.button === 2) aimHeld = false;
    };
    /** The right button belongs to the range while it is being played, not to the browser's menu. */
    const onContextMenu = (event: MouseEvent) => {
      if (playing() || (enteredRef.current && event.target instanceof Node && mount.contains(event.target))) event.preventDefault();
    };
    // The wheel changes weapon one step for each deliberate turn of it: travel adds up to a notch
    // before anything happens, so a brush of a trackpad does nothing, and one gesture (with the
    // coasting a trackpad adds after it) moves a single slot however long it runs.
    const WHEEL_NOTCH = 60, WHEEL_GAP = 180;
    let wheelRun = 0, wheelAt = -1e6, wheelSpent = false;
    const onWheel = (event: WheelEvent) => {
      if (!acting() || event.deltaY === 0) return;
      const now = performance.now();
      if (now - wheelAt > WHEEL_GAP || Math.sign(event.deltaY) !== Math.sign(wheelRun)) { wheelRun = 0; wheelSpent = false; }
      wheelAt = now;
      // Lines and pages are reported by some mice; both are turned into pixels.
      wheelRun += event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 100 : 1);
      if (wheelSpent || Math.abs(wheelRun) < WHEEL_NOTCH || switchingTo >= 0) return;
      wheelSpent = true;
      if (roomAction?.adjust) roomAction.adjust(wheelRun > 0 ? -1 : 1);
      else cycleWeapon(wheelRun > 0 ? 1 : -1);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      // Letters are matched by what the key prints, so B and A work on AZERTY and other layouts.
      const typed = /^[a-z]$/i.test(event.key) ? `Key${event.key.toUpperCase()}` : event.code;
      if (document.querySelector("dialog[open]")) return;
      if (enteredRef.current && !event.repeat && konami(typed)) toggleHorde();
      if (horde.phase === "over" && !event.repeat) {
        if (event.code === "Enter") horde.start(performance.now());
        if (event.code === "Backspace") horde.stop();
      }
      if (!playing()) return;
      keys.add(event.code);
      // Space jumps rather than scrolling the page, and Ctrl is the crouch: with it held, the browser's
      // own Ctrl shortcuts (save, find, bookmark) are kept from firing where the browser allows that.
      if (event.code === "Space" || (event.ctrlKey && !event.metaKey)) event.preventDefault();
      if (event.repeat || fallen()) return;
      const now = performance.now();
      if (event.code === "Space" && !airborne) { airborne = true; rise = JUMP; }
      if (event.code === "KeyR") startReload();
      if (event.code === "KeyV") cycleMode();
      if (typed === "KeyL") torch.toggle();
      if (typed === "KeyK" && !event.metaKey && !event.ctrlKey && !event.altKey) changeFinish(event.shiftKey ? -1 : 1);
      if (!event.metaKey && !event.altKey && !event.ctrlKey) {
        if (typed === "KeyM") toggleRangeMute();
        if (event.code === "Equal" || event.code === "NumpadAdd") setRangeVolume(Math.round(rangeVolume()*10+1)/10);
        if (event.code === "Minus" || event.code === "NumpadSubtract") setRangeVolume(Math.round(rangeVolume()*10-1)/10);
      }
      if (event.code === "KeyQ") switchWeapon(previous);
      // 1 to 0 are the ten slots; the weapons fill the first of them.
      if (/^Digit[0-9]$/.test(event.code)) switchWeapon((Number(event.code.slice(5)) + 9) % 10);
      if (event.code === "KeyE") use();
      if (event.code === "KeyG") dropWeapon(now);
      if (event.code === "KeyF" && !reloading && switchingTo < 0) inspectStartedAt = inspectStartedAt >= 0 ? -1 : now;
    };
    const onKeyUp = (event: KeyboardEvent) => keys.delete(event.code);
    /** Ctrl+W closes a tab and no page can stop that key; with Ctrl held to crouch, the browser is at least made to ask first. */
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (playing() && (keys.has("ControlLeft") || keys.has("ControlRight"))) event.preventDefault();
    };
    /** Opens what the player is standing at, and frees the pointer for it. */
    const use = () => {
      if (!acting()) return;
      // A weapon lying at the player's feet comes first: picking it up does not free the pointer.
      const lying = withinReach(2.3, false);
      if (lying) { pickUp(lying); return; }
      if (roomAction) { clearReveal(); wake(); roomAction.use(); return; }
      if (furnaceTargeted) furnaceRef.current();
      else if (chartTargeted) chartRef.current();
      else if (lastTargeted >= 0) selectRef.current(marketAt(lastTargeted));
      else return;
      release();
    };
    useActionRef.current = use;
    // Radians per CSS pixel of drag: a thumb's sweep of about 150 pixels turns the view some 50 degrees,
    // whichever way up the phone is held.
    const TOUCH_LOOK = 0.006;
    touchApiRef.current = {
      move: (x, y) => { stick.x = x; stick.y = y; },
      look: (dx, dy) => {
        if (!playing()) return;
        const rate = TOUCH_LOOK * lookScale;
        yaw -= dx * rate;
        pitch = THREE.MathUtils.clamp(pitch - dy * rate, -1.28, 1.28);
        lookKickX = THREE.MathUtils.clamp(lookKickX + dx * 0.0008, -0.035, 0.035);
        lookKickY = THREE.MathUtils.clamp(lookKickY + dy * 0.00065, -0.028, 0.028);
      },
      fire: (down) => {
        if (down && acting()) { wake(); pressTrigger(trigger); } else releaseTrigger(trigger);
      },
      aim: (on) => { if (on) clearReveal(); touchAim = on; },
      reload: () => { if (acting()) startReload(); },
      flashlight: () => { if (acting()) torch.toggle(); },
      nextFinish: () => { if (acting()) changeFinish(1); },
      nextWeapon: () => { if (acting()) cycleWeapon(1); },
      mode: () => { if (acting()) cycleMode(); },
      pause: release,
      wake,
    };

    // The capture belongs to the mount, so that is where a captured mouse reports its buttons.
    mount.addEventListener("click", requestLock);
    mount.addEventListener("mousedown", onMouseDown);
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("pointerlockchange", syncPlay);
    document.addEventListener("visibilitychange", onHidden);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("wheel", onWheel, { passive: true });
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("beforeunload", onBeforeUnload);

    let frame = 0;
    let lastDraw = -Infinity;
    let fpsFrames = 0;
    let fpsSampleStarted = performance.now();

    let moodApplied = 0;
    const scanFloor = () => surveySolids(
      renderer, scene, 0.3, [0, 7.2],
      [...marketPositions.map((position): [number, number] => [position.x, position.z + 2.6]), [7.2, -11.6]],
    ).catch(error => {
      if (!disposed) console.warn("Could not read the range floor", error);
      return null;
    });
    let rebuild = false, nextShade = 0, refreshShadows = false;
    const safeFrame = (now:number) => {
      if(disposed || renderer.getContext().isContextLost())return;
      try{animate(now);}catch(error){
        cancelAnimationFrame(frame);
        console.error("Range render interrupted",error);
        lostRef.current?.();
      }
    };
    let tourStart: number | undefined;
    const playerPosition = new THREE.Vector3();
    const playerRotation = new THREE.Euler();
    const animate = (now: number) => {
      frame = requestAnimationFrame(safeFrame);
      // A second unfocused, idle range can saturate the GPU on its own.
      // Keep simulation and input live. Only park drawing between previews.
      const background = !wanted() && !horde.active && !document.hasFocus();
      const draw = !document.hidden && (!background || now - lastDraw >= 100);
      if (draw) fpsFrames += 1;
      const fpsElapsed = now - fpsSampleStarted;
      if (fpsElapsed >= 1000) {
        const measuredFps = Math.round((fpsFrames * 1000) / fpsElapsed);
        mount.dataset.fps = String(measuredFps);
        fpsFrames = 0;
        fpsSampleStarted = now;
      }
      const dt = Math.min((now - lastFrameTime) / 1000, 0.033);
      lastFrameTime = now;
      let moving = false;
      // Running is the default pace; Shift walks, and Ctrl (or C) ducks, which is slower still.
      const ducking = acting() && (keys.has("ControlLeft") || keys.has("ControlRight") || keys.has("KeyC"));
      const walking = !ducking && (keys.has("ShiftLeft") || keys.has("ShiftRight"));
      if (acting()) {
        moveDirection.set(stick.x, 0, stick.y);
        if (keys.has("KeyW")) moveDirection.z -= 1;
        if (keys.has("KeyS")) moveDirection.z += 1;
        if (keys.has("KeyA")) moveDirection.x -= 1;
        if (keys.has("KeyD")) moveDirection.x += 1;
        moving = moveDirection.lengthSq() > 0;
        if (moving) {
          // Keys are all or nothing; a stick pushed part of the way walks slower.
          const pace = Math.min(1, moveDirection.length());
          moveDirection.normalize().applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw);
          const fromX = camera.position.x, fromZ = camera.position.z;
          camera.position.addScaledVector(moveDirection, (ducking ? CREEP : walking ? WALK : RUN) * pace * dt);
          camera.position.x = THREE.MathUtils.clamp(camera.position.x, -8.6, 8.6);
          // The far limit stops short of the control desk, whose front edge is at z = -24.4.
          camera.position.z = THREE.MathUtils.clamp(camera.position.z, -24.4 - BODY, 8);
          keepOut(camera.position);
          if (!airborne) damage.brush(camera.position,moveDirection,(ducking ? CREEP : walking ? WALK : RUN)*pace,dt);
          // Slide along props rather than stopping dead; a body already inside one may always leave.
          if (solids && !solids.blocked(fromX, fromZ) && solids.blocked(camera.position.x, camera.position.z)) {
            if (!solids.blocked(camera.position.x, fromZ)) camera.position.z = fromZ;
            else if (!solids.blocked(fromX, camera.position.z)) camera.position.x = fromX;
            else { camera.position.x = fromX; camera.position.z = fromZ; }
          }
          if (soil && !airborne) {
            strideTravel += Math.hypot(camera.position.x-fromX,camera.position.z-fromZ);
          }
        }
      }
      // A jump: up at a fixed speed, down under gravity, and heard when the feet come back.
      if (airborne) {
        rise -= GRAVITY * dt;
        lift += rise * dt;
        if (lift <= 0) {
          strideTravel = 0;
          const load = Math.min(1.8, .8 - rise * .14);
          soil?.step(camera.position, yaw, -1, load);
          soil?.step(camera.position, yaw, 1, load);
          lift = 0; rise = 0; airborne = false; landedAt = now; ambience.step(true); range.footfall?.(camera.position, .78); }
      }
      eye += ((ducking ? DUCK : EYE) - eye) * Math.min(1, dt * 11);
      const quiet = ducking || walking, grounded = moving && !airborne;
      gait += dt * 1000 * (ducking ? 0.0052 : walking ? 0.0064 : 0.0092);
      // A foot lands at each low point of the bob: that is when the ground is heard. Walking and ducking are silent.
      const stride = Math.floor(gait / Math.PI);
      if (grounded && stride !== lastStride) {
        if (!quiet) ambience.step(false);
        if (soil && now - landedAt > 150 && strideTravel > .2) {
          soil.step(camera.position, yaw, stride % 2 ? 1 : -1, quiet ? .8 : 1.15);
          strideTravel = 0;
        }
        range.footfall?.(camera.position, quiet ? .24 : .45);
      }
      lastStride = stride;
      const bodyBob = grounded ? Math.abs(Math.sin(gait)) * (ducking ? 0.02 : walking ? 0.03 : 0.052) : Math.sin(now * 0.0015) * 0.007;
      const bodyRoll = grounded ? Math.sin(gait * 0.5) * (quiet ? 0.007 : 0.013) : Math.sin(now * 0.0012) * 0.0025;
      // The knees give as the feet land.
      const landing = Math.max(0, 1 - (now - landedAt) / 190);
      lookKickX = THREE.MathUtils.lerp(lookKickX, 0, Math.min(1, dt * 8));
      lookKickY = THREE.MathUtils.lerp(lookKickY, 0, Math.min(1, dt * 8));
      camera.position.y = eye + lift + bodyBob - Math.sin(landing * Math.PI) * 0.05;
      shake = THREE.MathUtils.lerp(shake, 0, Math.min(1, dt * 7));
      // Only a short peripheral shutter on real turns. Leave the reticle,
      // sights and independently rendered viewmodel sharp.
      const shutter = bodycamPass.uniforms.shutter.value as THREE.Vector2;
      if (reducedMotion || dt <= 0 || Math.abs(yaw-lastYaw)+Math.abs(pitch-lastPitch) > .3) shutter.set(0,0);
      else shutter.set((yaw-lastYaw)/camera.aspect, pitch-lastPitch).multiplyScalar(.0018/dt).clampLength(0,.005);
      lastYaw = yaw;
      lastPitch = pitch;
      camera.rotation.set(
        pitch + lookKickY * 0.2 + Math.sin(now * 0.09) * shake * 0.03,
        yaw + Math.sin(now * 0.071) * shake * 0.024,
        bodyRoll - lookKickX * 0.34 + Math.sin(now * 0.113) * shake * 0.05,
      );

      // Wave mode restages the room: lamps fail, the sun turns blood red, alarms sweep.
      horde.update(now, dt, camera.position, yaw);
      ambience.update(now, camera.position, yaw);
      motors.update(camera,dt);
      const dreadful = horde.mood();
      const dim = props.lowLight() && !horde.active;
      if (dreadful > 0.002 || moodApplied > 0 || dim || darkness > 0) {
        darkness = THREE.MathUtils.damp(darkness, dim ? 1 : 0, 7, dt);
        if (!dim && darkness < 0.001) darkness = 0;
        moodApplied = dreadful > 0.002 ? dreadful : 0;
        ambience.setDread(moodApplied);
        const m = moodApplied, fog = scene.fog as THREE.FogExp2;
        fog.color.copy(calm.fog).lerp(dread.fog, m);
        fog.density = calm.fogDensity * (1 + m * 1.5);
        scene.environmentIntensity = THREE.MathUtils.lerp(look.environmentIntensity, look.environmentIntensity * 0.25, m);
        scene.backgroundIntensity = look.skyIntensity * THREE.MathUtils.lerp(1, 0.1, m);
        viewModelScene.environmentIntensity = THREE.MathUtils.lerp(1.35, 0.5, m);
        range.sun.color.copy(calm.sun).lerp(dread.sun, m);
        range.sun.intensity = THREE.MathUtils.lerp(calm.sunIntensity, 2.2, m);
        volumetricPass.haze.copy(calm.haze).lerp(dread.haze, m);
        volumetricPass.density = THREE.MathUtils.lerp(calm.density, 0.026, m);
        const flicker = Math.sin(now * 0.021) * Math.sin(now * 0.0047) > 0.72 ? 0.2 : 1;
        range.fills.forEach((light, index) => { light.intensity = calm.fills[index] * THREE.MathUtils.lerp(1, 0.2 * flicker, m); });
        // Preserve the practicals, signs and hot furnace as navigation cues.
        const level = 1 - darkness * 0.975;
        scene.environmentIntensity *= level;
        scene.backgroundIntensity *= level;
        range.sun.intensity *= level;
        for (const light of range.fills) light.intensity *= level;
        fog.color.multiplyScalar(level);
        volumetricPass.haze.multiplyScalar(level);
        bodycamPass.uniforms.toneMappingExposure.value = exposure * (1 - 0.48 * darkness);
        viewModelScene.environmentIntensity *= 1 - darkness * 0.75;
        bloomPass.strength = THREE.MathUtils.lerp(bloomStrength, 0.42, m);
        alarmLens.emissiveIntensity = THREE.MathUtils.lerp(0.3, 2.2 + 3.2 * (0.5 + 0.5 * Math.sin(now * 0.0075)), m);
      }

      // Weapon switch: lower the old weapon, swap, raise the new one.
      let lowered = 0;
      if (switchingTo >= 0) {
        const elapsed = now - switchStartedAt;
        if (elapsed >= SWITCH_DOWN && switchingTo !== current) {
          arsenal.rigs[current].root.visible = false;
          if (owned[current]) previous = current;
          current = switchingTo;
          arsenal.rigs[current].root.visible = true;
          reportWeapon();
        }
        lowered = elapsed < SWITCH_DOWN ? smooth01(elapsed / SWITCH_DOWN) : 1 - smooth01(Math.min(1, (elapsed - SWITCH_DOWN) / SWITCH_UP));
        if (elapsed >= SWITCH_DOWN + SWITCH_UP) { switchingTo = -1; lowered = 0; }
      }
      const rig = arsenal.rigs[current], spec = rig.spec;
      let timeline: Timeline | null = null;
      let progress = 0;
      if (reloading) {
        progress = frozenReload ?? THREE.MathUtils.clamp((now - reloadStartedAt) / spec.reloadMs, 0, 1);
        timeline = rig.reload;
        const sounds = timeline.sounds ?? [];
        while (reloadCursor < sounds.length && sounds[reloadCursor].t <= progress) { playAction(sounds[reloadCursor].kind); reloadCursor += 1; }
        if (progress >= 1) {
          magazines[current] = spec.magazine;
          reloading = false;
          timeline = null;
          reportWeapon();
        }
      } else if (cycleStartedAt >= 0 && rig.cycle) {
        progress = frozenReload ?? (now - cycleStartedAt) / spec.cycleMs;
        if (progress >= 1) cycleStartedAt = -1;
        else {
          timeline = rig.cycle;
          const sounds = timeline.sounds ?? [];
          while (cycleCursor < sounds.length && sounds[cycleCursor].t <= progress) { playAction(sounds[cycleCursor].kind); cycleCursor += 1; }
          if (!cycleEjected && progress >= (timeline.eject ?? 2)) {
            cycleEjected = true;
            ballistics.eject(now, projectPort(rig, new THREE.Vector3()), new THREE.Vector3(1.2 + Math.random() * 0.6, 1.9 + Math.random() * 0.5, 0.5).applyQuaternion(camera.quaternion), handling[spec.id].caseSize);
          }
        }
      }
      if (autoReloadAt >= 0 && now >= autoReloadAt) startReload();
      const armed = enteredRef.current && !reloading && switchingTo < 0 && !fallen() && (forceFire || playing());
      const firstRound = trigger.fresh && trigger.burstLeft === 0 && !forceFire;
      if (armed && takeShot(spec, modes[current], trigger, now)) {
        if (magazines[current] > 0) fireShot(now, firstRound);
        else { playAction("dry"); resetTrigger(trigger); startReload(); }
      }
      const climbBack = climbDebt * Math.min(1, dt * 5);
      climbDebt -= climbBack;
      pitch -= climbBack;

      const motion = handling[spec.id];
      muzzleEnergy = Math.exp(-Math.max(0, now - lastShotAt) / motion.duration);
      // Aim down the sights while the right button is held; an optic takes over the whole view once it is up.
      const aiming = enteredRef.current && (forceScope || ((aimHeld || touchAim) && acting())) && !reloading && switchingTo < 0 && !(cycleStartedAt >= 0 && modes[current] === "BOLT");
      aim += ((aiming ? 1 : 0) - aim) * Math.min(1, dt * 13);
      if (Math.abs(aim - (aiming ? 1 : 0)) < 0.003) aim = aiming ? 1 : 0;
      const sighted = smooth01(aim), magnification = THREE.MathUtils.lerp(1, spec.zoom, sighted);
      const fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(rangeFov() / 2)) / magnification));
      if (Math.abs(camera.fov - fov) > 0.005) { camera.fov = fov; camera.updateProjectionMatrix(); }
      lookScale = 1 / magnification;
      const through = spec.scope && aim > 0.82;
      if (scopeRef.current) scopeRef.current.style.opacity = spec.scope ? String(THREE.MathUtils.clamp((aim - 0.6) / 0.3, 0, 1)) : "0";
      const onSights = through || aim > 0.94;
      if (onSights !== hideCrosshair) { hideCrosshair = onSights; document.documentElement.toggleAttribute("data-scoped", onSights); }
      viewWeapon.visible = enteredRef.current && !through && !preview.current;
      muzzleFlash.visible = enteredRef.current && muzzleEnergy > 0.12;
      muzzleFlash.scale.setScalar(motion.flash * (.76 + muzzleEnergy * (.9 + Math.sin(now * .071) * .14)));
      muzzleFlash.rotation.z = Math.sin(now * 0.053) * 0.22;
      muzzleBurst.material.opacity = muzzleEnergy;
      muzzle.intensity = muzzleEnergy * 5;
      roomMuzzleLight.intensity = muzzleEnergy * 26 * motion.flash;
      const contact = contactOf(rig);
      rig.pose(timeline, progress, rigPose);
      // Looking the weapon over: turned to show one side, then the other. Anything else asked of the hands ends it.
      if (reveal) {
        const swapping = reveal.kind === "swap";
        const age = now - reveal.at;
        if (inspectAfter >= 0 && now >= inspectAfter) {
          if (lastShotAt > reveal.at || switchingTo >= 0 || drill.active()) inspectAfter = -1;
          else if (!reloading && cycleStartedAt < 0 && !aiming) {
            inspectStartedAt = now;
            inspectAfter = -1;
          } else if (age > 1600) inspectAfter = -1;
        }
        // Move the existing viewmodel rim through the new lacquer. No
        // new lights, shader variants or changes to the room exposure.
        const u = Math.min(1, Math.max(0, age / (swapping ? 750 : 3400)));
        const energy = reducedMotion || u >= 1 ? 0 : Math.sin(Math.PI * u);
        weaponRim.position.x = 2.79 - 5.2 * energy;
        weaponRim.color.copy(rimColor).lerp(sweep, energy * 0.78);
        weaponRim.intensity = 2.25 + 6.5 * energy;
        if (age > (swapping ? 2450 : 3400) || (swapping && !acting()) || (!swapping && drill.active())) {
          clearReveal();
        }
      }
      let showing = 0;
      if (inspectStartedAt >= 0) {
        const t = (now - inspectStartedAt) / INSPECT_MS;
        if (t >= 1 || reloading || switchingTo >= 0 || cycleStartedAt >= 0 || aiming) inspectStartedAt = -1;
        else showing = t < 0.5 ? 1 : t < 0.93 ? -1 : 0;
      }
      if (inspecting !== (showing !== 0)) {
        inspecting = showing !== 0;
        document.documentElement.toggleAttribute("data-inspecting", inspecting);
      }
      const turning = Math.min(1, dt * 6.5);
      inspect.turn += ((showing > 0 ? 0.9 : showing < 0 ? -0.42 : 0) - inspect.turn) * turning;
      inspect.roll += ((showing > 0 ? 0.32 : showing < 0 ? -0.8 : 0) - inspect.roll) * turning;
      inspect.tip += ((showing > 0 ? 0.14 : showing < 0 ? 0.2 : 0) - inspect.tip) * turning;
      inspect.up += ((showing !== 0 ? 1 : 0) - inspect.up) * turning;
      // Bring the painted flank into focus on the first turn only. Keep the
      // world camera, sight alignment and hit testing independent of inspection.
      const closeUp = THREE.MathUtils.smoothstep(inspect.turn, .22, .89) * inward;
      const zoom = 1 + closeUp * (rig.spec.id === "deagle" ? .66 : .31);
      if (viewModelCamera.zoom !== zoom) {
        viewModelCamera.zoom = zoom;
        viewModelCamera.updateProjectionMatrix();
      }
      weaponBody.position.copy(rigPose.bodyPosition);
      weaponBody.position.x -= 0.03 * inspect.up + .038 * closeUp;
      weaponBody.position.y += 0.035 * inspect.up + .022 * closeUp;
      weaponBody.rotation.set(rigPose.bodyRotation.x + inspect.tip, rigPose.bodyRotation.y + inspect.turn, rigPose.bodyRotation.z + inspect.roll);
      arms.left.apply(rigPose.left);
      arms.right.apply(rigPose.right);
      muzzleAnchor.position.copy(rig.muzzle.position);
      // Settle the weapon's sight axis onto the camera ray independently of the
      // hit test. The recoil impulse and counter-roll decay before the next cycle.
      const relaxed = 1 - sighted;
      const age = Math.max(0, now - lastShotAt) / 1000;
      const kick = motion.impulse * Math.exp(-age * motion.settle) * Math.sin(age * motion.settle * 2.05);
      const rock = motion.twist * Math.exp(-age * motion.settle * .74) * Math.sin(age * motion.settle * 1.68);
      gaitWeight = THREE.MathUtils.damp(gaitWeight, grounded ? quiet ? .32 : 1 : 0, 12, dt);
      const step = Math.sin(gait) * gaitWeight, bobHeight = Math.abs(step);
      const breath = Math.sin(now * .0018);
      const [px, py, pz] = rig.view.p, [rx, ry, rz] = rig.view.r;
      viewWeapon.position.set(
        ((.379 + px * VIEW_SCALE) * inward + .013 * step + .003 * breath - lookKickX) * relaxed,
        THREE.MathUtils.lerp(-.425 + py * VIEW_SCALE + .005 * breath - .024 * bobHeight + lookKickY * .65, -motion.sight * VIEW_SCALE, sighted) - lowered * .75 + .017 * kick,
        -.958 + pz * VIEW_SCALE - .025 * sighted + .104 * kick + .011 * bobHeight);
      viewWeapon.rotation.set(
        (.027 + rx + .005 * breath - .014 * bobHeight + .46 * lookKickY) * relaxed + .066 * kick - lowered * .7,
        (.082 + ry + .012 * step + .43 * lookKickX) * relaxed + lowered * .25 + .006 * rock,
        (-.035 + rz - .027 * step - .6 * lookKickX) * relaxed - .034 * rock);
      contact?.update();
      arms.update(contact);

      // Wave mode puts the stations' lights out, and then uses three of them as its alarm beacons.
      const stationGlow = 1 - THREE.MathUtils.smoothstep(dreadful, 0, ALARM_FROM);
      exhibitGroups.forEach((group, index) => {
        // Turning: the display swings edge-on, changes market out of sight, and swings back in.
        const turn = turns[index];
        if (turn.at >= 0) {
          const t = (now - turn.at) / TURN_MS;
          if (t >= 0.5 && !turn.swapped) { turn.swapped = true; showNext(index); }
          if (t >= 1) { turn.at = -1; heads[index].rotation.y = 0; heads[index].position.y = HEAD_Y; }
          else {
            // Up over the first fifth, round through the middle, and back down over the last fifth.
            const smooth = (x: number) => { const c = THREE.MathUtils.clamp(x, 0, 1); return c * c * (3 - 2 * c); };
            heads[index].position.y = HEAD_Y + HEAD_LIFT * (smooth(t / 0.2) - smooth((t - 0.8) / 0.2));
            const spin = THREE.MathUtils.clamp((t - 0.16) / 0.68, 0, 1);
            const half = spin < 0.5 ? spin * 2 : (spin - 0.5) * 2, eased = half * half * (3 - 2 * half);
            heads[index].rotation.y = spin < 0.5 ? eased * (Math.PI / 2) : (eased - 1) * (Math.PI / 2);
          }
        }
        const dial = dialMeshes[index], struck = now - (dial.userData.hitAt ?? -1000);
        (dial.material as THREE.MeshStandardMaterial).emissiveIntensity = struck < 420 ? 1 + (1 - struck / 420) ** 2 * 2.4 : 1;
        dial.rotation.z = turn.at >= 0 ? -((now - turn.at) / TURN_MS) * Math.PI * 2 : 0;
        const market = marketAt(index);
        const count = votesRef.current[market.id] ?? { YES: 0, NO: 0 };
        const majority = count.YES === count.NO ? "TIE" : count.YES > count.NO ? "YES" : "NO";
        const lent = horde.holds(stationLights[index]);
        if (majority !== stationMajorities[index] && !lent) {
          stationMajorities[index] = majority;
          const color = marketLightColor(market, count);
          stationLights[index].color.setHex(color);
          stationRingMaterials[index].color.setHex(color).multiplyScalar(3.2);
        }
        // The targets carry the contracts staged on them, and the station flares when one is added.
        for (let sideIndex = 0; sideIndex < 2; sideIndex += 1) {
          const target = voteMeshes[index * 2 + sideIndex], staged = count[sideIndex === 0 ? "YES" : "NO"];
          if (target.userData.staged === staged) continue;
          target.userData.staged = staged;
          const texture = voteTextures[index * 2 + sideIndex];
          paintOutcome(texture.image as HTMLCanvasElement, target.userData.voteSide as VoteSide, market.provenance === "CANONICAL" ? 0 : staged, Number(target.userData.cents), market.provenance === "CANONICAL");
          texture.needsUpdate = true;
        }
        const flare = Math.max(0, 1 - (now - (stationLights[index].userData.hitAt ?? -1e6)) / 420);
        if (!lent) stationLights[index].intensity = 7 * (1 + flare * flare * 2.6) * stationGlow;
        const targeted = index === lastTargeted;
        screenMaterials[index].emissiveIntensity = targeted ? 1.1 : 1;
      });

      targetMeshes.forEach((target) => {
        const elapsed = now - (target.userData.hitAt ?? -1000);
        const punch = elapsed < 180 ? Math.sin((elapsed / 180) * Math.PI) * 0.18 : 0;
        target.position.z = -punch;
        const material = target.material as THREE.MeshStandardMaterial;
        material.emissiveIntensity = elapsed < 130 ? 5 : 0.7;
      });

      voteMeshes.forEach((target, index) => {
        const elapsed = now - (target.userData.hitAt ?? -1000);
        // Struck: the panel flares white-hot, is driven back and springs out again.
        const flare = elapsed < 520 ? (1 - elapsed / 520) ** 2 : 0;
        const spring = elapsed < 520 ? Math.exp(-elapsed / 110) * Math.cos(elapsed / 38) : 0;
        (target.material as THREE.MeshStandardMaterial).emissiveIntensity = 1 + flare * 2.4;
        target.scale.setScalar(1 + flare * 0.07 - spring * 0.05);
        target.position.z = 0.52 - spring * 0.07;
        voteFrames[index].position.z = target.position.z - .035;
      });

      // Only arm pickup once the rigid body has settled.
      for (const item of dropped) {
        const resting = item.motion.resting();
        if (resting && !item.resting) playAction("slap");
        item.resting = resting;
      }
      // Walking over one picks it up again.
      if (acting() && dropped.length) { const underfoot = withinReach(0.95, true); if (underfoot) pickUp(underfoot); }

      range.update(now);
      if (horde.active) drill.stop();
      else if (acting() || !drill.active()) drill.update(dt);
      roomMuzzleLight.color.setHex(0xff7a24);
      damage.update(dt, roomMuzzleLight);
      if (damage.changed()) rebuild = true;
      // Footprints are removed synchronously. Coalesce only lighting,
      // and keep the two expensive offscreen passes on separate frames.
      if (refreshShadows) {
        for (const shadow of roomShadows) shadow.needsUpdate = true;
        renderer.shadowMap.needsUpdate = true;
        refreshShadows = false;
      } else if (rebuild && now >= nextShade) {
        rebuild = false;
        nextShade = now + 240;
        range.reflection.bake(scene, quality === "HIGH");
        refreshShadows = true;
      }
      torch.update(dt, renderer.shadowMap.needsUpdate || horde.active, traceRoom);
      fauna.update(dt, camera.position, alarm);
      animals?.(dt, now * .001, camera.position, alarm);
      alarm = false;
      ballistics.update(now, dt);
      strikeFx.update(now, dt);
      camera.updateMatrixWorld(true);
      updateMarker();
      // Viewmodel space is camera space, so world lighting is rotated into it each frame.
      inverseView.copy(camera.quaternion).invert();
      viewModelScene.environmentRotation.setFromQuaternion(inverseView);
      overhead.set(-0.35, 1, 0.3).normalize().applyQuaternion(inverseView);
      weaponKey.position.copy(weaponKey.target.position).addScaledVector(overhead, 4);
      sunward.copy(range.sun.position).sub(range.sun.target.position).normalize().applyQuaternion(inverseView);
      weaponSun.position.copy(weaponSun.target.position).addScaledVector(sunward, 4);
      weaponSunAmount = THREE.MathUtils.lerp(weaponSunAmount, range.sunlitAt(camera.position), Math.min(1, dt * 7));
      weaponSun.intensity = weaponSunAmount * range.sun.intensity * .34;
      weaponSun.color.copy(range.sun.color);
      bounce?.(camera.position, inverseView, dreadful);
      raycaster.setFromCamera(reticle, camera);
      props.listen(camera, playing() && !horde.active);
      roomAction = acting() && !horde.active ? (drill.active() ? drill : terminalAction() ?? props.focus(raycaster)) : null;
      setRoomPrompt(roomAction?.label() ?? null);
      raycaster.far = 22;
      focusHits.length = 0;
      const aimed = raycaster.intersectObjects(interactiveMeshes, false, focusHits)[0];
      let targeted = aimed ? Number(aimed.object.userData.marketIndex) : -1;
      if (targeted < 0) {
        let distance = 5.5;
        marketPositions.forEach((position, index) => {
          const nextDistance = camera.position.distanceTo(position);
          if (nextDistance < distance) {
            targeted = index;
            distance = nextDistance;
          }
        });
      }
      if (targeted !== lastTargeted) {
        lastTargeted = targeted;
        proximityRef.current(targeted >= 0 ? marketAt(targeted) : null);
      }
      focusHits.length = 0;
      const nextChartTargeted = raycaster.intersectObject(chartScreen, false, focusHits).length > 0;
      raycaster.far = 9;
      focusHits.length = 0;
      const nextFurnaceTargeted = raycaster.intersectObjects(furnaceMeshes, false, focusHits).length > 0;
      raycaster.far = Infinity;
      if (nextChartTargeted !== chartTargeted) {
        chartTargeted = nextChartTargeted;
        chartProximityRef.current(chartTargeted);
      }
      if (nextFurnaceTargeted !== furnaceTargeted) {
        furnaceTargeted = nextFurnaceTargeted;
        furnaceProximityRef.current(furnaceTargeted);
      }

      if (!draw) { scene.updateMatrixWorld(); return; }
      lastDraw = now;
      // Only borrow the camera for rendering. Player collisions, proximity,
      // wildlife alarms and the saved checkpoint stay at the spawn position.
      const touring = live && preview.current && !wanted();
      if (touring) {
        tourStart ??= now;
        playerPosition.copy(camera.position);
        playerRotation.copy(camera.rotation);
        const opacity = present(camera,map,reducedMotion ? 5500 : now-tourStart);
        renderer.domElement.style.opacity = String(opacity);
      } else if (tourStart !== undefined) {
        renderer.domElement.style.opacity = "";
        tourStart = undefined;
      }
      try {
        drawScene(dt);
      } finally {
        if (touring) {
          camera.position.copy(playerPosition);
          camera.rotation.copy(playerRotation);
          camera.updateMatrixWorld(true);
        }
      }
    };
    const drawScene = (dt:number) => {
      // Reflections sample the HDR background; the view itself gets the 8K dome over a flat clear.
      extinguishLights();
      const dome = backdrop?.ready() && skyMap ? backdrop : null;
      if (dome) { scene.background = skyMap; dome.mesh.visible = false; }
      // The mirror, occlusion and colour passes all see the same simulation tick.
      // Refresh world transforms once for all three traversals.
      scene.updateMatrixWorld();
      scene.matrixWorldAutoUpdate = false;
      // The mirror temporarily hides some shadow casters. Only consume
      // a room shadow refresh once the complete scene is visible again.
      const shadowsPending = renderer.shadowMap.needsUpdate;
      renderer.shadowMap.needsUpdate = false;
      fauna.prepare(camera);
      try {
        range.reflection.render(scene, camera, range.mirrorHidden, reflectedBatches, fauna.prepare);
      } finally {
        renderer.shadowMap.needsUpdate = shadowsPending;
        fauna.prepare(camera);
      }
      range.beforeRender(camera);
      if (dome) { scene.background = flatBackground; dome.setIntensity(scene.backgroundIntensity); dome.mesh.visible = true; }
      // Keep firing lanes readable. Open the aperture on the range tour
      // and pull focus forward while handling the weapon.
      volumetricPass.lens.set(preview.current ? 5.2 : 1.65 + aim * 1.4, inspect.up);
      // Never cull potential off-camera shadow casters on a shadow refresh.
      if (!renderer.shadowMap.needsUpdate) batches.cull(camera);
      try {
        composer.render(dt);
      } finally {
        batches.restore();
        scene.matrixWorldAutoUpdate = true;
        if (dome) { scene.background = skyMap; dome.mesh.visible = false; }
      }
    };
    if (import.meta.env.DEV) {
      // Dev-only camera hook for automated visual checks (pointer lock is unavailable headless).
      (window as unknown as Record<string, unknown>).__hsRange = {
        ignite: () => stress?.start(hit => damage.strike(hit, 200, ballistics.erase, traceRoom)),
        fireState: stress?.sample,
        lastShot: () => lastShotAt,
        view: (x: number, z: number, nextYaw: number, nextPitch = 0) => { camera.position.x = x; camera.position.z = z; yaw = nextYaw; pitch = nextPitch; },
        flash: (energy = 1) => { muzzleEnergy = energy; lastShotAt = performance.now() + 22 * Math.log(Math.max(.0001, energy)); },
        shoot: () => { if (magazines[current] > 0) fireShot(performance.now()); },
        hold: (down: boolean) => { forceFire = down; if (down) pressTrigger(trigger); else releaseTrigger(trigger); },
        weapon: (index: number) => switchWeapon(index),
        mode: () => cycleMode(),
        drop: () => dropWeapon(performance.now()),
        inspect: (on = true) => { inspectStartedAt = on ? performance.now() : -1; },
        jump: () => { if (!airborne) { airborne = true; rise = JUMP; } },
        key: (code: string, down: boolean) => { if (down) keys.add(code); else keys.delete(code); },
        wheel: (deltaY: number, deltaMode = 0) => onWheel({ deltaY, deltaMode } as WheelEvent),
        state: () => ({ current, owned: owned.slice(), dropped: dropped.map((item) => ({ index: item.index, resting: item.resting, shown: item.model.parent === scene, at: item.model.position.toArray() })), eye: camera.position.y, airborne, aim, inspect: { ...inspect } }),
        arsenal, arms, weaponBody, viewWeapon, contacts, drill,
        freeze: (at: number | null) => { frozenReload = at; },
        scope: (on: boolean) => { forceScope = on; },
        horde, toggleHorde,
        reload: () => startReload(),
        scene, viewModelScene, camera, renderer, range, composer,
        // Isolate aiming from market settlement. The same room query as a
        // live round must reach each control at standing and crouch height.
        stationSightlines: () => {
          scene.updateMatrixWorld(true);
          const blocked:string[]=[];
          for (const mesh of [...voteMeshes,...dialMeshes.filter(d=>d.visible)]) {
            const point=mesh.getWorldPosition(new THREE.Vector3());
            for(const h of [.72,1.62]){
              const origin=new THREE.Vector3(point.x,h,point.z+2.85);
              const ray=new THREE.Raycaster(origin,point.clone().sub(origin).normalize(),0,5);
              const first=traceRoom(ray,ray.intersectObjects([...interactiveMeshes,...voteMeshes,...dialMeshes.filter(d=>d.visible)],false))[0];
              if(first?.object!==mesh)blocked.push([mesh.userData.marketIndex,mesh.userData.voteSide??"dial",h,first?.object.name || first?.object.type].join("/"));
            }
          }
          return blocked;
        },
        blockedLanes: () => {
          const test = new THREE.Raycaster(), blocked: string[] = [];
          for (let lane = 1; lane <= 8; lane++) {
            const plate = drill.rack.getObjectByName("Silhouette " + lane)!;
            const centre = plate.parent!.getWorldPosition(new THREE.Vector3());
            centre.y = 1.22 + Math.max(map === "jungle" ? .52 : 0, lanes[lane - 1][2]);
            for (const z of [3.8, 5, 7.2, 8.9]) for (const x of [-1.3, 0, 1.3]) {
              const from = new THREE.Vector3(x, 1.62, z);
              test.set(from, centre.clone().sub(from).normalize());
              test.far = from.distanceTo(centre);
              const first = traceRoom(test, test.intersectObjects([...interactiveMeshes, ...targetMeshes, ...voteMeshes, ...dialMeshes.filter(d => d.visible)], false))[0];
              if (first) blocked.push(plate.name + " from " + x + "," + z + " by " + (first.object.name || first.object.type));
            }
          }
          return blocked;
        },
        blockedAt: (x: number, z: number) => solids?.blocked(x, z) ?? false,
        hasSolids: () => solids !== null,
      };
    }
    const uploadTextures = async (root: THREE.Object3D) => {
      const images = new Set<THREE.Texture>();
      root.traverse(object => {
        for (const material of [(object as THREE.Mesh).material ?? []].flat()) {
          const uniforms = Object.values((material as THREE.ShaderMaterial).uniforms ?? {}).map(u => u.value);
          for (const value of [...Object.values(material), ...uniforms]) {
            const texture = value as THREE.Texture | null;
            if (texture?.isTexture && !texture.isRenderTargetTexture && texture.version && texture.image) images.add(texture);
          }
        }
      });
      let batch = performance.now();
      for (const image of images) {
        if (disposed) return;
        renderer.initTexture(image);
        if (performance.now() - batch > 12) { await nextFrame(); batch = performance.now(); }
      }
    };
    let starting = false;
    const startRendering = async () => {
      if (disposed || frame || starting) return;
      starting = true;
      await nextFrame();
      if (disposed) return;
      // Include authored GLBs delivered through the loading manager. Keep
      // independent slot lists for the camera and its mirror.
      extinguishLights.refresh();
      prepareContacts(scene);
      traceRoom = shotQuery(shootableObjects,(ray,hit)=>{
        if(ray===raycaster)ballistics.brush(performance.now(),hit);
      });
      batches = batchVisibility(scene);
      if (range.reflection.uniforms.tReflection.value) reflectedBatches = batchVisibility(scene);
      // Light the room by itself: capture the lit scene, then again so the second
      // capture includes one bounce of the first.
      range.update(performance.now());
      range.reflection.bake(scene, quality==="HIGH");
      leanShadowMaps(renderer, scene, viewModelScene);
      // Issue the independent floor read before linking the full material set.
      // Rendering it between link and completion forces a synchronous driver flush.
      const floorPlan = scanFloor();
      renderer.shadowMap.needsUpdate = true;
      range.beforeRender(camera);
      // Downloads overlap scene construction. A late or unavailable atlas never
      // holds up the range indefinitely. The live path is also the authoring path.
      const timeout = setTimeout(() => probeRequest.abort(), 1250);
      const baked = await lighting;
      clearTimeout(timeout);
      if (disposed) return;
      warmPasses(renderer, composer, scene, camera);
      // Build the residents alongside texture uploads and shader compilation.
      // First sight of a close-up coat must not allocate its buffers mid-turn.
      let arrivals: Promise<void> | undefined;
      const prepareAnimals = () => floorPlan.then(plan => {
        if (!disposed && typeof Worker !== "undefined") return fauna.start(plan);
      });
      if (baked) {
        scene.environment = baked;
        arrivals = prepareAnimals();
        scene.environmentIntensity = look.environmentIntensity;
        renderer.initTexture(baked);
        await Promise.all([warm(scene), uploadTextures(scene)]);
        if (disposed) return;
      } else {
        pmrem = new THREE.PMREMGenerator(renderer);
        await uploadTextures(scene);
        if (disposed) return;
        for (let bounce = 0; bounce < 2; bounce++) {
          await warm(scene);
          if (disposed) return;
          const captured = range.captureProbe(pmrem);
          roomProbe?.dispose();
          roomProbe = captured;
          scene.environment = captured.texture;
          scene.environmentIntensity = look.environmentIntensity;
          await nextFrame();
          if (disposed) return;
        }
      }
      arrivals ??= prepareAnimals();
      viewModelScene.environment = scene.environment;
      viewModelScene.environmentIntensity = 1.35;
      // Each weapon's skin is its own shader and its own textures. Have the driver build and take
      // them all now, in the background, rather than on the frame that first draws a weapon.
      const stowed = arsenal.rigs.filter((rig) => !rig.root.visible);
      stowed.forEach((rig) => { rig.root.visible = true; });
      renderer.setRenderTarget(composer.renderTarget1);
      {
        if (aoPass.enabled) smallDetails = classifyFoundryDetails(scene, range.mirrorHidden);
        for (const root of [...ballistics.transient, ...strikeFx.transient]) {
          renderer.compile(root, camera, scene);
          root.traverse(object => {
            const material = (object as THREE.Mesh).material as THREE.MeshBasicMaterial;
            if (material?.map) renderer.initTexture(material.map);
          });
        }
        renderer.initTexture(muzzleFireMap);
      }
      renderer.compile(viewModelScene, viewModelCamera);
      renderer.setRenderTarget(null);
      stowed.forEach((rig) => { rig.root.visible = false; });
      // The hands are fitted to every weapon now as well: laying a thumb in place is a search, and
      // too long a one for the frame that first draws a weapon.
      const fitHands = async () => {
        for (const rig of arsenal.rigs) {
          if (disposed) return;
          const began = performance.now();
          contactOf(rig);
          if (performance.now() - began > 8) await nextFrame();
        }
      };
      [solids] = await Promise.all([floorPlan, uploadTextures(viewModelScene), finishPrograms(), fitHands()]);
      if (disposed) return;
      // ANGLE Metal builds render pipelines at first draw, even when its
      // shader programs have already linked. Submit the mirror separately
      // and yield while the GPU drains before drawing the multisampled scene.
      animals = localWildlife(scene, map, typeof Worker === "undefined" ? solids : null, ambience.cue, quality === "HIGH");
      await arrivals;
      if (disposed) return;
      if (fauna.group.children.length) {
        // Warm both attachment layouts at the highest active detail tier.
        // submitAll below draws real vertices even outside the initial view.
        await warm(fauna.group);
        fauna.group.traverse(mesh=>{
          if(!(mesh instanceof THREE.Mesh) || mesh.name!=="base" || !(mesh.material instanceof THREE.ShaderMaterial))return;
          const color=mesh.material;
          if(!color.vertexShader.includes("vN ="))return;
          const normal=new THREE.ShaderMaterial({
            uniforms:color.uniforms, defines:color.defines, vertexShader:color.vertexShader,
            fragmentShader:"varying vec3 vN;void main(){gl_FragColor=vec4(normalize(mat3(viewMatrix)*vN)*.5+.5,1.);}"
          });
          normal.allowOverride=false;
          animalNormals.push({mesh,color,normal});
        });
        scenePass.prepareWildlife(fauna.group);
      }
      if (animals) {
        animals(0, performance.now() * .001, camera.position, false);
        await warm(scene);
      }
      if (disposed) return;
      // Submit variants behind and beside spawn too. Never leave culling off
      // between frames, or let a first turn trigger fresh pipeline creation.
      const submitAll = (submit: () => void) => {
        const culled: THREE.Object3D[] = [];
        scene.traverseVisible(object => {
          if (object instanceof THREE.Mesh && object.frustumCulled) {
            culled.push(object);
            object.frustumCulled = false;
          }
        });
        try { submit(); } finally { culled.forEach(object => { object.frustumCulled = true; }); }
      };
      renderer.shadowMap.needsUpdate = true;
      submitAll(() => range.reflection.render(scene, camera, range.mirrorHidden));
      await finishPrograms();
      if (disposed) return;
      // Link alone leaves the first burst to build Metal pipelines. Include
      // dormant effects in the tiny scissored submission, then restore pools.
      const hidden: THREE.Object3D[] = [];
      const empty: THREE.InstancedMesh[] = [];
      const fragments: THREE.Object3D[] = [];
      scene.traverse(object => { if (object.userData.prime) fragments.push(object); });
      for (const root of [...ballistics.transient, ...strikeFx.transient, ...damage.transient, ...fragments, drill.rack]) {
        root.traverse(object => {
          if (!object.visible) { hidden.push(object); object.visible = true; }
          if (object instanceof THREE.InstancedMesh && !object.count && object.instanceMatrix.count) {
            empty.push(object);
            object.count = 1;
          }
        });
      }
      renderer.shadowMap.needsUpdate = true;
      for (const shadow of roomShadows) shadow.needsUpdate = true;
      try {
        submitAll(() => {
          scenePass.prime(renderer, composer.renderTarget1);
          // GTAO uses an override shader, so compiling the colour draws does
          // not warm its variants (notably instanced and flat-shaded props).
          // Exercise the real attachments while off-camera meshes, casings,
          // and breakable batches are still submitted. Never write the canvas.
          if (aoPass.enabled) {
            const before = renderer.getRenderTarget();
            try {
              aoPass.render(renderer, composer.renderTarget2, composer.renderTarget1, 0, false);
            } finally { renderer.setRenderTarget(before); }
          }
        });
      }
      finally {
        for (const object of hidden) object.visible = false;
        for (const object of empty) object.count = 0;
      }
      await finishPrograms();
      if (disposed) return;
      // Populate static instance bounds before the first shot, including
      // batches that are currently behind the player. Dynamic slots refresh
      // on version/transform changes.
      traceRoom.prepare();
      // Exercise the real post chain, normal pass and viewmodel pipelines
      // before releasing the player. The sky has a separate full-screen path.
      const showSky = backdrop?.ready() && skyMap ? backdrop : null;
      if (showSky) { scene.background = flatBackground; showSky.mesh.visible = true; }
      const wasVisible = viewWeapon.visible;
      viewWeapon.visible = muzzleFlash.visible = true;
      composer.renderToScreen = false;
      stowed.forEach(rig => { rig.root.visible = true; });
      try {
        composer.render(0);
      } finally {
        if (showSky) { scene.background = skyMap; showSky.mesh.visible = false; }
        composer.renderToScreen = true;
        viewWeapon.visible = wasVisible;
        muzzleFlash.visible = false;
        stowed.forEach(rig => { rig.root.visible = false; });
      }
      await finishPrograms();
      if (disposed) return;
      releasePictures(renderer, scene, viewModelScene);
      pmrem?.dispose();
      pmrem = undefined;
      renderer.shadowMap.needsUpdate = true;
      // Refreshing a moving flashlight must never redraw all 4096² sun maps.
      for (const shadow of roomShadows) {
        shadow.autoUpdate = false;
        shadow.needsUpdate = true;
      }
      if (!solids && import.meta.env.DEV) console.warn("Range floor plan rejected: a station or the furnace would be cut off. Props are not solid on this map.");
      fpsSampleStarted = lastFrameTime = performance.now();
      frame = requestAnimationFrame(safeFrame);
      live = true;
      setLive(true);
      askedRef.current = 0;
      syncPlay();
      readyRef.current();

    };
    loadingManager.onLoad = () => {
      finishArt.ready();
      void startRendering().catch(error => {
        if (disposed) return;
        console.error("Could not prepare the range", error);
        onStartError?.(String(error instanceof Error ? error.message : error).slice(0, 200));
      });
    };
    loadingManager.itemEnd("hyperstrike-world-bootstrap");

    const onResize = () => {
      if (!mount.clientWidth || !mount.clientHeight || disposed) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      viewModelCamera.aspect = mount.clientWidth / mount.clientHeight;
      viewModelCamera.updateProjectionMatrix();
      frameWeapon();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
      composer.setSize(mount.clientWidth, mount.clientHeight);
      range.reflection.setSize(mount.clientWidth * initialPixelRatio * 0.6, mount.clientHeight * initialPixelRatio * 0.6);
      fxaaPass.uniforms.resolution.value.set(
        1 / (mount.clientWidth * initialPixelRatio),
        1 / (mount.clientHeight * initialPixelRatio),
      );
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);
    window.addEventListener("resize", onResize);

    return () => {
      checkpoint.current = {map,x:camera.position.x,z:camera.position.z,yaw,pitch};
      disposed = true;
      for(const entry of animalNormals) entry.normal.dispose();
      fauna.dispose();
      releaseGrain();
      surfaces.dispose();
      restoreLights();
      probeRequest.abort();
      void lighting.then(texture => texture?.dispose());
      unsubscribeChart();
      refreshQuotes.current=null;
      lcdRefreshRef.current = null;
      cancelAnimationFrame(frame);
      loadingManager.onLoad = () => {};
      resizeObserver.disconnect();
      window.removeEventListener("resize", onResize);
      mount.removeEventListener("click", requestLock);
      mount.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("pointerlockchange", syncPlay);
      document.removeEventListener("visibilitychange", onHidden);
      syncPlayRef.current = () => {};
      useActionRef.current = () => {};
      touchApiRef.current = null;
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("wheel", onWheel);
      document.removeEventListener("contextmenu", onContextMenu);
      document.documentElement.removeAttribute("data-scoped");
      document.documentElement.removeAttribute("data-inspecting");
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("beforeunload", onBeforeUnload);
      // Dropped weapons share their geometry and materials with the rigs, which dispose of them.
      dropped.splice(0).forEach((item) => scene.remove(item.model));
      furnaceProximityRef.current(false);
      setRoomPrompt(null);
      offVolume();
      motors.dispose();
      ambience.dispose();
      sound.dispose();
      releaseHardware();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      viewModelScene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      skinTextures.forEach((texture) => texture.dispose());
      voteTextures.forEach((texture) => texture.dispose());
      environmentTextures.forEach((texture) => texture.dispose());
      roomProbe?.dispose();
      skyCube?.dispose();
      backdrop?.dispose();
      drill.dispose();
      damage.dispose();
      gear.dispose();
      torch.dispose();
      range.dispose();
      muzzleBurst.material.dispose();
      ballistics.dispose();
      strikeFx.dispose();
      finishArt.dispose();
      arsenal.dispose();
      arms.dispose();
      horde.dispose();
      pmrem?.dispose();
      pmrem = undefined;
      lcdMaterials.forEach(material => material.emissiveMap?.dispose());
      composer.passes.forEach(pass => pass.dispose());
      composer.dispose();
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      renderer.dispose();
      renderer.forceContextLoss();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, [markets, quality, map, sections]);

  return (
    <>
      <div className="world-canvas" ref={mountRef} aria-label="HyperStrike first-person ballistic price range" />
      <div className="scope-view" ref={scopeRef} aria-hidden="true"><div><i /><i /><i /><i /><b /></div></div>
      {playing && score && !score.includes("8/8") && <div key={score} role="status" className="practice-score">{score}</div>}
      {playing && score && <div className="drill-sight"><div hidden ref={marker} className="drill-marker" /></div>}
      {playing && finishEvent?.kind === "swap" && <FinishSwap key={finishEvent.at} touch={touch} />}
      {touch && playing && <RangeTouch api={touchApiRef} weapon={weaponHud} />}
      {entered && live && <RangeHud weapon={weaponHud} horde={hordeHud} strike={strike && markets[strike.market] ? { ...strike, market: markets[strike.market], count: votes[markets[strike.market].id] ?? { YES: 0, NO: 0 } } : null} />}
    </>
  );
}
