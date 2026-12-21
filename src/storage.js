import { isStatus } from "./model.js";
import { isDateKey } from "./sprints.js";

/** @typedef {import("./model.js").Task} Task */
/** @typedef {import("./model.js").Subtask} Subtask */
/** @typedef {import("./sprints.js").Sprint} Sprint */
/** @typedef {Pick<Storage, "getItem" | "setItem" | "removeItem">} TaskStorage */

/**
 * @typedef {object} BoardData
 * @property {Task[]} tasks
 * @property {Sprint[]} sprints
 */

/**
 * @typedef {object} Preferences
 * @property {string | null} sprintId
 */

export const STORAGE_KEY = "itrack.tasks";
export const LEGACY_STORAGE_KEY = "projectBoardTasks";
export const PREFERENCES_KEY = "itrack.preferences";
export const STORAGE_VERSION = 2;

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
    return value !== null && typeof value === "object";
}

/**
 * @param {unknown} value
 * @returns {value is number}
 */
function isTimestamp(value) {
    return typeof value === "number" && Number.isFinite(value);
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
 * @param {unknown} sprint
 * @returns {sprint is Sprint}
 */
export function isValidSprint(sprint) {
    return (
        isRecord(sprint) &&
        typeof sprint.id === "string" &&
        typeof sprint.name === "string" &&
        typeof sprint.startDate === "string" &&
        typeof sprint.endDate === "string" &&
        isDateKey(sprint.startDate) &&
        isDateKey(sprint.endDate)
    );
}

/**
 * @param {unknown} value
 * @param {number} now
 * @returns {Task | null}
 */
export function normalizeTask(value, now = Date.now()) {
    if (
        !isRecord(value) ||
        typeof value.id !== "string" ||
        typeof value.title !== "string" ||
        !isStatus(value.status) ||
        typeof value.done !== "boolean" ||
        !Array.isArray(value.subtasks) ||
        !value.subtasks.every(isValidSubtask)
    ) {
        return null;
    }
    const createdAt = isTimestamp(value.createdAt) ? value.createdAt : now;
    let completedAt = null;
    if (value.status === "done") {
        completedAt = isTimestamp(value.completedAt) ? value.completedAt : createdAt;
    }
    return {
        id: value.id,
        title: value.title,
        description: typeof value.description === "string" ? value.description : "",
        status: value.status,
        done: value.done,
        sprintId: typeof value.sprintId === "string" ? value.sprintId : null,
        createdAt,
        completedAt,
        subtasks: value.subtasks.map(subtask => ({ id: subtask.id, title: subtask.title, done: subtask.done }))
    };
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
 * @param {unknown[]} rawTasks
 * @param {unknown[]} rawSprints
 * @param {number} now
 * @returns {BoardData}
 */
function normalizeData(rawTasks, rawSprints, now) {
    const sprints = rawSprints.filter(isValidSprint);
    const sprintIds = new Set(sprints.map(sprint => sprint.id));
    const tasks = rawTasks
        .map(task => normalizeTask(task, now))
        .filter(/** @returns {task is Task} */ task => task !== null)
        .map(task => (task.sprintId && !sprintIds.has(task.sprintId) ? { ...task, sprintId: null } : task));
    return { tasks, sprints };
}

/**
 * @param {TaskStorage} [storage]
 * @param {number} [now]
 * @returns {BoardData}
 */
export function loadData(storage = globalThis.localStorage, now = Date.now()) {
    const current = parse(storage.getItem(STORAGE_KEY));
    if (isRecord(current) && Array.isArray(current.tasks)) {
        if (current.version === STORAGE_VERSION) {
            return normalizeData(current.tasks, Array.isArray(current.sprints) ? current.sprints : [], now);
        }
        if (current.version === 1) {
            const data = normalizeData(current.tasks, [], now);
            saveData(data, storage);
            return data;
        }
    }
    const legacy = parse(storage.getItem(LEGACY_STORAGE_KEY));
    if (Array.isArray(legacy)) {
        const data = normalizeData(legacy, [], now);
        saveData(data, storage);
        storage.removeItem(LEGACY_STORAGE_KEY);
        return data;
    }
    return { tasks: [], sprints: [] };
}

/**
 * @param {BoardData} data
 * @param {TaskStorage} [storage]
 */
export function saveData(data, storage = globalThis.localStorage) {
    storage.setItem(
        STORAGE_KEY,
        JSON.stringify({ version: STORAGE_VERSION, tasks: data.tasks, sprints: data.sprints })
    );
}

/**
 * @param {TaskStorage} [storage]
 * @returns {Preferences}
 */
export function loadPreferences(storage = globalThis.localStorage) {
    const stored = parse(storage.getItem(PREFERENCES_KEY));
    return {
        sprintId: isRecord(stored) && typeof stored.sprintId === "string" ? stored.sprintId : null
    };
}

/**
 * @param {Preferences} preferences
 * @param {TaskStorage} [storage]
 */
export function savePreferences(preferences, storage = globalThis.localStorage) {
    storage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
}
