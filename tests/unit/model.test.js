import { describe, expect, it } from "vitest";
import {
    addSubtask,
    assignSprint,
    countCompleted,
    createTask,
    duplicateTask,
    generateId,
    getProgress,
    groupByStatus,
    isStatus,
    moveItem,
    moveSubtask,
    moveTask,
    overallProgress,
    removeSubtask,
    renameSubtask,
    renameTask,
    setDescription,
    setTaskDone,
    syncStatus,
    toggleSubtask
} from "../../src/model.js";

/** @typedef {import("../../src/model.js").Task} Task */

/** @returns {() => string} */
function sequentialIds() {
    let next = 0;
    return () => `id-${++next}`;
}

/**
 * @param {boolean[]} subtaskStates
 * @param {Partial<Task>} [overrides]
 * @returns {Task}
 */
function taskWith(subtaskStates, overrides = {}) {
    return {
        id: "t",
        title: "Task",
        description: "",
        status: "open",
        done: false,
        sprintId: null,
        createdAt: 1000,
        completedAt: null,
        subtasks: subtaskStates.map((done, index) => ({ id: `s${index}`, title: `Sub ${index}`, done })),
        ...overrides
    };
}

describe("generateId", () => {
    it("returns unique non-empty strings", () => {
        const ids = new Set(Array.from({ length: 100 }, generateId));
        expect(ids.size).toBe(100);
    });
});

describe("isStatus", () => {
    it("accepts only known statuses", () => {
        expect(isStatus("progress")).toBe(true);
        expect(isStatus("archived")).toBe(false);
        expect(isStatus(1)).toBe(false);
    });
});

describe("createTask", () => {
    it("creates an open task with pending subtasks", () => {
        const task = createTask(
            { title: "Write tests", subtasks: ["Unit", "E2E"], description: "Cover the model", sprintId: "sp" },
            sequentialIds(),
            5000
        );
        expect(task).toEqual({
            id: "id-1",
            title: "Write tests",
            description: "Cover the model",
            status: "open",
            done: false,
            sprintId: "sp",
            createdAt: 5000,
            completedAt: null,
            subtasks: [
                { id: "id-2", title: "Unit", done: false },
                { id: "id-3", title: "E2E", done: false }
            ]
        });
    });

    it("defaults to no subtasks, no description and no sprint", () => {
        const task = createTask({ title: "Solo" });
        expect(task.subtasks).toEqual([]);
        expect(task.description).toBe("");
        expect(task.sprintId).toBeNull();
        expect(typeof task.createdAt).toBe("number");
    });
});

describe("duplicateTask", () => {
    it("copies a task with new ids", () => {
        const original = taskWith([true, false], { status: "progress", description: "Notes", sprintId: "sp" });
        const copy = duplicateTask(original, sequentialIds(), 9000);
        expect(copy).toMatchObject({
            id: "id-1",
            title: "Task (copy)",
            description: "Notes",
            status: "progress",
            sprintId: "sp",
            createdAt: 9000,
            completedAt: null
        });
        expect(copy.subtasks).toEqual([
            { id: "id-2", title: "Sub 0", done: true },
            { id: "id-3", title: "Sub 1", done: false }
        ]);
        expect(copy.subtasks[0]).not.toBe(original.subtasks[0]);
    });

    it("marks a copy of a done task as completed now", () => {
        const copy = duplicateTask(taskWith([], { status: "done", done: true, completedAt: 1 }), undefined, 7000);
        expect(copy.completedAt).toBe(7000);
    });
});

describe("getProgress", () => {
    it("uses the done flag when there are no subtasks", () => {
        expect(getProgress(taskWith([]))).toBe(0);
        expect(getProgress(taskWith([], { done: true }))).toBe(100);
    });

    it("uses the share of completed subtasks", () => {
        expect(getProgress(taskWith([true, false, false]))).toBe(33);
        expect(getProgress(taskWith([true, true, false]))).toBe(67);
        expect(getProgress(taskWith([true, true]))).toBe(100);
    });

    it("counts completed subtasks", () => {
        expect(countCompleted(taskWith([true, false, true]))).toBe(2);
    });
});

