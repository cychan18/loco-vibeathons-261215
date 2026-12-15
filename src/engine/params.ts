export type PartCategory = "standard" | "special_order";

export type EngineParams = {
  TARGET_DAYS: number;
  K_NORMAL: number;
  K_SPECIAL: number;
  ALPHA_SPIKE: number;
  BETA_SPIKE: number;
};

export const DEFAULT_PARAMS: EngineParams = {
  TARGET_DAYS: 30,
  K_NORMAL: 1.0,
  K_SPECIAL: 2.2,
  ALPHA_SPIKE: 0.25,
  BETA_SPIKE: 3.0,
};

/** k is read from category only. Parts do not carry their own coefficient. */
export function categoryK(
  category: PartCategory,
  params: EngineParams = DEFAULT_PARAMS,
): number {
  switch (category) {
    case "standard":
      return params.K_NORMAL;
    case "special_order":
      return params.K_SPECIAL;
    default: {
      const unknown: never = category;
      throw new Error(`Unknown part category: ${String(unknown)}`);
    }
  }
}
