import { describe, expect, it } from "vitest";
import {
    LEGACY_STORAGE_KEY,
    PREFERENCES_KEY,
    STORAGE_KEY,
    STORAGE_VERSION,
    isValidSprint,
    loadData,
    loadPreferences,
    normalizeTask,
    saveData,
    savePreferences
} from "../../src/storage.js";

/** @typedef {import("../../src/model.js").Task} Task */
/** @typedef {import("../../src/sprints.js").Sprint} Sprint */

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

/**
 * @param {ReturnType<typeof memoryStorage>} storage
 * @param {string} key
 * @returns {any}
 */
function readJson(storage, key) {
    return JSON.parse(storage.getItem(key) ?? "null");
}

const NOW = 50_000;

/** @type {Sprint} */
const validSprint = { id: "sp", name: "Sprint 1", startDate: "2026-12-21", endDate: "2027-01-03" };

/** @type {Task} */
const validTask = {
    id: "a",
    title: "Task",
    description: "Notes",
    status: "open",
    done: false,
    sprintId: "sp",
    createdAt: 1000,
    completedAt: null,
    subtasks: [{ id: "b", title: "Sub", done: true }]
};

const legacyTask = {
    id: "a",
    title: "Task",
    status: "done",
    done: true,
    subtasks: [{ id: "b", title: "Sub", done: true }]
};

describe("normalizeTask", () => {
    it("keeps a complete task unchanged", () => {
        expect(normalizeTask(validTask, NOW)).toEqual(validTask);
    });

    it("fills fields missing from older versions", () => {
        expect(normalizeTask(legacyTask, NOW)).toEqual({
            ...legacyTask,
            description: "",
            sprintId: null,
            createdAt: NOW,
            completedAt: NOW
        });
    });

    it("keeps the stored completion time of done tasks", () => {
        const done = { ...validTask, status: "done", done: true, completedAt: 2000 };
        expect(normalizeTask(done, NOW)?.completedAt).toBe(2000);
    });

    it("drops completion time from tasks that are not done", () => {
        expect(normalizeTask({ ...validTask, completedAt: 5 }, NOW)?.completedAt).toBeNull();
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
        expect(normalizeTask(task, NOW)).toBeNull();
    });
});

describe("isValidSprint", () => {
    it("accepts a sprint with real dates", () => {
        expect(isValidSprint(validSprint)).toBe(true);
    });

    it.each([
        null,
        { ...validSprint, name: 3 },
        { ...validSprint, startDate: "2026-13-01" },
        { ...validSprint, endDate: 5 }
    ])("rejects %j", sprint => {
        expect(isValidSprint(sprint)).toBe(false);
    });
});

describe("saveData and loadData", () => {
    it("round trips tasks and sprints with a version", () => {
        const storage = memoryStorage();
        saveData({ tasks: [validTask], sprints: [validSprint] }, storage);
        expect(readJson(storage, STORAGE_KEY).version).toBe(STORAGE_VERSION);
        expect(loadData(storage, NOW)).toEqual({ tasks: [validTask], sprints: [validSprint] });
    });

    it("returns empty data when nothing is stored", () => {
        expect(loadData(memoryStorage(), NOW)).toEqual({ tasks: [], sprints: [] });
    });

    it("returns empty data for corrupt JSON", () => {
        expect(loadData(memoryStorage({ [STORAGE_KEY]: "{not json" }), NOW)).toEqual({ tasks: [], sprints: [] });
    });

    it("ignores data saved with an unknown version", () => {
        const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 99, tasks: [validTask] }) });
        expect(loadData(storage, NOW).tasks).toEqual([]);
    });

    it("drops invalid entries and links to missing sprints", () => {
        const storage = memoryStorage({
            [STORAGE_KEY]: JSON.stringify({
                version: STORAGE_VERSION,
                tasks: [validTask, { id: "broken" }, { ...validTask, id: "c", sprintId: "gone" }],
                sprints: [validSprint, { id: "bad" }]
            })
        });
        const data = loadData(storage, NOW);
        expect(data.sprints).toEqual([validSprint]);
        expect(data.tasks.map(task => [task.id, task.sprintId])).toEqual([
            ["a", "sp"],
            ["c", null]
        ]);
    });

    it("treats a missing sprint list as empty", () => {
        const storage = memoryStorage({
            [STORAGE_KEY]: JSON.stringify({ version: STORAGE_VERSION, tasks: [validTask] })
        });
        expect(loadData(storage, NOW)).toEqual({ tasks: [{ ...validTask, sprintId: null }], sprints: [] });
    });

    it("migrates version 1 data", () => {
        const storage = memoryStorage({ [STORAGE_KEY]: JSON.stringify({ version: 1, tasks: [legacyTask] }) });
        const data = loadData(storage, NOW);
        expect(data.tasks[0]).toMatchObject({ id: "a", description: "", sprintId: null, createdAt: NOW });
        expect(readJson(storage, STORAGE_KEY).version).toBe(STORAGE_VERSION);
    });

    it("migrates tasks saved under the legacy key", () => {
        const storage = memoryStorage({ [LEGACY_STORAGE_KEY]: JSON.stringify([legacyTask, 42]) });
        expect(loadData(storage, NOW).tasks.map(task => task.id)).toEqual(["a"]);
        expect(storage.has(LEGACY_STORAGE_KEY)).toBe(false);
        expect(readJson(storage, STORAGE_KEY).tasks).toHaveLength(1);
    });
});

describe("preferences", () => {
    it("default to no selected sprint", () => {
        expect(loadPreferences(memoryStorage())).toEqual({ sprintId: null });
    });

    it("round trip", () => {
        const storage = memoryStorage();
        savePreferences({ sprintId: "sp" }, storage);
        expect(readJson(storage, PREFERENCES_KEY)).toEqual({ sprintId: "sp" });
        expect(loadPreferences(storage)).toEqual({ sprintId: "sp" });
    });

    it("fall back to defaults for invalid values", () => {
        const storage = memoryStorage({ [PREFERENCES_KEY]: JSON.stringify({ sprintId: 4 }) });
        expect(loadPreferences(storage)).toEqual({ sprintId: null });
    });
});
