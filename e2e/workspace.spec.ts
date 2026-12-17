import { expect, test } from "@playwright/test";

test("grounded answer and approval workflow", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("Full name").fill("E2E Reviewer");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill("strongpassword123");
  await page.getByRole("button", { name: "Create secure workspace" }).click();
  await expect(page.getByRole("heading", { name: "Knowledge you can verify." })).toBeVisible();

  await page.locator('input[type="file"]').first().setInputFiles({
    name: "refund-policy.txt", mimeType: "text/plain",
    buffer: Buffer.from("Customers may request a refund within 30 days of purchase. Proof of purchase is required."),
  });
  await expect(page.getByText("refund-policy.txt")).toBeVisible();
  await page.getByPlaceholder("What does our policy say about…").fill("How long is the refund window?");
  const hitTest = await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.includes("Get grounded answer"));
    const metrics = document.querySelector('[aria-label="Workspace metrics"]');
    if (!button || !metrics) return { found: false };
    const rect = (element: Element) => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        tag: element.tagName,
        className: (element as HTMLElement).className,
        rect: { x: box.x, y: box.y, width: box.width, height: box.height, top: box.top, bottom: box.bottom },
        position: style.position,
        zIndex: style.zIndex,
        transform: style.transform,
        overflow: style.overflow,
        pointerEvents: style.pointerEvents,
      };
    };
    const box = button.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    return {
      viewport: { width: innerWidth, height: innerHeight, scrollY, dpr: devicePixelRatio, visualScale: visualViewport?.scale },
      button: rect(button),
      metrics: rect(metrics),
      hitAtButtonCenter: document.elementFromPoint(x, y)?.outerHTML.slice(0, 500),
    };
  });
  console.log("MOBILE HIT TEST:", JSON.stringify(hitTest));
  await page.getByRole("button", { name: "Get grounded answer" }).click();
  await expect(page.getByText(/Based on the indexed workspace documents:/)).toBeVisible();
  await expect(page.getByText(/30 days/).first()).toBeVisible();

  await page.getByLabel("Require approval before exporting this summary").check();
  await page.getByPlaceholder("What does our policy say about…").fill("What proof is required for a refund?");
  await page.getByRole("button", { name: "Get grounded answer" }).click();
  await expect(page.getByText("waiting approval")).toBeVisible();
  await page.getByLabel("Current view").selectOption("governance");
  await expect(page.getByText("Export grounded summary")).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("approved", { exact: true })).toBeVisible();
});