describe("syncStatus", () => {
    it("moves an open task to progress once work starts", () => {
        expect(syncStatus(taskWith([true, false])).status).toBe("progress");
    });

    it("moves a task to done when every subtask is complete", () => {
        const task = syncStatus(taskWith([true, true], { status: "progress" }));
        expect(task.status).toBe("done");
        expect(task.done).toBe(true);
    });

    it("leaves done when progress drops", () => {
        expect(syncStatus(taskWith([true, false], { status: "done", done: true })).status).toBe("progress");
        expect(syncStatus(taskWith([false, false], { status: "done", done: true })).status).toBe("open");
    });

    it("keeps a manually started task in progress at zero percent", () => {
        expect(syncStatus(taskWith([false], { status: "progress" })).status).toBe("progress");
    });
});

describe("moveTask", () => {
    it("completes everything when moved to done", () => {
        const task = moveTask(taskWith([false, true]), "done");
        expect(task.status).toBe("done");
        expect(task.done).toBe(true);
        expect(task.subtasks.every(subtask => subtask.done)).toBe(true);
    });

    it("reopens subtasks when moved out of done so the task does not snap back", () => {
        const task = moveTask(taskWith([true, true], { status: "done", done: true }), "open");
        expect(task.status).toBe("open");
        expect(task.done).toBe(false);
        expect(getProgress(task)).toBe(0);
        expect(syncStatus(task).status).toBe("open");
    });

    it("clears the done flag of a task without subtasks moved out of done", () => {
        const task = moveTask(taskWith([], { status: "done", done: true }), "progress");
        expect(task.done).toBe(false);
        expect(task.status).toBe("progress");
    });

    it("keeps subtask state when moving between open and progress", () => {
        const task = moveTask(taskWith([true, false]), "progress");
        expect(task.subtasks.map(subtask => subtask.done)).toEqual([true, false]);
    });

    it("ignores unknown and unchanged statuses", () => {
        const task = taskWith([false]);
        expect(moveTask(task, "archived").status).toBe("open");
        expect(moveTask(task, "open").status).toBe("open");
    });
});

describe("completedAt", () => {
    it("is set when a task reaches done and cleared when it leaves", () => {
        const task = taskWith([false]);
        toggleSubtask(task, "s0", true);
        expect(task.completedAt).toEqual(expect.any(Number));
        moveTask(task, "progress", 2000);
        expect(task.completedAt).toBeNull();
        moveTask(task, "done", 3000);
        expect(task.completedAt).toBe(3000);
    });

    it("keeps the original completion time when a done task stays done", () => {
        const task = taskWith([true, true], { status: "done", done: true, completedAt: 1500 });
        syncStatus(task, 4000);
        expect(task.completedAt).toBe(1500);
    });
});

describe("setTaskDone", () => {
    it("toggles a task without subtasks between open and done", () => {
        const task = taskWith([]);
        expect(setTaskDone(task, true).status).toBe("done");
        expect(setTaskDone(task, false).status).toBe("open");
    });
});

describe("renameTask", () => {
    it("trims the new title", () => {
        expect(renameTask(taskWith([]), "  New name  ").title).toBe("New name");
    });

    it("keeps the old title when the new one is blank", () => {
        expect(renameTask(taskWith([]), "   ").title).toBe("Task");
    });
});

describe("setDescription and assignSprint", () => {
    it("update the task", () => {
        const task = assignSprint(setDescription(taskWith([]), "Details"), "sp");
        expect(task.description).toBe("Details");
        expect(task.sprintId).toBe("sp");
        expect(assignSprint(task, null).sprintId).toBeNull();
    });
});

