import { expect } from "@playwright/test";

/** @typedef {import("@playwright/test").Page} Page */

/**
 * @param {Date} date
 * @returns {string}
 */
export function dateKey(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * @param {number} offset
 * @returns {string}
 */
export function daysFromToday(offset) {
    const today = new Date();
    return dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset));
}

/**
 * @param {string} key
 * @returns {string}
 */
export function typedDate(key) {
    const [year, month, day] = key.split("-");
    return `${day}.${month}.${year}.`;
}

/**
 * @param {Page} page
 * @param {unknown} data
 */
export async function seedData(page, data) {
    await page.addInitScript(value => {
        if (localStorage.getItem("itrack.tasks") === null) {
            localStorage.setItem("itrack.tasks", value);
        }
    }, JSON.stringify(data));
}

/**
 * @param {Page} page
 * @param {string} status
 */
export function column(page, status) {
    return page.locator(`[data-drop="${status}"]`);
}

/**
 * @param {Page} page
 * @param {string} title
 * @param {string[]} [subtasks]
 */
export async function createTask(page, title, subtasks = []) {
    await page.getByRole("button", { name: "New task" }).click();
    const dialog = page.getByRole("dialog", { name: "New task" });
    await dialog.getByLabel("Task name").fill(title);
    for (const subtask of subtasks) {
        await dialog.getByPlaceholder("Subtask name").fill(subtask);
        await dialog.getByRole("button", { name: "Add", exact: true }).click();
    }
    await dialog.getByRole("button", { name: "Create" }).click();
    await expect(dialog).toBeHidden();
}

/**
 * @param {Page} page
 * @param {string} name
 * @param {string} [startDate]
 * @param {string} [endDate]
 */
export async function createSprint(page, name, startDate, endDate) {
    const first = page.locator("#firstSprintBtn");
    await ((await first.isVisible()) ? first : page.getByRole("button", { name: "New sprint" })).click();
    const dialog = page.getByRole("dialog", { name: "Sprints" });
    await dialog.getByLabel("Name").fill(name);
    if (startDate && endDate) {
        await dialog.getByLabel("Start date", { exact: true }).fill(startDate);
        await dialog.getByLabel("End date", { exact: true }).fill(endDate);
    }
    await dialog.getByRole("button", { name: "Add sprint" }).click();
    await expect(dialog).toBeHidden();
}

/**
 * @param {Page} page
 * @param {string} item
 */
export async function chooseFromSprintMenu(page, item) {
    await page.locator("#sprintPickerBtn").click();
    await page.getByRole("menu", { name: "Sprints" }).getByText(item, { exact: true }).click();
}
