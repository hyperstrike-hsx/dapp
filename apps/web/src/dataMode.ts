// A missing or legacy setting can never enable trading.
export const CHAIN_ENABLED = import.meta.env.VITE_DATA_MODE === "chain";
export const API_ENABLED = false;
export const INDEX_FEED_URL = "/data/indicative-indexes.json";
export const HSX_FEED_URL = "/data/hsx-ohlcv.json";
