export const finishTreasury = "0xaFD8F66359E9Ed128405D4D4BB55C3Aedad10D28";
export const finishAddress: string = import.meta.env.VITE_RANGE_FINISH_ADDRESS?.trim() || "";
export const mintEnabled = Boolean(finishAddress) && import.meta.env.VITE_RANGE_FINISH_READ_ONLY !== "true";
