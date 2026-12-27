import { byId, query } from "./dom.js";
import { STATUSES, STATUS_LABELS, countCompleted, getProgress, groupByStatus, overallProgress } from "./model.js";
import { formatShortRange, sortSprints, sprintTiming } from "./sprints.js";

/** @typedef {import("./model.js").Task} Task */
/** @typedef {import("./model.js").Subtask} Subtask */
/** @typedef {import("./sprints.js").Sprint} Sprint */

/**
 * @typedef {object} BoardHandlers
 * @property {(taskId: string) => void} onOpen
 * @property {(taskId: string, button: HTMLButtonElement) => void} onMenu
 * @property {(taskId: string, card: HTMLElement) => void} onDragStart
 * @property {(card: HTMLElement) => void} onDragEnd
 */

/**
 * @typedef {object} DetailsHandlers
 * @property {(subtaskId: string, done: boolean) => void} onToggleSubtask
 * @property {(subtaskId: string) => void} onRemoveSubtask
 * @property {(subtaskId: string) => void} onEditSubtask
 * @property {(subtaskId: string, title: string) => void} onRenameSubtask
 * @property {() => void} onCancelSubtaskEdit
 * @property {(subtaskId: string, item: HTMLElement) => void} onSubtaskDragStart
 * @property {(item: HTMLElement) => void} onSubtaskDragEnd
 */

/**
 * @typedef {object} DetailsView
 * @property {string | null} editingSubtaskId
 * @property {string | null} toggledSubtaskId
 */

/**
 * @typedef {object} DetailsElements
 * @property {HTMLInputElement} title
 * @property {HTMLSelectElement} status
 * @property {HTMLSelectElement} sprint
 * @property {HTMLTextAreaElement} description
 * @property {HTMLElement} bar
 * @property {HTMLElement} mainDoneRow
 * @property {HTMLInputElement} mainDoneCheck
 * @property {HTMLUListElement} subtasks
 * @property {HTMLElement} created
 * @property {HTMLElement} completed
 */

/**
 * @typedef {object} SprintListHandlers
 * @property {(sprintId: string) => void} onEdit
 * @property {(sprintId: string) => void} onDelete
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const PENCIL_PATH = "M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16v4zM13.5 6.5l4 4";

/**
 * @param {string} pathData
 * @returns {SVGSVGElement}
 */
function icon(pathData) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("icon");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", pathData);
    svg.appendChild(path);
    return svg;
}

/**
 * @param {number} timestamp
 * @returns {string}
 */
export function formatTimestamp(timestamp) {
    const date = new Date(timestamp);
    const pad = (/** @type {number} */ value) => String(value).padStart(2, "0");
    const day = `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}.`;
    return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * @param {HTMLElement} bar
 * @param {number} percent
 * @param {string} [key]
 */
export function setFill(bar, percent, key = "") {
    bar.setAttribute("aria-valuenow", String(percent));
    const fill = query(".progress-fill", HTMLElement, bar);
    const sameItem = bar.dataset.key === key;
    const reachedComplete = sameItem && percent === 100 && !fill.classList.contains("complete");
    bar.dataset.key = key;
    fill.classList.toggle("instant", !sameItem);
    fill.style.width = percent + "%";
    fill.classList.toggle("complete", percent === 100);
    if (!sameItem) {
        void fill.offsetWidth;
        fill.classList.remove("instant");
    }
    bar.classList.remove("celebrate");
    if (reachedComplete) {
        void bar.offsetWidth;
        bar.classList.add("celebrate");
        bar.addEventListener("animationend", () => bar.classList.remove("celebrate"), { once: true });
    }
}

/** @type {Map<string, number>} */
const previousCardProgress = new Map();

/**
 * @param {number} percent
 * @param {string} label
 * @param {string} [key]
 * @returns {HTMLElement}
 */
function createProgressBar(percent, label, key = "") {
    const bar = document.createElement("div");
    bar.className = "progress";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    bar.setAttribute("aria-label", label);
    const fill = document.createElement("div");
    fill.className = "progress-fill";
    bar.appendChild(fill);
    setFill(bar, percent, key);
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
 * @param {string} label
 * @param {() => void} onClick
 * @returns {HTMLButtonElement}
 */
function createEditButton(label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "edit-btn";
    button.setAttribute("aria-label", label);
    button.appendChild(icon(PENCIL_PATH));
    button.addEventListener("click", onClick);
    return button;
}

/**
 * @param {Task} task
 * @param {BoardHandlers} handlers
 * @returns {{ card: HTMLElement, update: (() => void) | null }}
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

    const menuButton = document.createElement("button");
    menuButton.type = "button";
    menuButton.className = "card-menu-btn";
    menuButton.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="19" cy="12" r="1.9" /></svg>';
    menuButton.setAttribute("aria-label", `Actions for ${task.title}`);
    menuButton.setAttribute("aria-haspopup", "menu");
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.addEventListener("click", event => {
        event.stopPropagation();
        handlers.onMenu(task.id, menuButton);
    });
    menuButton.addEventListener("keydown", event => event.stopPropagation());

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

    const previous = previousCardProgress.get(task.id) ?? progress;
    const bar = createProgressBar(previous, `${task.title} progress`, task.id);
    previousCardProgress.set(task.id, progress);
    card.append(menuButton, title, bar, meta);

    card.addEventListener("dragstart", event => {
        if (event.dataTransfer) {
            event.dataTransfer.setData("text/plain", task.id);
            event.dataTransfer.effectAllowed = "move";
        }
        handlers.onDragStart(task.id, card);
    });
    card.addEventListener("dragend", () => handlers.onDragEnd(card));
    card.addEventListener("dblclick", () => handlers.onOpen(task.id));
    card.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handlers.onOpen(task.id);
        }
    });

    return { card, update: previous === progress ? null : () => setFill(bar, progress, task.id) };
}

/**
 * @param {Task[]} tasks
 * @param {BoardHandlers} handlers
 * @param {string | null} [enteringTaskId]
 */
export function renderBoard(tasks, handlers, enteringTaskId = null) {
    /** @type {Array<() => void>} */
    const updates = [];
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
        columnTasks.forEach(task => {
            const { card, update } = createCard(task, handlers);
            body.appendChild(card);
            if (update) {
                updates.push(update);
            }
            if (task.id === enteringTaskId) {
                card.classList.add("entering");
                card.scrollIntoView({ block: "nearest" });
            }
        });
    });
    if (updates.length > 0) {
        void document.body.offsetWidth;
        updates.forEach(update => update());
    }
}

