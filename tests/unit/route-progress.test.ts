import { afterEach, expect, it, vi } from "vitest";
import { createRouteProgress } from "../../src/route-progress";

afterEach(() => vi.unstubAllGlobals());

it("carries a legacy Carnival unlock through the two new routes in order", () => {
  const values = new Map([["bellwind-post.cloud-carnival.v1", "unlocked"]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const first = createRouteProgress(storage);
  expect(first.isUnlocked("carnival")).toBe(true);
  expect(first.isUnlocked("viaduct")).toBe(false);
  first.complete("viaduct");
  expect(first.isUnlocked("clocktower")).toBe(false);
  first.complete("carnival");
  expect(first.isUnlocked("clocktower")).toBe(false);
  expect(values.has("bellwind-post.midnight-clocktower.v1")).toBe(false);
  const second = createRouteProgress(storage);
  expect(second.isUnlocked("viaduct")).toBe(true);
  expect(second.isUnlocked("clocktower")).toBe(false);
  second.complete("viaduct");
  expect(createRouteProgress(storage).isUnlocked("clocktower")).toBe(true);
});

it.each(["carnival", "viaduct", "clocktower"] as const)(
  "retries unsaved tickets in order when finishing %s", route => {
    const carnival = "bellwind-post.cloud-carnival.v1";
    const viaduct = "bellwind-post.galeglass-viaduct.v1";
    const clocktower = "bellwind-post.midnight-clocktower.v1";
    const values = new Map([[carnival, "unlocked"]]);
    let viaductBlocked = true;
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === viaduct && viaductBlocked) throw new Error("Temporarily unavailable");
        values.set(key, value);
      },
    };
    const progress = createRouteProgress(storage);
    progress.complete("carnival");
    expect(progress.isUnlocked("viaduct")).toBe(true);
    progress.complete("viaduct");
    expect(progress.isUnlocked("clocktower")).toBe(true);
    expect([...values.keys()]).toEqual([carnival]);

    viaductBlocked = false;
    progress.complete(route);
    expect([...values.keys()]).toEqual([carnival, viaduct, clocktower]);
    expect(createRouteProgress(storage).isUnlocked("clocktower")).toBe(true);
  },
);

it("restores a completed delivery for either courier on the next visit", () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const first = createRouteProgress(storage);
  expect(first.isUnlocked("carnival")).toBe(false);
  first.complete("morning");
  expect(first.isUnlocked("carnival")).toBe(true);
  expect(createRouteProgress(storage).isUnlocked("carnival")).toBe(true);
});

it("begins with Morning Delivery if the route flag is malformed", () => {
  const storage = { getItem: () => "damaged save", setItem: vi.fn() };
  expect(createRouteProgress(storage).isUnlocked("carnival")).toBe(false);
});

it("accepts a saved unlock from the same storage area once and keeps it for the visit", () => {
  const storage = { getItem: () => null, setItem: vi.fn() };
  const progress = createRouteProgress(storage);
  const saved = { storageArea: storage, key: "bellwind-post.cloud-carnival.v1", newValue: "unlocked" };
  for (const change of [
    { ...saved, storageArea: { ...storage } },
    { ...saved, key: "another-game" },
    { ...saved, newValue: "invalid" },
    { ...saved, key: null, newValue: null },
  ]) {
    expect(progress.syncUnlock(change)).toBe(false);
    expect(progress.isUnlocked("carnival")).toBe(false);
  }
  expect(progress.syncUnlock(saved)).toBe(true);
  expect(progress.syncUnlock(saved)).toBe(false);
  expect(progress.syncUnlock({ ...saved, newValue: null })).toBe(false);
  expect(progress.isUnlocked("carnival")).toBe(true);
  expect(storage.setItem).not.toHaveBeenCalled();

  const sessionOnly = createRouteProgress(null);
  expect(sessionOnly.syncUnlock({ ...saved, storageArea: null })).toBe(false);
  expect(sessionOnly.isUnlocked("carnival")).toBe(false);
});

it("keeps the unlock for this visit if reading or writing storage fails", () => {
  const denied = () => { throw new Error("Storage unavailable"); };
  const store = createRouteProgress({ getItem: denied, setItem: denied });
  expect(store.isUnlocked("carnival")).toBe(false);
  store.complete("morning");
  expect(store.isUnlocked("carnival")).toBe(true);
  vi.stubGlobal("window", { get localStorage() { return denied(); } });
  const sessionOnly = createRouteProgress();
  sessionOnly.complete("morning");
  expect(sessionOnly.isUnlocked("carnival")).toBe(true);
});
