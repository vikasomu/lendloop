import { test, expect, type Page } from "@playwright/test";
import { clerk, clerkSetup } from "@clerk/testing/playwright";
test("public catalogue on desktop and phone", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Available nearby")).toBeVisible();
  for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 930 });
    await expect(
      page.getByRole("status", { name: "Loading tools" }),
    ).toHaveCount(0);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (process.env.CAPTURE)
      await page.screenshot({
        path: "docs/library-" + width + ".png",
        fullPage: true,
      });
  }
  await page.getByText("Sign in to lend or borrow").click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
test("two Clerk sessions list, request, approve and return", async ({
  browser,
}) => {
  await clerkSetup();
  const owner = await browser.newPage(),
    neighbor = await browser.newPage();
  const click = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  const name = "Garden rake " + Date.now();
  for (const [p, who] of [
    [owner, "owner"],
    [neighbor, "neighbor"],
  ] as const) {
    await p.goto("/");
    await clerk.signIn({
      page: p,
      emailAddress: "lendloop-" + who + "+clerk_test@example.com",
    });
    await expect(p.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  }
  await click(owner, "List a tool");
  await owner.getByLabel("Tool name").fill(name);
  await owner.getByLabel("Description").fill("Lightweight rake for leaves.");
  const submit = (p: Page, label: string) =>
    p.getByRole("dialog").getByRole("button", { name: label }).click();
  await submit(owner, "List a tool");

  const card = (p: Page) => p.getByRole("article").filter({ hasText: name });
  await click(owner, "My Listings");
  await card(owner).getByRole("button", { name: "Edit" }).click();
  await owner
    .getByRole("dialog")
    .getByLabel("Description")
    .fill("Lightweight adjustable rake.");
  await submit(owner, "Edit");
  await expect(card(owner)).toContainText("adjustable");
  await click(neighbor, "Browse Tools");
  await neighbor
    .getByRole("combobox", { name: "Category" })
    .selectOption({ label: "Garden" });
  await neighbor
    .getByRole("combobox", { name: "Availability" })
    .selectOption({ label: "Available" });
  await expect(card(neighbor)).toContainText("adjustable");
  await card(neighbor)
    .getByRole("button", { name: "Request to borrow" })
    .click();
  const nextDay = new Date(Date.now() + 86400000);
  // Simulate restoring a suspended tab after UTC midnight.
  await neighbor.clock.setFixedTime(nextDay);
  await neighbor.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    neighbor.getByRole("dialog").getByLabel("Pickup"),
  ).toHaveAttribute("min", nextDay.toISOString().slice(0, 10));
  await neighbor.clock.setFixedTime(new Date());
  await neighbor.evaluate(() => window.dispatchEvent(new Event("focus")));
  for (const field of ["Pickup", "Return date"])
    await neighbor
      .getByRole("dialog")
      .getByLabel(field)
      .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  await submit(neighbor, "Request to borrow");
  await click(owner, "Incoming Requests");
  for (const label of ["Approve", "Mark returned"]) {
    await card(owner).getByRole("button", { name: label }).click();
    await submit(owner, label);
    if (label === "Approve") {
      await neighbor
        .getByRole("combobox", { name: "Availability" })
        .selectOption({ label: "Booked" });
      await expect(
        card(neighbor).getByText("Booked", { exact: true }),
      ).toBeVisible();
    }
  }
  await click(neighbor, "My Requests");
  await expect(
    card(neighbor).getByText("returned", { exact: true }),
  ).toBeVisible();
  await click(owner, "My Listings");
  await card(owner).getByRole("button", { name: "Remove" }).click();
  await submit(owner, "Remove");
  await expect(card(owner)).toHaveCount(0);
  await owner.close();
  await neighbor.close();
});
