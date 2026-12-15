export type LocationStock = {
  locationId: string;
  physicalQty: number;
};

export type TransferSuggestion = {
  fromLocationId: string;
  toLocationId: string;
  qty: number;
};

/**
 * Highest physical qty among locations other than the requesting kiosk.
 * Equal qty: smaller location_id. Quantity is min(gap, source qty).
 * Null when gap is not positive or no other location has stock.
 */
export function suggestKioskTransfer(
  requestingLocationId: string,
  gap: number,
  stocks: readonly LocationStock[],
): TransferSuggestion | null {
  if (gap <= 0) return null;

  let source: LocationStock | null = null;
  for (const stock of stocks) {
    if (stock.locationId === requestingLocationId) continue;
    if (stock.physicalQty <= 0) continue;
    if (
      source === null ||
      stock.physicalQty > source.physicalQty ||
      (stock.physicalQty === source.physicalQty &&
        stock.locationId < source.locationId)
    ) {
      source = stock;
    }
  }
  if (source === null) return null;

  return {
    fromLocationId: source.locationId,
    toLocationId: requestingLocationId,
    qty: Math.min(gap, source.physicalQty),
  };
}
