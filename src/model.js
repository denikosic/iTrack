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
 * @property {Status} status
 * @property {boolean} done
 * @property {Subtask[]} subtasks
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
 * @param {string} title
 * @param {string[]} [subtaskTitles]
 * @param {IdGenerator} [idFn]
 * @returns {Task}
 */
export function createTask(title, subtaskTitles = [], idFn = generateId) {
    return {
        id: idFn(),
        title,
        status: "open",
        done: false,
        subtasks: subtaskTitles.map(name => ({ id: idFn(), title: name, done: false }))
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
 * @returns {Task}
 */
export function syncStatus(task) {
    if (task.subtasks.length > 0) {
        task.done = countCompleted(task) === task.subtasks.length;
    }
    const progress = getProgress(task);
    if (progress === 100) {
        task.status = "done";
    } else if (task.status === "done") {
        task.status = progress > 0 ? "progress" : "open";
    } else if (progress > 0 && task.status === "open") {
        task.status = "progress";
    }
    return task;
}

/**
 * @param {Task} task
 * @param {string} status
 * @returns {Task}
 */
export function moveTask(task, status) {
    if (!isStatus(status) || task.status === status) {
        return task;
    }
    const leavingDone = task.status === "done";
    task.status = status;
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
 * @returns {Task}
 */
export function setTaskDone(task, done) {
    task.done = done;
    return syncStatus(task);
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