/**
 * @param {Task[]} tasks
 * @param {Sprint | null} sprint
 */
export function renderProgress(tasks, sprint) {
    const percent = overallProgress(tasks);
    byId("overallPercent", HTMLElement).textContent = percent + "%";
    setFill(byId("overallBar", HTMLElement), percent, sprint?.id ?? "");
}

/**
 * @param {HTMLSelectElement} select
 * @param {string} value
 * @param {string} label
 */
function addOption(select, value, label) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
}

/**
 * @param {Sprint} sprint
 * @param {string} today
 * @returns {string}
 */
export function sprintOptionLabel(sprint, today) {
    return sprintTiming(sprint, today).state === "ended" ? `${sprint.name} (ended)` : sprint.name;
}

/**
 * @param {HTMLSelectElement} select
 * @param {Sprint[]} sprints
 * @param {string | null} value
 * @param {string} today
 */
export function renderSprintPicker(select, sprints, value, today) {
    select.replaceChildren();
    sortSprints(sprints).forEach(sprint => addOption(select, sprint.id, sprintOptionLabel(sprint, today)));
    if (value) {
        select.value = value;
    }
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
 * @param {Subtask} subtask
 * @param {DetailsHandlers} handlers
 * @returns {HTMLLIElement}
 */
function createSubtaskEditor(subtask, handlers) {
    const item = document.createElement("li");
    item.className = "editing";
    item.dataset.id = subtask.id;
    const input = document.createElement("input");
    input.type = "text";
    input.value = subtask.title;
    input.className = "subtask-edit";
    input.setAttribute("aria-label", "Subtask name");
    input.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            event.preventDefault();
            handlers.onRenameSubtask(subtask.id, input.value);
        } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            handlers.onCancelSubtaskEdit();
        }
    });
    input.addEventListener("blur", () => handlers.onRenameSubtask(subtask.id, input.value));
    item.appendChild(input);
    return item;
}

/**
 * @param {Subtask} subtask
 * @param {DetailsHandlers} handlers
 * @param {boolean} toggled
 * @returns {HTMLLIElement}
 */
function createSubtaskItem(subtask, handlers, toggled) {
    const item = document.createElement("li");
    item.classList.toggle("completed", subtask.done);
    item.classList.toggle("toggled", toggled);
    item.dataset.id = subtask.id;
    item.draggable = true;

    const handle = document.createElement("span");
    handle.className = "drag-handle";
    handle.textContent = "⋮⋮";
    handle.setAttribute("aria-hidden", "true");

    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = subtask.done;
    checkbox.addEventListener("change", () => handlers.onToggleSubtask(subtask.id, checkbox.checked));
    const text = document.createElement("span");
    text.textContent = subtask.title;
    label.append(checkbox, text);

    item.append(
        handle,
        label,
        createEditButton(`Rename subtask ${subtask.title}`, () => handlers.onEditSubtask(subtask.id)),
        createRemoveButton(`Remove subtask ${subtask.title}`, () => handlers.onRemoveSubtask(subtask.id))
    );
    item.addEventListener("dragstart", event => {
        if (event.dataTransfer) {
            event.dataTransfer.setData("text/plain", subtask.id);
            event.dataTransfer.effectAllowed = "move";
        }
        handlers.onSubtaskDragStart(subtask.id, item);
    });
    item.addEventListener("dragend", () => handlers.onSubtaskDragEnd(item));
    return item;
}

