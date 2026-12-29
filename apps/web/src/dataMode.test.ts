import { describe, it, expect, vi, afterEach } from "vitest";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});
describe("release data mode", () => {
  it("defaults to published files with no API dependency", async () => {
    vi.stubEnv("VITE_DATA_MODE", "");
    const mode = await import("./dataMode");
    expect(mode.API_ENABLED).toBe(false);
    expect(mode.INDEX_FEED_URL).toBe("/data/indicative-indexes.json");
    expect(mode.HSX_FEED_URL).toBe("/data/hsx-ohlcv.json");
    expect(
      (await import("./nativeClient")).nativeConfig.factory,
    ).toBeUndefined();
  });
  it("separates skin issuance and recovery from real market trading", async () => {
    vi.stubEnv("VITE_DATA_MODE", "static");
    vi.stubEnv("VITE_RANGE_FINISH_ADDRESS", "0x" + "11".repeat(20));
    vi.stubEnv("VITE_RANGE_FINISH_READ_ONLY", "false");
    vi.stubEnv("VITE_NATIVE_FACTORY_ADDRESS", "0x" + "22".repeat(20));
    vi.stubEnv("VITE_HSX_BURN_GATE_ADDRESS", "0x" + "33".repeat(20));
    expect((await import("./range/qualification")).mintEnabled).toBe(true);
    expect(
      (await import("./nativeClient")).nativeConfig.factory,
    ).toBeUndefined();
    expect(
      (await import("./liveOrder")).configuredBurnGateAddress(),
    ).toBeNull();
    expect((await import("./dataMode")).API_ENABLED).toBe(false);
    vi.stubEnv("VITE_RANGE_FINISH_READ_ONLY", "true");
    vi.resetModules();
    const recovery = await import("./range/qualification");
    expect(recovery.mintEnabled).toBe(false);
    expect(recovery.finishAddress).toBe("0x" + "11".repeat(20));
  });
  it("only enables wallet trading in chain mode, without changing snapshot endpoints", async () => {
    vi.stubEnv("VITE_DATA_MODE", "api");
    expect((await import("./dataMode")).CHAIN_ENABLED).toBe(false);
    vi.resetModules();
    vi.stubEnv("VITE_DATA_MODE", "chain");
    const hub = "0x" + "33".repeat(20);
    vi.stubEnv("VITE_NATIVE_FACTORY_ADDRESS", hub);
    vi.stubEnv("VITE_STRIKE_MINTER_ADDRESS", "0x" + "11".repeat(20));
    const mode = await import("./dataMode");
    expect(mode.CHAIN_ENABLED).toBe(true);
    expect(mode.API_ENABLED).toBe(false);
    expect(mode.INDEX_FEED_URL).toBe("/data/indicative-indexes.json");
    const { nativeConfig } = await import("./nativeClient");
    expect(nativeConfig.factory).toBe(hub);
    expect(nativeConfig.minter).toBeUndefined();
  });
});
