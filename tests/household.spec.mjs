import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("a reviewed draft cannot overwrite an existing commitment's time slot", async ({
  page,
}) => {
  await page.route("**/api/copilot", (route) =>
    route.fulfill({ status: 200, json: null }),
  );
  await page.goto("/#decision-twin");
  await page.getByRole("button", { name: "Add activity" }).click();
  const editor = page.getByRole("dialog", { name: "Add activity" });
  await editor.getByText("Describe a routine", { exact: true }).click();
  await editor
    .getByLabel("One activity, start time and duration")
    .fill("Park walk at 9 am for 30 minutes");
  await editor.getByRole("button", { name: "Create draft" }).click();
  await expect(editor.getByRole("status")).toContainText("Local rules");
  await expect(editor.getByLabel("Start time (IST)")).toHaveValue("09:00");
  await editor.getByRole("button", { name: "Save activity" }).click();
  await expect(editor.getByRole("alert")).toContainText(/time|overlap/i);
  await editor.getByLabel("Start time (IST)").fill("11:00");
  await editor.getByRole("button", { name: "Save activity" }).click();
  await expect(editor).toBeHidden();
  await page.reload();
  await expect(page.getByRole("button", { name: /Park walk/i })).toBeVisible();
});
test("reverting scenario B to the saved journey cannot generate a receipt", async ({
  page,
}) => {
  await page.goto("/#what-if");
  const apply = page.getByRole("button", { name: "Apply B to my routine" });
  const mode = page
    .getByRole("group", { name: "Scenario B" })
    .getByLabel("Travel mode");
  await expect(apply).toBeEnabled();
  await mode.selectOption("car");
  await expect(apply).toBeDisabled();
  await mode.selectOption("bus");
  await expect(apply).toBeEnabled();
});

test("a smog plan produces an auditable receipt and completion survives a reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Review my plan" }).click();
  await page.getByRole("button", { name: "Simulate smog" }).click();
  await page.getByLabel("Planning priority").selectOption("Protection first");
  await page.getByRole("button", { name: "Accept plan" }).click();
  await expect(
    page.getByRole("heading", { name: "Impact Ledger", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "View receipt" }).click();
  const receipt = page.getByRole("dialog", {
    name: "Environmental impact receipt",
  });
  await expect(
    receipt.getByText("Accepted · pending completion"),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await receipt.getByRole("button", { name: "Export calculations" }).click();
  const file = await download;
  const evidence = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(evidence.source).toBe("scenario");
  expect(evidence.hours).toHaveLength(24);
  expect(evidence.done).toBe(false);
  expect(evidence.evidence.length).toBeGreaterThan(0);
  expect(evidence.chosen.exposure).toBeLessThan(evidence.before.exposure);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "View receipt" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Mark complete" }).click();
  await page.reload();
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark complete" })).toHaveCount(
    0,
  );
});
test("a scenario that would finish tomorrow stays editable and cannot be applied", async ({
  page,
}) => {
  await page.goto("/#what-if");
  const start = page
    .getByRole("group", { name: "Scenario B" })
    .getByLabel("Start (IST)");
  const apply = page.getByRole("button", { name: "Apply B to my routine" });
  await start.fill("23:55");
  await expect(apply).toBeDisabled();
  await start.fill("13:00");
  await expect(apply).toBeEnabled();
});
test("mobile navigation works from the keyboard and releases focus when dismissed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  const toggle = page.getByRole("button", { name: "Open navigation" });
  await expect(navigation).toBeHidden();
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(navigation).toBeVisible();
  await expect(
    navigation.getByRole("button", { name: "Overview", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(navigation).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await navigation.getByRole("button", { name: "Decision Twin" }).click();
  await expect(page.getByRole("main")).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Add activity" }),
  ).toBeVisible();
});
test("a provider outage shows clearly labeled sample data for the selected city", async ({
  page,
}) => {
  await page.route("**/api/forecast?city=mumbai", (route) =>
    route.fulfill({ status: 503, json: { error: "unavailable" } }),
  );
  await page.goto("/");
  await page.getByLabel("City", { exact: true }).selectOption("mumbai");
  await page
    .getByRole("button", { name: /Illustrative forecast · US AQI/ })
    .click();
  const dialog = page.getByRole("dialog", { name: "Forecast & data sources" });
  await dialog.getByRole("button", { name: "Load live forecast" }).click();
  await expect(dialog.getByText("Offline · sample forecast")).toBeVisible();
  await expect(dialog.getByText(/Mumbai · /)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: /Offline · sample forecast · US AQI/ }),
  ).toBeVisible();
});
test("a mission stays completed on reload while city participation remains separate", async ({
  page,
}) => {
  await page.goto("/#missions");
  await page.getByRole("button", { name: "I completed this" }).first().click();
  await expect(
    page.getByRole("button", { name: "Contributed today" }),
  ).toBeDisabled();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Contributed today" }),
  ).toBeDisabled();
  await page.getByLabel("City", { exact: true }).selectOption("hyderabad");
  await expect(
    page.getByRole("button", { name: "I completed this" }),
  ).toHaveCount(3);
});
test("a totals outage after a confirmed contribution preserves its success message", async ({
  page,
}) => {
  await page.route("**/api/missions?city=delhi", (route) =>
    route.abort("failed"),
  );
  await page.route("**/api/missions", (route) =>
    route.fulfill({ json: { recorded: true } }),
  );
  await page.goto("/#missions");
  await page.getByRole("button", { name: "I completed this" }).first().click();
  await expect(
    page.getByRole("button", { name: "Contributed today" }),
  ).toBeDisabled();
  await expect(page.getByText(/completion was recorded/i)).toBeVisible();
});
