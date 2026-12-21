import { describe, expect, it } from "vitest";
import { matchesSearch, visibleTasks } from "../../src/filters.js";

/** @typedef {import("../../src/model.js").Task} Task */

/**
 * @param {Partial<Task>} fields
 * @returns {Task}
 */
function task(fields) {
    return {
        id: "t",
        title: "Task",
        description: "",
        status: "open",
        done: false,
        sprintId: null,
        createdAt: 0,
        completedAt: null,
        subtasks: [],
        ...fields
    };
}

const tasks = [
    task({ id: "a", title: "beta", createdAt: 1, sprintId: "s1", done: true }),
    task({ id: "b", title: "Alpha", createdAt: 3, description: "Release notes" }),
    task({
        id: "c",
        title: "gamma",
        createdAt: 2,
        sprintId: "s2",
        subtasks: [
            { id: "x", title: "Deploy", done: true },
            { id: "y", title: "Verify", done: false }
        ]
    })
];

/**
 * @param {Task[]} list
 */
const ids = list => list.map(item => item.id).join("");

describe("matchesSearch", () => {
    it("matches everything for a blank query", () => {
        expect(tasks.every(item => matchesSearch(item, "  "))).toBe(true);
    });

    it("matches title, description and subtasks case-insensitively", () => {
        expect(matchesSearch(tasks[1], "ALPHA")).toBe(true);
        expect(matchesSearch(tasks[1], "release")).toBe(true);
        expect(matchesSearch(tasks[2], "deploy")).toBe(true);
        expect(matchesSearch(tasks[0], "deploy")).toBe(false);
    });
});

describe("visibleTasks", () => {
    it("shows the tasks of one sprint that match the search, keeping manual order", () => {
        expect(ids(visibleTasks(tasks, { search: "", sprintId: "s1" }))).toBe("a");
        expect(ids(visibleTasks(tasks, { search: "", sprintId: null }))).toBe("b");
        expect(ids(visibleTasks(tasks, { search: "deploy", sprintId: "s2" }))).toBe("c");
        expect(visibleTasks(tasks, { search: "zzz", sprintId: "s2" })).toEqual([]);
    });
});
