/** @typedef {"open" | "progress" | "done"} Status */

/**
 * @typedef {object} Subtask
 * @property {string} id
 * @property {string} title
 * @property {boolean} done
 */

/**
 * @typedef {object} Task
 * @property {string} id
 * @property {string} title
 * @property {string} description
 * @property {Status} status
 * @property {boolean} done
 * @property {string | null} sprintId
 * @property {number} createdAt
 * @property {number | null} completedAt
 * @property {Subtask[]} subtasks
 */

/**
 * @typedef {object} NewTaskFields
 * @property {string} title
 * @property {string[]} [subtasks]
 * @property {string} [description]
 * @property {string | null} [sprintId]
 */

/** @typedef {() => string} IdGenerator */

/** @type {readonly Status[]} */
export const STATUSES = ["open", "progress", "done"];

/** @type {Readonly<Record<Status, string>>} */
export const STATUS_LABELS = { open: "Open", progress: "In Progress", done: "Done" };

/**
 * @param {unknown} value
 * @returns {value is Status}
 */
export function isStatus(value) {
    return STATUSES.includes(/** @type {Status} */ (value));
}

/** @returns {string} */
export function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/**
 * @param {NewTaskFields} fields
 * @param {IdGenerator} [idFn]
 * @param {number} [now]
 * @returns {Task}
 */
export function createTask(fields, idFn = generateId, now = Date.now()) {
    return {
        id: idFn(),
        title: fields.title,
        description: fields.description ?? "",
        status: "open",
        done: false,
        sprintId: fields.sprintId ?? null,
        createdAt: now,
        completedAt: null,
        subtasks: (fields.subtasks ?? []).map(name => ({ id: idFn(), title: name, done: false }))
    };
}

/**
 * @param {Task} task
 * @param {IdGenerator} [idFn]
 * @param {number} [now]
 * @returns {Task}
 */
export function duplicateTask(task, idFn = generateId, now = Date.now()) {
    return {
        ...task,
        id: idFn(),
        title: `${task.title} (copy)`,
        createdAt: now,
        completedAt: task.status === "done" ? now : null,
        subtasks: task.subtasks.map(subtask => ({ ...subtask, id: idFn() }))
    };
}

/**
 * @param {Task} task
 * @returns {number}
 */
export function countCompleted(task) {
    return task.subtasks.filter(subtask => subtask.done).length;
}

/**
 * @param {Task} task
 * @returns {number}
 */
export function getProgress(task) {
    if (task.subtasks.length === 0) {
        return task.done ? 100 : 0;
    }
    return Math.round((countCompleted(task) / task.subtasks.length) * 100);
}

/**
 * @param {Task} task
 * @param {Status} status
 * @param {number} now
 */
function setStatus(task, status, now) {
    if (status === "done" && task.status !== "done") {
        task.completedAt = now;
    } else if (status !== "done") {
        task.completedAt = null;
    }
    task.status = status;
}

/**
 * @param {Task} task
 * @param {number} [now]
 * @returns {Task}
 */
export function syncStatus(task, now = Date.now()) {
    if (task.subtasks.length > 0) {
        task.done = countCompleted(task) === task.subtasks.length;
    }
    const progress = getProgress(task);
    if (progress === 100) {
        setStatus(task, "done", now);
    } else if (task.status === "done") {
        setStatus(task, progress > 0 ? "progress" : "open", now);
    } else if (progress > 0 && task.status === "open") {
        setStatus(task, "progress", now);
    }
    return task;
}

/**
 * @param {Task} task
 * @param {string} status
 * @param {number} [now]
 * @returns {Task}
 */
export function moveTask(task, status, now = Date.now()) {
    if (!isStatus(status) || task.status === status) {
        return task;
    }
    const leavingDone = task.status === "done";
    setStatus(task, status, now);
    if (status === "done") {
        task.done = true;
        task.subtasks.forEach(subtask => {
            subtask.done = true;
        });
    } else if (leavingDone) {
        task.done = false;
        task.subtasks.forEach(subtask => {
            subtask.done = false;
        });
    }
    return task;
}

