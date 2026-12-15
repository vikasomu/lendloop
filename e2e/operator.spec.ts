import { test, expect } from "@playwright/test";
import { clerk, clerkSetup } from "@clerk/testing/playwright";
import { createClerkClient } from "@clerk/backend";
import { execFileSync } from "node:child_process";
test("operator grants and revokes admin for a disposable identity", async ({
  page,
}) => {
  const deployment = process.env.OPERATOR_TEST_DEPLOYMENT || "";
  test.skip(
    !deployment,
    "Requires an explicitly selected Convex test deployment",
  );
  if (!process.env.CLERK_SECRET_KEY?.startsWith("sk_test_"))
    throw Error("Use a Clerk development instance");
  await clerkSetup();
  const client = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  const emailAddress = crypto.randomUUID() + "+clerk_test@example.com";
  const user = await client.users.createUser({
    emailAddress: [emailAddress],
    skipPasswordRequirement: true,
  });
  const provision = (admin: boolean) =>
    execFileSync(
      "node_modules/.bin/convex",
      [
        "run",
        "--deployment",
        deployment,
        "users:provision",
        JSON.stringify({ subject: user.id, admin }),
      ],
      { stdio: "pipe" },
    );
  try {
    await page.goto("/");
    await clerk.signIn({ page, emailAddress });
    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
    const button = page.getByRole("button", { name: "Admin Dashboard" });
    await expect(button).toHaveCount(0);
    provision(true);
    await button.click();
    await expect(
      page.getByRole("heading", { name: "Lender trust" }),
    ).toBeVisible();
  } finally {
    try {
      provision(false);
    } finally {
      await client.users.deleteUser(user.id);
    }
  }
  await expect(page.getByRole("heading", { name: "Lender trust" })).toHaveCount(
    0,
  );
});
