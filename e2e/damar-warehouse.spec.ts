import { test, expect } from "@playwright/test";

const SAVE_KEY = "aimorpg-final-demo-v1-29";
const SHIPMENT_ID = "shipment-gate-001";
const LINE_NAME = "Raktári viaszpecsét";

async function openDamarWarehouse(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Városrészek", exact: true }).click();
  await page.getByRole("button", { name: /Külváros/ }).first().click();
  await page.getByRole("button", { name: /Kapuváros/ }).click();
  await page.getByRole("button", { name: /Damar/ }).click();
  await expect(page.getByRole("dialog", { name: "Damar adatlapja" })).toBeVisible();
  await page.getByRole("button", { name: /Megnyitom.*Szállítmányok és átvétel/ }).click();
  await expect(page.getByText("Átvételi szállítmányok")).toBeVisible();
  await page.getByRole("button", { name: new RegExp(SHIPMENT_ID) }).click();
  await expect(page.locator(".shipment-workbench")).toBeVisible();
}

async function readSavedPlayerState(page: import("@playwright/test").Page) {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }, SAVE_KEY);
}

test("Damar warehouse accept + hold custody persists across reload without changing player inventory or gold", async ({ page }) => {
  // A fresh browser context gives this test an isolated origin storage. Only the
  // introductory overlay is marked seen so the scenario can start without manual setup.
  await page.addInitScript(() => {
    window.localStorage.clear();
    window.localStorage.setItem("aimorpg-prologue-seen-v1", "1");
  });

  await page.goto("/");
  await expect(page.getByRole("button", { name: "Városrészek", exact: true })).toBeVisible();
  await expect.poll(() => readSavedPlayerState(page)).not.toBeNull();

  // Capture the player's state through the rendered inventory UI and the persisted
  // player save. Shipment actions must never alter either inventory or gold.
  await page.getByRole("button", { name: "Felszerelés és táska", exact: true }).click();
  const initialCurrency = await page.locator(".currency-card").first().innerText();
  const initialBagCount = await page.locator(".bag-panel .panel-head span").innerText();
  const initialVisibleItems = await page.locator(".item-grid .item-tile:not(.empty)").allTextContents();
  const initialSave = await readSavedPlayerState(page);
  expect(initialSave).not.toBeNull();
  const initialGold = initialSave.gold;
  const initialInventory = initialSave.inventory;

  await openDamarWarehouse(page);
  const shipmentCard = page.getByRole("button", { name: new RegExp(SHIPMENT_ID) });
  await expect(shipmentCard).toContainText("3 manifest sor");
  await expect(shipmentCard).toContainText("3 custody esemény");

  const manifestLine = page.locator(".function-item-card").filter({ hasText: LINE_NAME });
  await expect(manifestLine).toBeVisible();
  await expect(manifestLine).toContainText("Elfogadott 0");
  await manifestLine.click();

  // Accept a partial quantity through the visible action controls.
  await page.getByLabel("Művelet").selectOption("accept");
  await page.getByLabel("Mennyiség").fill("2");
  await page.getByRole("button", { name: "Végrehajtom", exact: true }).click();
  await expect(manifestLine).toContainText("Elfogadott 2");
  await expect(manifestLine).toContainText("Hátra 6");

  // Hold a separate partial quantity from the same manifest line.
  await page.getByLabel("Művelet").selectOption("hold");
  await page.getByLabel("Mennyiség").fill("3");
  await page.getByRole("button", { name: "Végrehajtom", exact: true }).click();
  await expect(manifestLine).toContainText("Elfogadott 2");
  await expect(manifestLine).toContainText("Hold 3");
  await expect(manifestLine).toContainText("Hátra 3");

  const eventRows = page.locator(".shipment-event-list article");
  await expect(eventRows.filter({ hasText: /accepted/ })).toHaveCount(1);
  await expect(eventRows.filter({ hasText: /held/ })).toHaveCount(1);
  await expect(eventRows).toHaveCount(5);
  await expect(page.getByText("warehouse-inspection-hold", { exact: false })).toBeVisible();

  await expect.poll(async () => {
    const saved = await readSavedPlayerState(page);
    const line = saved?.shipments?.shipments?.[SHIPMENT_ID]?.manifestLines?.find(
      (entry: { itemId: string }) => entry.itemId === "warehouseSeal",
    );
    return line ? [line.acceptedQuantity, line.heldQuantity, line.remainingQuantity] : null;
  }).toEqual([2, 3, 3]);

  // A full reload must restore the exact UI state and must not replay custody events.
  await page.reload();
  await expect(page.getByRole("button", { name: "Városrészek", exact: true })).toBeVisible();
  await openDamarWarehouse(page);
  const reloadedLine = page.locator(".function-item-card").filter({ hasText: LINE_NAME });
  await expect(reloadedLine).toContainText("Elfogadott 2");
  await expect(reloadedLine).toContainText("Hold 3");
  await expect(reloadedLine).toContainText("Hátra 3");
  const reloadedEvents = page.locator(".shipment-event-list article");
  await expect(reloadedEvents.filter({ hasText: /accepted/ })).toHaveCount(1);
  await expect(reloadedEvents.filter({ hasText: /held/ })).toHaveCount(1);
  await expect(reloadedEvents).toHaveCount(5);

  const reloadedSave = await readSavedPlayerState(page);
  expect(reloadedSave.gold).toBe(initialGold);
  expect(reloadedSave.inventory).toEqual(initialInventory);

  // Confirm the same values remain visible in the actual player inventory UI.
  await page.getByRole("button", { name: "Felszerelés és táska", exact: true }).click();
  await expect(page.locator(".currency-card").first()).toContainText(initialCurrency);
  await expect(page.locator(".bag-panel .panel-head span")).toHaveText(initialBagCount);
  await expect(await page.locator(".item-grid .item-tile:not(.empty)").allTextContents()).toEqual(initialVisibleItems);
});