/**
 * @param {Task} task
 * @param {boolean} done
 * @param {number} [now]
 * @returns {Task}
 */
export function setTaskDone(task, done, now = Date.now()) {
    task.done = done;
    return syncStatus(task, now);
}

/**
 * @param {Task} task
 * @param {string} title
 * @returns {Task}
 */
export function renameTask(task, title) {
    const trimmed = title.trim();
    if (trimmed) {
        task.title = trimmed;
    }
    return task;
}

/**
 * @param {Task} task
 * @param {string} description
 * @returns {Task}
 */
export function setDescription(task, description) {
    task.description = description;
    return task;
}

/**
 * @param {Task} task
 * @param {string | null} sprintId
 * @returns {Task}
 */
export function assignSprint(task, sprintId) {
    task.sprintId = sprintId;
    return task;
}

/**
 * @param {Task} task
 * @param {string} title
 * @param {IdGenerator} [idFn]
 * @returns {Task}
 */
export function addSubtask(task, title, idFn = generateId) {
    const trimmed = title.trim();
    if (!trimmed) {
        return task;
    }
    task.subtasks.push({ id: idFn(), title: trimmed, done: false });
    return syncStatus(task);
}

/**
 * @param {Task} task
 * @param {string} subtaskId
 * @param {string} title
 * @returns {Task}
 */
export function renameSubtask(task, subtaskId, title) {
    const subtask = task.subtasks.find(item => item.id === subtaskId);
    const trimmed = title.trim();
    if (subtask && trimmed) {
        subtask.title = trimmed;
    }
    return task;
}

/**
 * @param {Task} task
 * @param {string} subtaskId
 * @param {boolean} done
 * @returns {Task}
 */
export function toggleSubtask(task, subtaskId, done) {
    const subtask = task.subtasks.find(item => item.id === subtaskId);
    if (subtask) {
        subtask.done = done;
    }
    return syncStatus(task);
}

/**
 * @param {Task} task
 * @param {string} subtaskId
 * @param {string | null} beforeId
 * @returns {Task}
 */
export function moveSubtask(task, subtaskId, beforeId) {
    task.subtasks = moveItem(task.subtasks, subtaskId, beforeId);
    return task;
}

/**
 * @param {Task} task
 * @param {string} subtaskId
 * @returns {Task}
 */
export function removeSubtask(task, subtaskId) {
    task.subtasks = task.subtasks.filter(item => item.id !== subtaskId);
    if (task.subtasks.length === 0) {
        task.done = task.status === "done";
    }
    return syncStatus(task);
}

/**
 * @template {{ id: string }} T
 * @param {T[]} items
 * @param {string} id
 * @param {string | null} beforeId
 * @returns {T[]}
 */
export function moveItem(items, id, beforeId) {
    const item = items.find(entry => entry.id === id);
    if (!item || id === beforeId) {
        return items;
    }
    const rest = items.filter(entry => entry.id !== id);
    const index = beforeId === null ? -1 : rest.findIndex(entry => entry.id === beforeId);
    if (index === -1) {
        return [...rest, item];
    }
    return [...rest.slice(0, index), item, ...rest.slice(index)];
}

/**
 * @param {Task[]} tasks
 * @returns {number}
 */
export function overallProgress(tasks) {
    if (tasks.length === 0) {
        return 0;
    }
    const total = tasks.reduce((sum, task) => sum + getProgress(task), 0);
    return Math.round(total / tasks.length);
}

/**
 * @param {Task[]} tasks
 * @returns {Record<Status, Task[]>}
 */
export function groupByStatus(tasks) {
    /** @type {Record<Status, Task[]>} */
    const columns = { open: [], progress: [], done: [] };
    tasks.forEach(task => columns[task.status].push(task));
    return columns;
}