describe("addSubtask", () => {
    it("adds a trimmed pending subtask", () => {
        const task = addSubtask(taskWith([]), "  Step  ", () => "new");
        expect(task.subtasks).toEqual([{ id: "new", title: "Step", done: false }]);
    });

    it("ignores blank titles", () => {
        expect(addSubtask(taskWith([]), "  ").subtasks).toHaveLength(0);
    });

    it("reopens a done task and clears its done flag", () => {
        const task = addSubtask(taskWith([], { status: "done", done: true }), "More work");
        expect(task.status).toBe("open");
        expect(task.done).toBe(false);
    });
});

describe("toggleSubtask", () => {
    it("updates the subtask and the task status", () => {
        const task = toggleSubtask(taskWith([false, true]), "s0", true);
        expect(task.status).toBe("done");
        expect(toggleSubtask(task, "s1", false).status).toBe("progress");
    });

    it("ignores unknown subtask ids", () => {
        expect(toggleSubtask(taskWith([false]), "missing", true).subtasks[0].done).toBe(false);
    });
});

describe("renameSubtask", () => {
    it("trims the new name", () => {
        expect(renameSubtask(taskWith([false]), "s0", "  Renamed ").subtasks[0].title).toBe("Renamed");
    });

    it("ignores blank names and unknown ids", () => {
        const task = taskWith([false]);
        renameSubtask(task, "s0", "  ");
        renameSubtask(task, "missing", "Other");
        expect(task.subtasks[0].title).toBe("Sub 0");
    });
});

describe("moveSubtask", () => {
    it("moves a subtask before another one", () => {
        const task = moveSubtask(taskWith([false, false, false]), "s2", "s0");
        expect(task.subtasks.map(subtask => subtask.id)).toEqual(["s2", "s0", "s1"]);
    });

    it("moves a subtask to the end", () => {
        const task = moveSubtask(taskWith([false, false, false]), "s0", null);
        expect(task.subtasks.map(subtask => subtask.id)).toEqual(["s1", "s2", "s0"]);
    });
});

describe("moveItem", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }];

    /**
     * @param {{ id: string }[]} list
     */
    const ids = list => list.map(item => item.id).join("");

    it("inserts the item before the target", () => {
        expect(ids(moveItem(items, "c", "a"))).toBe("cab");
        expect(ids(moveItem(items, "a", "c"))).toBe("bac");
    });

    it("appends when the target is missing or null", () => {
        expect(ids(moveItem(items, "a", null))).toBe("bca");
        expect(ids(moveItem(items, "a", "missing"))).toBe("bca");
    });

    it("returns the list unchanged for unknown items or self targets", () => {
        expect(moveItem(items, "missing", "a")).toBe(items);
        expect(moveItem(items, "b", "b")).toBe(items);
    });
});

describe("removeSubtask", () => {
    it("recalculates progress after removal", () => {
        const task = removeSubtask(taskWith([true, false], { status: "progress" }), "s1");
        expect(task.status).toBe("done");
    });

    it("keeps a done task done when its last subtask is removed", () => {
        const task = removeSubtask(taskWith([true], { status: "done", done: true }), "s0");
        expect(task.done).toBe(true);
        expect(task.status).toBe("done");
    });

    it("keeps an unfinished task unfinished when its last subtask is removed", () => {
        const task = removeSubtask(taskWith([false], { status: "progress" }), "s0");
        expect(task.done).toBe(false);
        expect(task.status).toBe("progress");
    });
});

describe("overallProgress", () => {
    it("is zero for an empty board", () => {
        expect(overallProgress([])).toBe(0);
    });

    it("averages task progress", () => {
        expect(overallProgress([taskWith([true, false]), taskWith([], { done: true, status: "done" })])).toBe(75);
    });
});

describe("groupByStatus", () => {
    it("splits tasks into columns", () => {
        const tasks = [taskWith([]), taskWith([], { id: "d", status: "done", done: true })];
        const columns = groupByStatus(tasks);
        expect(columns.open).toHaveLength(1);
        expect(columns.progress).toHaveLength(0);
        expect(columns.done[0].id).toBe("d");
    });
});
