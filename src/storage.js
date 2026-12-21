import { isStatus } from "./model.js";

/** @typedef {import("./model.js").Task} Task */
/** @typedef {import("./model.js").Subtask} Subtask */
/** @typedef {Pick<Storage, "getItem" | "setItem" | "removeItem">} TaskStorage */

export const STORAGE_KEY = "itrack.tasks";
export const LEGACY_STORAGE_KEY = "projectBoardTasks";
export const STORAGE_VERSION = 1;

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
    return value !== null && typeof value === "object";
}

/**
 * @param {unknown} subtask
 * @returns {subtask is Subtask}
 */
function isValidSubtask(subtask) {
    return (
        isRecord(subtask) &&
        typeof subtask.id === "string" &&
        typeof subtask.title === "string" &&
        typeof subtask.done === "boolean"
    );
}

/**
 * @param {unknown} task
 * @returns {task is Task}
 */
export function isValidTask(task) {
    return (
        isRecord(task) &&
        typeof task.id === "string" &&
        typeof task.title === "string" &&
        isStatus(task.status) &&
        typeof task.done === "boolean" &&
        Array.isArray(task.subtasks) &&
        task.subtasks.every(isValidSubtask)
    );
}

/**
 * @param {string | null} raw
 * @returns {unknown}
 */
function parse(raw) {
    if (raw === null) {
        return null;
    }
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

/**
 * @param {TaskStorage} [storage]
 * @returns {Task[]}
 */
export function loadTasks(storage = globalThis.localStorage) {
    const current = parse(storage.getItem(STORAGE_KEY));
    if (isRecord(current) && current.version === STORAGE_VERSION && Array.isArray(current.tasks)) {
        return current.tasks.filter(isValidTask);
    }
    const legacy = parse(storage.getItem(LEGACY_STORAGE_KEY));
    if (Array.isArray(legacy)) {
        const tasks = legacy.filter(isValidTask);
        saveTasks(tasks, storage);
        storage.removeItem(LEGACY_STORAGE_KEY);
        return tasks;
    }
    return [];
}

/**
 * @param {Task[]} tasks
 * @param {TaskStorage} [storage]
 */
export function saveTasks(tasks, storage = globalThis.localStorage) {
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, tasks }));
}
