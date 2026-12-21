import { describe, expect, it } from "vitest";
import {
    LEGACY_STORAGE_KEY,
    STORAGE_KEY,
    STORAGE_VERSION,
    isValidTask,
    loadTasks,
    saveTasks
} from "../../src/storage.js";

/** @typedef {import("../../src/model.js").Task} Task */

/**
 * @param {Record<string, string>} [initial]
 */
function memoryStorage(initial = {}) {
    const data = new Map(Object.entries(initial));
    return {
        /** @param {string} key */
        getItem: key => data.get(key) ?? null,
        /**
         * @param {string} key
         * @param {string} value
         */
        setItem: (key, value) => {
            data.set(key, value);
        },
        /** @param {string} key */
        removeItem: key => {
            data.delete(key);
        },
        /** @param {string} key */
        has: key => data.has(key)
    };
}

/** @type {Task} */
const validTask = {
    id: "a",
    title: "Task",
    status: "open",
    done: false,
    subtasks: [{ id: "b", title: "Sub", done: true }]
};

describe("isValidTask", () => {
    it("accepts a well formed task", () => {
        expect(isValidTask(validTask)).toBe(true);
    });

    it.each([
        null,
        "task",
        { ...validTask, id: 1 },
        { ...validTask, status: "archived" },
        { ...validTask, done: "no" },
        { ...validTask, subtasks: null },
        { ...validTask, subtasks: [{ id: "b", title: "Sub" }] },
        { ...validTask, subtasks: [null] }
    ])("rejects %j", task => {
        expect(isValidTask(task)).toBe(false);
    });
});

describe("saveTasks and loadTasks", () => {
    it("round trips tasks with a version", () => {
        const storage = memoryStorage();
        saveTasks([validTask], storage);
        expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? "null").version).toBe(STORAGE_VERSION);
        expect(loadTasks(storage)).toEqual([validTask]);
    });

    it("returns an empty list when nothing is stored", () => {
        expect(loadTasks(memoryStorage())).toEqual([]);
    });

    it("returns an empty list for corrupt data", () => {
        expect(loadTasks(memoryStorage({ [STORAGE_KEY]: "{not json" }))).toEqual([]);
    });

    it("ignores data saved with an unknown version", () => {
        const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 99, tasks: [validTask] }) });
        expect(loadTasks(storage)).toEqual([]);
    });

    it("drops invalid tasks", () => {
        const storage = memoryStorage({
            [STORAGE_KEY]: JSON.stringify({ version: STORAGE_VERSION, tasks: [validTask, { id: "broken" }] })
        });
        expect(loadTasks(storage)).toEqual([validTask]);
    });

    it("migrates tasks saved under the legacy key", () => {
        const storage = memoryStorage({ [LEGACY_STORAGE_KEY]: JSON.stringify([validTask, 42]) });
        expect(loadTasks(storage)).toEqual([validTask]);
        expect(storage.has(LEGACY_STORAGE_KEY)).toBe(false);
        expect(JSON.parse(storage.getItem(STORAGE_KEY) ?? "null").tasks).toEqual([validTask]);
    });
});
