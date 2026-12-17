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
  await page.getByPlaceholder("What does our policy say about…").evaluate((element) => (element as HTMLTextAreaElement).blur());
  await page.evaluate(() => window.scrollTo(0, 0));

  const answerButton = page.getByRole("button", { name: "Get grounded answer" });
  await answerButton.scrollIntoViewIfNeeded();
  const hitTest = await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.includes("Get grounded answer"));
    const metrics = document.querySelector('[aria-label="Workspace metrics"]');
    if (!button || !metrics) return { found: false };
    const describe = (element: Element) => {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        tag: element.tagName,
        className: (element as HTMLElement).className,
        rect: { x: box.x, y: box.y, width: box.width, height: box.height, top: box.top, bottom: box.bottom },
        position: style.position,
        zIndex: style.zIndex,
        transform: style.transform,
        pointerEvents: style.pointerEvents,
      };
    };
    const box = button.getBoundingClientRect();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const visual = window.visualViewport;
    return {
      viewport: {
        innerWidth, innerHeight, clientWidth: document.documentElement.clientWidth,
        clientHeight: document.documentElement.clientHeight, outerWidth, outerHeight,
        scrollX, scrollY, dpr: devicePixelRatio,
        visual: visual ? { width: visual.width, height: visual.height, offsetLeft: visual.offsetLeft, offsetTop: visual.offsetTop, pageLeft: visual.pageLeft, pageTop: visual.pageTop, scale: visual.scale } : null,
      },
      button: describe(button),
      metrics: describe(metrics),
      hitAtButtonCenter: document.elementFromPoint(x, y)?.outerHTML.slice(0, 500),
      elementsAtCenter: document.elementsFromPoint(x, y).slice(0, 6).map((element) => ({ tag: element.tagName, className: (element as HTMLElement).className })),
    };
  });
  console.log("POST-BLUR MOBILE HIT TEST:", JSON.stringify(hitTest));
  await answerButton.click();
  await expect(page.getByText(/Based on the indexed workspace documents:/)).toBeVisible();
  await expect(page.getByText(/30 days/).first()).toBeVisible();

  await page.getByLabel("Require approval before exporting this summary").check();
  await page.getByPlaceholder("What does our policy say about…").fill("What proof is required for a refund?");
  await page.getByPlaceholder("What does our policy say about…").evaluate((element) => (element as HTMLTextAreaElement).blur());
  await page.evaluate(() => window.scrollTo(0, 0));
  await answerButton.click();
  await expect(page.getByText("waiting approval")).toBeVisible();
  await page.getByLabel("Current view").selectOption("governance");
  await expect(page.getByText("Export grounded summary")).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("approved", { exact: true })).toBeVisible();
});
