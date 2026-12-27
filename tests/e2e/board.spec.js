import { expect, test } from "@playwright/test";
import { column, createTask, daysFromToday, seedData } from "./helpers.js";

test.beforeEach(async ({ page }) => {
    await seedData(page, {
        version: 2,
        tasks: [],
        sprints: [{ id: "sprint-1", name: "Sprint 1", startDate: daysFromToday(-1), endDate: daysFromToday(12) }]
    });
    await page.goto("/");
});

test("shows an empty board", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "iTrack" })).toBeVisible();
    await expect(column(page, "open")).toContainText("No tasks");
    await expect(page.locator("#overallPercent")).toHaveText("0%");
});

test("creates a task with subtasks and tracks progress", async ({ page }) => {
    await createTask(page, "Launch website", ["Design", "Build"]);

    const card = column(page, "open").locator(".card");
    await expect(card).toContainText("Launch website");
    await expect(card).toContainText("0/2 subtasks");

    await card.dblclick();
    const dialog = page.getByRole("dialog", { name: "Task details" });
    await dialog.getByLabel("Design", { exact: true }).check();
    await expect(dialog.locator("#detailsCompleted")).toHaveText("50%");
    await expect(dialog.getByLabel("Status")).toHaveValue("progress");

    await dialog.getByLabel("Build", { exact: true }).check();
    await expect(dialog.getByLabel("Status")).toHaveValue("done");
    await dialog.getByRole("button", { name: "Close" }).last().click();

    await expect(column(page, "done").locator(".card")).toContainText("2/2 subtasks");
    await expect(page.locator("#overallPercent")).toHaveText("100%");
});

test("moves a task by changing its status and keeps it after reload", async ({ page }) => {
    await createTask(page, "Write report");
    await column(page, "open").locator(".card").dblclick();
    await page.getByRole("dialog", { name: "Task details" }).getByLabel("Status").selectOption("progress");
    await page.keyboard.press("Escape");

    await expect(column(page, "progress").locator(".card")).toContainText("Write report");
    await page.reload();
    await expect(column(page, "progress").locator(".card")).toContainText("Write report");
});

test("renames and deletes a task", async ({ page }) => {
    await createTask(page, "Old name");
    await column(page, "open").locator(".card").dblclick();
    const title = page
        .getByRole("dialog", { name: "Task details" })
        .getByRole("textbox", { name: "Task name", exact: true });
    await title.fill("New name");
    await title.press("Enter");
    await expect(column(page, "open").locator(".card")).toContainText("New name");

    await page.getByRole("button", { name: "Delete task" }).click();
    const confirmDialog = page.getByRole("alertdialog", { name: "Delete task" });
    await expect(confirmDialog).toContainText('"New name" and its subtasks will be permanently deleted.');
    await confirmDialog.getByRole("button", { name: "Cancel" }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(column(page, "open").locator(".card")).toHaveCount(1);

    await page.getByRole("button", { name: "Delete task" }).click();
    await confirmDialog.getByRole("button", { name: "Delete" }).click();
    await expect(column(page, "open").locator(".card")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "New task" })).toBeFocused();
});

test("opens task details only on double click", async ({ page }) => {
    await createTask(page, "Double click task");
    const card = column(page, "open").locator(".card");
    await card.click();
    await expect(page.getByRole("dialog", { name: "Task details" })).toBeHidden();
    await card.dblclick();
    await expect(page.getByRole("dialog", { name: "Task details" })).toBeVisible();
});

test("opens task details from the card menu", async ({ page }) => {
    await createTask(page, "Menu open task");
    await page.getByRole("button", { name: "Actions for Menu open task" }).click();
    await page.getByRole("menuitem", { name: "Open details" }).click();
    await expect(page.getByRole("dialog", { name: "Task details" })).toBeVisible();
});

test("opens task details with the keyboard", async ({ page }) => {
    await createTask(page, "Keyboard task");
    await column(page, "open").locator(".card").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Task details" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(column(page, "open").locator(".card")).toBeFocused();
});

