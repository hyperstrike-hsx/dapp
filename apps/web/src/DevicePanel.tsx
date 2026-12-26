import { useState, useSyncExternalStore } from "react";
import { FinishMint, type MintProps } from "./FinishMint";
import {
  families,
  finishArtUrl,
  getCollection,
  selectFinish,
  subscribeFinishes,
} from "./range/families";
import { RANGE_MAPS } from "./range/mapList";
import { fieldsOfView, onRangeFov, rangeFov, setRangeFov } from "./range/fov";
import {
  toggleRangeMute,
  onRangeVolume,
  rangeVolume,
  setRangeVolume,
} from "./range/volume";
import type { Device } from "./range/instruments";
import "./devices.css";

export function DevicePanel({
  device,
  id,
  account,
  connect,
  quality,
  change,
  ready,
}: MintProps & {
  device: Device;
  quality: "HIGH" | "PERFORMANCE";
  change: (q: "HIGH" | "PERFORMANCE") => void;
  ready: boolean;
}) {
  const skins = useSyncExternalStore(subscribeFinishes, getCollection);
  const [picked, pick] = useState(skins.equipped ?? id);
  const fov = useSyncExternalStore(onRangeFov, rangeFov);
  const level = useSyncExternalStore(onRangeVolume, rangeVolume);
  const owned = skins.owned.includes(picked);
  if (device === "sound")
    return (
      <section className="tuner">
        <small>MONITOR OUTPUT</small>
        <h2>
          Master volume <output>{Math.round(level * 100)}%</output>
        </h2>
        <div className="level-bars">
          {Array.from({ length: 40 }, (_, i) => (
            <i key={i} style={{ opacity: i / 40 < level ? 1 : 0.13 }} />
          ))}
        </div>
        <input
          aria-label="Master volume"
          type="range"
          min="0"
          max="100"
          value={Math.round(level * 100)}
          onChange={(e) => setRangeVolume(+e.target.value / 100)}
        />
        <button onClick={toggleRangeMute}>{level ? "Mute" : "Unmute"}</button>
      </section>
    );
  if (device === "optics")
    return (
      <section className="tuner">
        <small>OPTICAL CALIBRATION</small>
        <h2>
          Field of view <output>{fov}°</output>
        </h2>
        <input
          aria-label="Field of view"
          type="range"
          min={0}
          max={fieldsOfView.length - 1}
          value={fieldsOfView.indexOf(fov)}
          onChange={(e) => setRangeFov(fieldsOfView[+e.target.value])}
        />
        <div className="endpoints">
          <span>60° · Narrow</span>
          <span>100° · Wide</span>
        </div>
        <h3>Rendering</h3>
        {(["HIGH", "PERFORMANCE"] as const).map((q) => (
          <button
            key={q}
            aria-pressed={q === quality}
            disabled={!ready}
            onClick={() => q !== quality && change(q)}
          >
            {q === "HIGH" ? "High" : "Performance"}
          </button>
        ))}
        <p>
          {ready
            ? "Changing quality reloads the scene and clears temporary damage."
            : "Reloading scene…"}
        </p>
      </section>
    );
  return (
    <section className="finish-lab">
      <div className="finish-list">
        <small>
          COLLECTION · {skins.owned.length} / {RANGE_MAPS.length}
        </small>
        <div>
          {RANGE_MAPS.map(({ id, name, code }) => (
            <button
              key={id}
              aria-pressed={id === picked}
              onClick={() => pick(id)}
            >
              <span>{code}</span> {families[id][0]}
              <small>
                {skins.equipped === id
                  ? "EQUIPPED"
                  : skins.owned.includes(id)
                    ? "OWNED"
                    : name}
              </small>
            </button>
          ))}
        </div>
      </div>
      <div className="finish-preview">
        <small>
          {RANGE_MAPS.find((m) => m.id === picked)?.name} · ALL SIX WEAPONS
        </small>
        <h2>{families[picked][0]}</h2>
        <img src={finishArtUrl(picked)} alt={families[picked][0]} />
        <div className="finish-options">
          {owned ? (
            <button
              disabled={skins.equipped === picked}
              onClick={() => selectFinish(picked)}
            >
              {skins.equipped === picked ? "Equipped" : "Equip family"}
            </button>
          ) : (
            <p>Hit 8/8 on this range or mint to equip.</p>
          )}
          <FinishMint
            key={picked}
            id={picked}
            account={account}
            connect={connect}
          />
        </div>
        <div className="finish-active">
          Equipped ·{" "}
          {skins.equipped ? families[skins.equipped][0] : "Standard issue"}{" "}
          {skins.equipped && (
            <button onClick={() => selectFinish(null)}>
              Restore standard issue
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
