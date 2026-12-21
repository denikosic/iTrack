/** @typedef {import("./model.js").Task} Task */

/**
 * @typedef {object} ViewOptions
 * @property {string} search
 * @property {string | null} sprintId
 */

/**
 * @param {Task} task
 * @param {string} search
 * @returns {boolean}
 */
export function matchesSearch(task, search) {
    const query = search.trim().toLowerCase();
    if (!query) {
        return true;
    }
    return (
        task.title.toLowerCase().includes(query) ||
        task.description.toLowerCase().includes(query) ||
        task.subtasks.some(subtask => subtask.title.toLowerCase().includes(query))
    );
}

/**
 * @param {Task[]} tasks
 * @param {ViewOptions} options
 * @returns {Task[]}
 */
export function visibleTasks(tasks, options) {
    return tasks.filter(task => task.sprintId === options.sprintId && matchesSearch(task, options.search));
}
