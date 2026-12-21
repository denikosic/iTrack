import { byId, query } from "./dom.js";
import { STATUSES, STATUS_LABELS, countCompleted, getProgress, groupByStatus, overallProgress } from "./model.js";

/** @typedef {import("./model.js").Task} Task */

/**
 * @typedef {object} BoardHandlers
 * @property {(taskId: string) => void} onOpen
 */

/**
 * @typedef {object} DetailsHandlers
 * @property {(subtaskId: string, done: boolean) => void} onToggleSubtask
 * @property {(subtaskId: string) => void} onRemoveSubtask
 */

/**
 * @typedef {object} DetailsElements
 * @property {HTMLInputElement} title
 * @property {HTMLSelectElement} status
 * @property {HTMLElement} percent
 * @property {HTMLElement} bar
 * @property {HTMLElement} mainDoneRow
 * @property {HTMLInputElement} mainDoneCheck
 * @property {HTMLUListElement} subtasks
 */

/**
 * @param {HTMLElement} bar
 * @param {number} percent
 */
export function setFill(bar, percent) {
    bar.setAttribute("aria-valuenow", String(percent));
    const fill = query(".progress-fill", HTMLElement, bar);
    fill.style.width = percent + "%";
    fill.classList.toggle("complete", percent === 100);
}

/**
 * @param {number} percent
 * @param {string} label
 * @returns {HTMLElement}
 */
function createProgressBar(percent, label) {
    const bar = document.createElement("div");
    bar.className = "progress";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.setAttribute("aria-label", label);
    const fill = document.createElement("div");
    fill.className = "progress-fill";
    bar.appendChild(fill);
    setFill(bar, percent);
    return bar;
}

/**
 * @param {string} label
 * @param {() => void} onClick
 * @returns {HTMLButtonElement}
 */
function createRemoveButton(label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "remove-btn";
    button.textContent = "×";
    button.setAttribute("aria-label", label);
    button.addEventListener("click", onClick);
    return button;
}

/**
 * @param {Task} task
 * @param {BoardHandlers} handlers
 * @returns {HTMLElement}
 */
function createCard(task, handlers) {
    const progress = getProgress(task);
    const card = document.createElement("div");
    card.className = "card";
    card.draggable = true;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${task.title}, ${STATUS_LABELS[task.status]}, ${progress}% complete`);
    card.dataset.id = task.id;
    card.dataset.status = task.status;

    const title = document.createElement("div");
    title.className = "card-title";
    title.textContent = task.title;

    const meta = document.createElement("div");
    meta.className = "card-meta";
    const statusLabel = document.createElement("span");
    statusLabel.className = "status-label";
    statusLabel.textContent = STATUS_LABELS[task.status];
    const info = document.createElement("span");
    info.textContent =
        task.subtasks.length > 0 ? `${countCompleted(task)}/${task.subtasks.length} subtasks` : "No subtasks";
    const percent = document.createElement("span");
    percent.className = "percent";
    percent.textContent = progress + "%";
    meta.append(statusLabel, info, percent);

    card.append(title, createProgressBar(progress, `${task.title} progress`), meta);

    card.addEventListener("dragstart", event => {
        if (event.dataTransfer) {
            event.dataTransfer.setData("text/plain", task.id);
            event.dataTransfer.effectAllowed = "move";
        }
        card.classList.add("dragging");
    });
    card.addEventListener("dragend", () => card.classList.remove("dragging"));
    card.addEventListener("click", () => handlers.onOpen(task.id));
    card.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handlers.onOpen(task.id);
        }
    });

    return card;
}

/**
 * @param {Task[]} tasks
 * @param {BoardHandlers} handlers
 */
export function renderBoard(tasks, handlers) {
    const columns = groupByStatus(tasks);
    STATUSES.forEach(status => {
        const columnTasks = columns[status];
        const body = query(`[data-drop="${status}"]`, HTMLElement);
        body.replaceChildren();
        query(`[data-count="${status}"]`, HTMLElement).textContent = String(columnTasks.length);
        if (columnTasks.length === 0) {
            const empty = document.createElement("div");
            empty.className = "empty";
            empty.textContent = "No tasks";
            body.appendChild(empty);
        }
        columnTasks.forEach(task => body.appendChild(createCard(task, handlers)));
    });

    const percent = overallProgress(tasks);
    byId("overallPercent", HTMLElement).textContent = percent + "%";
    setFill(byId("overallBar", HTMLElement), percent);
}

/**
 * @param {HTMLUListElement} list
 * @param {string[]} drafts
 * @param {(index: number) => void} onRemove
 */
export function renderDraftSubtasks(list, drafts, onRemove) {
    list.replaceChildren();
    drafts.forEach((name, index) => {
        const item = document.createElement("li");
        const label = document.createElement("span");
        label.textContent = name;
        item.append(
            label,
            createRemoveButton(`Remove subtask ${name}`, () => onRemove(index))
        );
        list.appendChild(item);
    });
}

/**
 * @param {Task} task
 * @param {DetailsElements} elements
 * @param {DetailsHandlers} handlers
 */
export function renderDetails(task, elements, handlers) {
    const progress = getProgress(task);
    if (document.activeElement !== elements.title) {
        elements.title.value = task.title;
    }
    elements.status.value = task.status;
    elements.percent.textContent = progress + "% complete";
    setFill(elements.bar, progress);

    elements.mainDoneRow.classList.toggle("hidden", task.subtasks.length > 0);
    elements.mainDoneCheck.checked = task.done;

    elements.subtasks.replaceChildren();
    task.subtasks.forEach(subtask => {
        const item = document.createElement("li");
        item.classList.toggle("completed", subtask.done);

        const label = document.createElement("label");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = subtask.done;
        checkbox.addEventListener("change", () => handlers.onToggleSubtask(subtask.id, checkbox.checked));
        const text = document.createElement("span");
        text.textContent = subtask.title;
        label.append(checkbox, text);

        item.append(
            label,
            createRemoveButton(`Remove subtask ${subtask.title}`, () => handlers.onRemoveSubtask(subtask.id))
        );
        elements.subtasks.appendChild(item);
    });
}
