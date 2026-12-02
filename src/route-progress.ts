import { ROUTE_ORDER, type RouteId } from "./game/level";

type SaveStorage = Pick<Storage, "getItem" | "setItem">;
interface SaveChange {
  storageArea: SaveStorage | null;
  key: string | null;
  newValue: string | null;
}
const TICKET_KEYS = {
  carnival: "bellwind-post.cloud-carnival.v1",
  viaduct: "bellwind-post.galeglass-viaduct.v1",
  clocktower: "bellwind-post.midnight-clocktower.v1",
} satisfies Record<Exclude<RouteId, "morning">, string>;
const UNLOCKED = "unlocked";

export function nextDelivery(id: RouteId): RouteId | undefined {
  return ROUTE_ORDER[ROUTE_ORDER.indexOf(id) + 1];
}

export function createRouteProgress(storage?: SaveStorage | null) {
  const earned = new Set<RouteId>(["morning"]);
  const pending = new Set<RouteId>();
  try {
    if (storage === undefined) storage = window.localStorage;
    for (const id of ROUTE_ORDER) {
      if (id !== "morning" && storage?.getItem(TICKET_KEYS[id]) === UNLOCKED) earned.add(id);
    }
  } catch {
    // An unavailable save starts the visit on Morning Delivery.
  }

  function isUnlocked(id: RouteId) {
    const index = ROUTE_ORDER.indexOf(id);
    return ROUTE_ORDER.slice(0, index + 1).every(route => earned.has(route));
  }

  return {
    isUnlocked,
    syncUnlock({ storageArea, key, newValue }: SaveChange) {
      if (!storage || storageArea !== storage || newValue !== UNLOCKED) return false;
      const id = ROUTE_ORDER.find(route => route !== "morning" && TICKET_KEYS[route] === key);
      if (!id) return false;
      pending.delete(id);
      if (earned.has(id)) return false;
      earned.add(id);
      return true;
    },
    complete(id: RouteId) {
      if (!isUnlocked(id)) return;
      const next = nextDelivery(id);
      if (next && !earned.has(next)) {
        earned.add(next);
        pending.add(next);
      }
      if (!storage) return;
      for (const ticket of ROUTE_ORDER) {
        if (ticket === "morning" || !pending.has(ticket)) continue;
        try {
          storage.setItem(TICKET_KEYS[ticket], UNLOCKED);
          pending.delete(ticket);
        } catch {
          // A later victory retries this ticket before saving its successors.
          break;
        }
      }
    },
  };
}
