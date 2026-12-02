import { expect, test } from "@playwright/test";

test("four route tickets distinguish legacy access from the next delivery", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("bellwind-post.cloud-carnival.v1", "unlocked"));
  await page.goto("games/bellwind-post/");
  const routes = page.getByRole("group", { name: "Delivery routes" });
  await expect(routes.getByRole("button")).toHaveCount(4);
  await expect(routes.getByRole("button", { name: "Cloud Carnival" })).toBeEnabled();
  await expect(routes.getByRole("button", { name: "Galeglass Viaduct" })).toBeDisabled();
  await expect(routes.getByRole("button", { name: "Midnight Clocktower" })).toBeDisabled();
});

test("an open dispatch desk can launch Cloud Carnival after another tab saves the unlock", async ({ page, context }) => {
  await page.goto("games/bellwind-post/");
  const carnival = page.getByRole("button", { name: "Cloud Carnival", exact: true });
  await expect(carnival).toBeDisabled();
  const otherTab = await context.newPage();
  await otherTab.goto("games/bellwind-post/");
  await otherTab.evaluate(() => localStorage.setItem("bellwind-post.cloud-carnival.v1", "unlocked"));

  await expect(carnival).toBeEnabled();
  await expect(page.getByRole("button", { name: "Morning Delivery", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.bringToFront();
  await carnival.click();
  await page.getByRole("button", { name: "Start delivery" }).click();
  await expect(page.getByRole("heading", { name: "Cloud Carnival", exact: true })).toBeVisible();
});

test("the expert routes keep the guide, pause, sound and pads reachable in short landscape", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    for (const slug of ["cloud-carnival", "galeglass-viaduct", "midnight-clocktower"]) {
      localStorage.setItem("bellwind-post." + slug + ".v1", "unlocked");
    }
  });
  await page.goto("games/bellwind-post/");
  for (const [name, hint] of [["Galeglass Viaduct", "skiff"], ["Midnight Clocktower", "countdown"]]) {
    await page.getByRole("button", { name, exact: true }).click();
    await page.getByRole("button", { name: "Start delivery" }).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    for (const control of ["Move left", "Move right", "Jump", "Pause delivery", "Mute sound"]) {
      await expect(page.getByRole("button", { name: control, exact: true })).toBeInViewport({ ratio: 1 });
    }
    await page.getByRole("button", { name: "Pause delivery" }).click();
    await page.getByRole("button", { name: "Route guide" }).click();
    await expect(page.getByRole("dialog")).toContainText(hint);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Choose courier" }).click();
  }
});