test("opens task details without focusing a field and keeps focus inside", async ({ page }) => {
    await createTask(page, "Quiet task");
    await page.locator(".card").dblclick();
    const dialog = page.getByRole("dialog", { name: "Task details" });
    await expect(dialog).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(dialog.getByRole("button", { name: "Close" }).last()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(dialog.getByLabel("Task name", { exact: true })).toBeFocused();
});

test("drags a task between columns", async ({ page, isMobile }) => {
    test.skip(isMobile, "HTML5 drag and drop is desktop only");
    await createTask(page, "Drag me", ["Step"]);
    await column(page, "open").locator(".card").dragTo(column(page, "done"));
    await expect(column(page, "done").locator(".card")).toContainText("1/1 subtasks");

    await column(page, "done").locator(".card").dragTo(column(page, "open"));
    await expect(column(page, "open").locator(".card")).toContainText("0/1 subtasks");
});

test("searches tasks", async ({ page }) => {
    await createTask(page, "Write report");
    await createTask(page, "Book flights");

    await page.getByLabel("Search tasks").fill("report");
    await expect(page.locator(".card")).toHaveText([/Write report/]);
    await page.getByLabel("Search tasks").fill("");
    await expect(page.locator(".card")).toHaveCount(2);
});

test("keeps the description out of the card", async ({ page }) => {
    await page.getByRole("button", { name: "New task" }).click();
    const dialog = page.getByRole("dialog", { name: "New task" });
    await dialog.getByLabel("Task name").fill("Plan trip");
    await dialog.getByLabel("Description (optional)").fill("Hidden details");
    await dialog.getByRole("button", { name: "Create" }).click();

    const card = page.locator(".card");
    await expect(card).not.toContainText("Hidden details");
    await card.dblclick();
    await expect(page.getByRole("dialog", { name: "Task details" }).getByLabel("Description")).toHaveValue(
        "Hidden details"
    );
});

test("uses the card menu to duplicate, move and delete", async ({ page }) => {
    await createTask(page, "Menu task", ["One"]);

    await page.getByRole("button", { name: "Actions for Menu task" }).click();
    await page.getByRole("menuitem", { name: "Duplicate" }).click();
    await expect(column(page, "open").locator(".card-title")).toHaveText(["Menu task", "Menu task (copy)"]);

    await page.getByRole("button", { name: "Actions for Menu task (copy)" }).click();
    await page.getByRole("menuitem", { name: "Move to Done" }).click();
    await expect(column(page, "done").locator(".card")).toContainText("1/1 subtasks");

    await page.getByRole("button", { name: "Actions for Menu task (copy)" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("alertdialog", { name: "Delete task" }).getByRole("button", { name: "Delete" }).click();
    await expect(page.locator(".card")).toHaveCount(1);
});

test("renames a subtask with the pencil button", async ({ page }) => {
    await createTask(page, "Rename subtasks", ["Old step"]);
    await page.locator(".card").dblclick();
    const dialog = page.getByRole("dialog", { name: "Task details" });
    await dialog.getByRole("button", { name: "Rename subtask Old step" }).click();
    const input = dialog.getByRole("textbox", { name: "Subtask name", exact: true });
    await input.fill("New step");
    await input.press("Enter");
    await expect(dialog.getByLabel("New step", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Rename subtask New step" })).toBeFocused();
});

test("shows when a task was created and completed", async ({ page }) => {
    await createTask(page, "Timestamps");
    await page.locator(".card").dblclick();
    const dialog = page.getByRole("dialog", { name: "Task details" });
    await expect(dialog.locator("#detailsCompleted")).toHaveText("0%");
    await dialog.getByLabel("Mark task as done").check();
    await expect(dialog.locator("#detailsCompleted")).toHaveText(/^100% - .+/);
    await expect(dialog.locator("#detailsCreated")).toContainText(String(new Date().getFullYear()));
});

test("reorders cards and subtasks by dragging", async ({ page, isMobile }) => {
    test.skip(isMobile, "HTML5 drag and drop is desktop only");
    await createTask(page, "First");
    await createTask(page, "Second", ["A", "B"]);
    const titles = column(page, "open").locator(".card-title");
    await expect(titles).toHaveText(["First", "Second"]);

    await page.locator(".card", { hasText: "Second" }).dragTo(page.locator(".card", { hasText: "First" }), {
        targetPosition: { x: 20, y: 5 }
    });
    await expect(titles).toHaveText(["Second", "First"]);
    await page.reload();
    await expect(titles).toHaveText(["Second", "First"]);

    await page.locator(".card", { hasText: "Second" }).dblclick();
    const list = page.getByRole("dialog", { name: "Task details" }).getByRole("list", { name: "Subtasks" });
    await list.locator("li", { hasText: "B" }).dragTo(list.locator("li", { hasText: "A" }), {
        targetPosition: { x: 20, y: 3 }
    });
    await expect(list.locator("li")).toHaveText([/B/, /A/]);
});