/**
 * @param {Task} task
 * @param {Sprint[]} sprints
 * @param {string} today
 * @param {DetailsView} view
 * @param {DetailsElements} elements
 * @param {DetailsHandlers} handlers
 */
export function renderDetails(task, sprints, today, view, elements, handlers) {
    const progress = getProgress(task);
    if (document.activeElement !== elements.title) {
        elements.title.value = task.title;
    }
    if (document.activeElement !== elements.description) {
        elements.description.value = task.description;
    }
    elements.status.value = task.status;
    renderSprintPicker(elements.sprint, sprints, task.sprintId, today);
    setFill(elements.bar, progress, task.id);

    elements.mainDoneRow.classList.toggle("hidden", task.subtasks.length > 0);
    elements.mainDoneCheck.checked = task.done;

    elements.subtasks.replaceChildren();
    task.subtasks.forEach(subtask => {
        elements.subtasks.appendChild(
            subtask.id === view.editingSubtaskId
                ? createSubtaskEditor(subtask, handlers)
                : createSubtaskItem(subtask, handlers, subtask.id === view.toggledSubtaskId)
        );
    });

    elements.created.textContent = formatTimestamp(task.createdAt);
    elements.completed.textContent =
        task.completedAt === null ? `${progress}%` : `${progress}% - ${formatTimestamp(task.completedAt)}`;
}

/**
 * @param {string} label
 * @param {string} value
 * @returns {HTMLDivElement}
 */
function createStat(label, value) {
    const stat = document.createElement("div");
    const term = document.createElement("dt");
    term.className = "field-label";
    term.textContent = label;
    const description = document.createElement("dd");
    description.textContent = value;
    stat.append(term, description);
    return stat;
}

/**
 * @param {HTMLUListElement} list
 * @param {Sprint[]} sprints
 * @param {Task[]} tasks
 * @param {string} today
 * @param {SprintListHandlers} handlers
 */
export function renderSprintList(list, sprints, tasks, today, handlers) {
    list.replaceChildren();
    if (sprints.length === 0) {
        const empty = document.createElement("li");
        empty.className = "empty";
        empty.textContent = "No sprints";
        list.appendChild(empty);
        return;
    }
    sortSprints(sprints).forEach(sprint => {
        const sprintTasks = tasks.filter(task => task.sprintId === sprint.id);
        const item = document.createElement("li");

        const heading = document.createElement("div");
        heading.className = "sprint-heading";
        const name = document.createElement("span");
        name.className = "sprint-name";
        name.textContent = sprint.name;
        const dates = document.createElement("span");
        dates.className = "sprint-dates";
        dates.textContent = formatShortRange(sprint);
        heading.append(name, dates);

        const progress = overallProgress(sprintTasks);
        const stats = document.createElement("dl");
        stats.className = "sprint-stats";
        stats.append(createStat("Tasks", String(sprintTasks.length)), createStat("Done", `${progress}%`));

        const countdown = document.createElement("span");
        countdown.className = "sprint-countdown";
        countdown.append(
            query(".flag", SVGElement, byId("sprintCountdown", HTMLElement)).cloneNode(true),
            sprintTiming(sprint, today).text
        );
        const summary = document.createElement("div");
        summary.className = "sprint-summary";
        summary.append(stats, countdown);

        item.append(
            heading,
            createEditButton(`Edit sprint ${sprint.name}`, () => handlers.onEdit(sprint.id)),
            createRemoveButton(`Delete sprint ${sprint.name}`, () => handlers.onDelete(sprint.id)),
            summary,
            createProgressBar(progress, `${sprint.name} progress`, sprint.id)
        );
        list.appendChild(item);
    });
}

/**
 * @param {Sprint | null} sprint
 * @param {string} today
 */
export function renderSprintSwitcher(sprint, today) {
    byId("firstSprintBtn", HTMLButtonElement).classList.toggle("hidden", sprint !== null);
    byId("sprintSwitcher", HTMLElement).classList.toggle("hidden", sprint === null);
    byId("addSprintBtn", HTMLButtonElement).classList.toggle("hidden", sprint === null);
    byId("sprintCountdown", HTMLElement).classList.toggle("hidden", sprint === null);
    byId("newTaskBtn", HTMLButtonElement).disabled = sprint === null;
    if (!sprint) {
        return;
    }
    const range = formatShortRange(sprint);
    const picker = byId("sprintPickerBtn", HTMLButtonElement);
    const datesButton = byId("sprintDatesBtn", HTMLButtonElement);
    byId("sprintPickerLabel", HTMLElement).textContent = sprint.name;
    picker.setAttribute("aria-label", `Sprint: ${sprint.name}`);
    byId("sprintDatesLabel", HTMLElement).textContent = range;
    datesButton.setAttribute("aria-label", `Edit sprint dates, ${range}`);
    const timing = sprintTiming(sprint, today);
    datesButton.dataset.state = timing.state;
    const countdown = byId("sprintCountdown", HTMLElement);
    countdown.dataset.state = timing.state;
    byId("sprintCountdownLabel", HTMLElement).textContent = timing.text;
}
