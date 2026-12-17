import { expect, test } from "@playwright/test";

test("grounded answer and approval-gated export workflow", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/");
  await page.getByRole("tab", { name: "Create account" }).click();
  await page.getByLabel("Full name").fill("E2E Reviewer");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill("strongpassword123");
  await page.getByRole("button", { name: "Create secure workspace" }).click();
  await expect(page.getByRole("heading", { name: "Knowledge you can verify." })).toBeVisible();

  await page.locator('input[type="file"]').first().setInputFiles({
    name: "refund-policy.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Customers may request a refund within 30 days of purchase. Proof of purchase is required."),
  });
  await expect(page.getByText("refund-policy.txt").first()).toBeVisible();

  const question = page.getByPlaceholder("What does our refund policy say about…");
  const answerButton = page.getByRole("button", { name: "Get grounded answer" });
  await question.fill("How long is the refund window?");
  await answerButton.click();
  await expect(page.getByText(/Based on the indexed workspace documents:/)).toBeVisible();
  await expect(page.getByText(/30 days/).first()).toBeVisible();

  await page.getByLabel("Require approval before exporting this summary").check();
  await question.fill("What proof is required for a refund?");
  await answerButton.click();
  await expect(page.getByText("waiting approval")).toBeVisible();

  await page.getByRole("button", { name: "Governance" }).click();
  await expect(page.getByText("Export grounded summary")).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("approved", { exact: true })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download approved summary" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^aegis-run-\d+-grounded-summary\.txt$/);
});
