import { expect, test } from "@playwright/test";
import { chooseFromSprintMenu, createSprint, createTask, daysFromToday, seedData, typedDate } from "./helpers.js";

test("requires a sprint before tasks can be added", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "New task" })).toBeDisabled();
    await expect(page.locator("#sprintSwitcher")).toBeHidden();

    await page.locator("#firstSprintBtn").click();
    const dialog = page.getByRole("dialog", { name: "Sprints" });
    await expect(dialog.getByLabel("Name")).toHaveValue("Sprint 1");
    await dialog.getByRole("button", { name: "Add sprint" }).click();

    await expect(page.locator("#firstSprintBtn")).toBeHidden();
    await expect(page.locator("#sprintPickerBtn")).toHaveText("Sprint 1");
    await expect(page.getByRole("button", { name: "New sprint" })).toBeVisible();
    await expect(page.getByRole("button", { name: "New task" })).toBeEnabled();
    await expect(page.locator("#sprintCountdown")).toHaveText("13 days left");
});

test("uses day, month and year for sprint dates", async ({ page }) => {
    await page.goto("/");
    await page.locator("#firstSprintBtn").click();
    const dialog = page.getByRole("dialog", { name: "Sprints" });
    await expect(dialog.getByLabel("Start date", { exact: true })).toHaveValue(typedDate(daysFromToday(0)));
    await expect(dialog.getByLabel("End date", { exact: true })).toHaveValue(typedDate(daysFromToday(13)));

    await dialog.locator(".native-date").first().fill("2031-07-04");
    await dialog.locator(".native-date").first().dispatchEvent("change");
    await expect(dialog.getByLabel("Start date", { exact: true })).toHaveValue("04.07.2031.");

    await dialog.getByLabel("Start date", { exact: true }).fill("4.7.31");
    await dialog.getByRole("button", { name: "Add sprint" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Enter both dates as dd.mm.yyyy.");
});

test("shows the tasks of the selected sprint", async ({ page }) => {
    await page.goto("/");
    await createSprint(page, "Sprint Alpha");
    await createTask(page, "Alpha task");

    await createSprint(page, "Sprint Beta");
    await expect(page.locator("#sprintPickerBtn")).toHaveText("Sprint Beta");
    await expect(page.locator(".card")).toHaveCount(0);
    await createTask(page, "Beta task", ["Part"]);
    await expect(page.locator(".overall-label")).toContainText("Sprint progress");
    await expect(page.locator(".overall-label")).not.toContainText("Sprint Beta");

    await chooseFromSprintMenu(page, "Sprint Alpha");
    await expect(page.locator(".card")).toHaveText([/Alpha task/]);
    await page.reload();
    await expect(page.locator("#sprintPickerBtn")).toHaveText("Sprint Alpha");
    await expect(page.locator(".card")).toHaveText([/Alpha task/]);
});

test("moves a task to another sprint from its details", async ({ page }) => {
    await page.goto("/");
    await createSprint(page, "First");
    await createSprint(page, "Second");
    await createTask(page, "Traveller");

    await page.locator(".card").dblclick();
    const dialog = page.getByRole("dialog", { name: "Task details" });
    await dialog.getByLabel("Sprint").selectOption({ label: "First" });
    await page.keyboard.press("Escape");
    await expect(page.locator(".card")).toHaveCount(0);

    await chooseFromSprintMenu(page, "First");
    await expect(page.locator(".card")).toHaveText([/Traveller/]);
});

test("edits sprint dates from the date button", async ({ page }) => {
    await page.goto("/");
    await createSprint(page, "Sprint Dates", "02.03.2030.", "13.03.2030.");
    await expect(page.locator("#sprintDatesBtn")).toHaveText("2 — 13 Mar");

    await page.locator("#sprintDatesBtn").click();
    const dialog = page.getByRole("dialog", { name: "Sprints" });
    await expect(dialog.getByRole("heading", { name: "Edit Sprint Dates" })).toBeVisible();
    await dialog.getByLabel("End date", { exact: true }).fill("05.04.2030.");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("#sprintDatesBtn")).toHaveText("2 Mar — 5 Apr");
});

test("marks a sprint past its deadline as ended", async ({ page }) => {
    await page.goto("/");
    await createSprint(page, "Old sprint", "01.01.2020.", "14.01.2020.");
    await expect(page.locator("#sprintCountdown")).toContainText("Ended");
    await expect(page.locator("#sprintDatesBtn")).toHaveAttribute("data-state", "ended");
});

test("rejects a sprint that ends before it starts", async ({ page }) => {
    await page.goto("/");
    await page.locator("#firstSprintBtn").click();
    const dialog = page.getByRole("dialog", { name: "Sprints" });
    await dialog.getByLabel("Start date", { exact: true }).fill("10.05.2030.");
    await dialog.getByLabel("End date", { exact: true }).fill("01.05.2030.");
    await dialog.getByRole("button", { name: "Add sprint" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("End date cannot be before the start date.");
});

test("deletes a sprint together with its tasks", async ({ page }) => {
    await page.goto("/");
    await createSprint(page, "Keep");
    await createTask(page, "Kept task");
    await createSprint(page, "Remove");
    await createTask(page, "Removed task");

    await chooseFromSprintMenu(page, "Manage sprints…");
    const dialog = page.getByRole("dialog", { name: "Sprints" });
    await dialog.getByRole("button", { name: "Delete sprint Remove" }).click();
    const confirmDialog = page.getByRole("alertdialog", { name: "Delete sprint" });
    await expect(confirmDialog).toContainText('"Remove" and its 1 task will be permanently deleted.');
    await confirmDialog.getByRole("button", { name: "Delete" }).click();
    await expect(confirmDialog).toBeHidden();
    await expect(dialog.getByRole("listitem")).toHaveCount(1);
    await page.keyboard.press("Escape");

    await expect(page.locator("#sprintPickerBtn")).toHaveText("Keep");
    await expect(page.locator(".card")).toHaveText([/Kept task/]);
});

test("returns to the board after deleting the last sprint", async ({ page }) => {
    await page.goto("/");
    await createSprint(page, "Only");
    await chooseFromSprintMenu(page, "Manage sprints…");
    const dialog = page.getByRole("dialog", { name: "Sprints" });
    await dialog.getByRole("button", { name: "Delete sprint Only" }).click();
    await page.getByRole("alertdialog", { name: "Delete sprint" }).getByRole("button", { name: "Delete" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator("#firstSprintBtn")).toBeFocused();
    await page.reload();
    await expect(page.locator("#firstSprintBtn")).toBeVisible();
});

test("moves tasks without a sprint into the first sprint", async ({ page }) => {
    await seedData(page, {
        version: 1,
        tasks: [{ id: "old", title: "Old task", status: "open", done: false, subtasks: [] }]
    });
    await page.goto("/");
    await expect(page.locator(".card")).toHaveText([/Old task/]);
    await expect(page.getByRole("button", { name: "New task" })).toBeDisabled();

    await createSprint(page, "Sprint 1", typedDate(daysFromToday(0)), typedDate(daysFromToday(6)));
    await expect(page.locator(".card")).toHaveText([/Old task/]);
    await page.locator(".card").dblclick();
    await expect(page.getByRole("dialog", { name: "Task details" }).getByLabel("Sprint")).toHaveValue(/.+/);
});

test("chooses the sprint right after the task name", async ({ page }) => {
    await page.goto("/");
    await createSprint(page, "Current");
    await createSprint(page, "Next");

    await page.getByRole("button", { name: "New task" }).click();
    const dialog = page.getByRole("dialog", { name: "New task" });
    const fields = await dialog
        .locator("input, select, textarea")
        .evaluateAll(elements => elements.map(element => element.id));
    expect(fields.indexOf("taskSprintInput")).toBe(fields.indexOf("taskTitleInput") + 1);
    await expect(dialog.getByLabel("Sprint")).toHaveValue(/.+/);

    await dialog.getByLabel("Task name").fill("Planned for current");
    await dialog.getByLabel("Sprint").selectOption({ label: "Current" });
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(page.locator(".card")).toHaveCount(0);

    await chooseFromSprintMenu(page, "Current");
    await expect(page.locator(".card")).toHaveText([/Planned for current/]);
});

test("lists sprint dates, tasks, progress and time left", async ({ page }) => {
    await page.goto("/");
    await createSprint(page, "Overview", typedDate(daysFromToday(-1)), typedDate(daysFromToday(4)));
    await createTask(page, "First", ["One", "Two"]);
    await page.locator(".card").dblclick();
    await page.getByRole("dialog", { name: "Task details" }).getByLabel("One", { exact: true }).check();
    await page.keyboard.press("Escape");
    const range = await page.locator("#sprintDatesLabel").innerText();
    await page.locator("#sprintDatesBtn").click();
    const item = page.locator("#sprintList li");
    await expect(item.locator(".sprint-dates")).toHaveText(range);
    await expect(item.locator("dd")).toHaveText(["1", "50%"]);
    await expect(item.locator(".sprint-countdown")).toHaveText("4 days left");
    await expect(item.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
});

test("shows the days left next to the sprint", async ({ page }) => {
    await page.goto("/");
    await createSprint(page, "Countdown", typedDate(daysFromToday(0)), typedDate(daysFromToday(7)));
    await expect(page.locator("#sprintCountdown")).toHaveText("7 days left");
    await expect(page.locator("#sprintCountdown .flag")).toBeVisible();
});
