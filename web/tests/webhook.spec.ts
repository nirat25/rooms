import { expect, test } from "@playwright/test";
import { createRoom, createTeam, openPeople, signUp, uid } from "./helpers";

// No chat service is called: this covers validation, masking and removal only.
test("team chat webhook: refuse a wrong address, save masked, remove", async ({ page }) => {
  const id = uid();
  await signUp(page, "Sam Owner", `sam-${id}@example.com`);
  await createTeam(page, `Team ${id}`);
  await createRoom(page, `Launch ${id}`);

  const openForm = async () => {
    const dialog = await openPeople(page);
    await dialog.getByRole("button", { name: "Post decisions to your team chat" }).click();
    return dialog;
  };
  let dialog = await openForm();
  const field = dialog.getByLabel(/webhook address/);
  const save = dialog.getByRole("button", { name: "Save" });

  await field.fill("https://example.com/hook");
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("incoming webhook address");

  await field.fill("https://hooks.slack.com/services/T000/B000/hiddenpartWXYZ");
  await save.click();
  const saved = dialog.getByTestId("webhook-saved");
  await expect(saved).toHaveText("Posting to hooks.slack.com, address ending WXYZ");
  await expect(field).toHaveValue("");

  await page.reload();
  dialog = await openForm();
  await expect(dialog.getByTestId("webhook-saved")).toContainText("WXYZ");
  expect(await page.content()).not.toContain("hiddenpart");

  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(dialog.getByRole("status")).toHaveText("Removed.");
  await expect(dialog.getByTestId("webhook-saved")).toHaveCount(0);
});
