import {
    STATUSES,
    STATUS_LABELS,
    addSubtask,
    assignSprint,
    createTask,
    duplicateTask,
    moveItem,
    moveSubtask,
    moveTask,
    removeSubtask,
    renameSubtask,
    renameTask,
    setDescription,
    setTaskDone,
    toggleSubtask
} from "./model.js";
import {
    createSprint,
    daysBetween,
    defaultSprint,
    formatDateKey,
    parseDateInput,
    sortSprints,
    toDateKey,
    updateSprint,
    validateSprint
} from "./sprints.js";
import { visibleTasks } from "./filters.js";
import { loadData, loadPreferences, saveData, savePreferences } from "./storage.js";
import { byId, itemAfter, query, queryAll } from "./dom.js";
import { closeModal, isModalOpen, onModalClose, openModal, setupModals } from "./modals.js";
import { closeMenu, openMenu, setupMenu } from "./menu.js";
import { confirmAction } from "./confirm.js";
import {
    renderBoard,
    renderDetails,
    renderDraftSubtasks,
    renderProgress,
    renderSprintList,
    renderSprintPicker,
    renderSprintSwitcher,
    sprintOptionLabel
} from "./render.js";

/** @typedef {import("./model.js").Task} Task */
/** @typedef {import("./sprints.js").Sprint} Sprint */

const data = loadData();
const preferences = loadPreferences();
let search = "";
/** @type {string[]} */
let draftSubtasks = [];
/** @type {string | null} */
let activeTaskId = null;
/** @type {string | null} */
let editingSubtaskId = null;
/** @type {string | null} */
let toggledSubtaskId = null;
/** @type {string | null} */
let enteringTaskId = null;
/** @type {string | null} */
let editingSprintId = null;
/** @type {string | null} */
let draggedTaskId = null;
/** @type {string | null} */
let draggedSubtaskId = null;

const sprintPickerButton = byId("sprintPickerBtn", HTMLButtonElement);
const sprintDatesButton = byId("sprintDatesBtn", HTMLButtonElement);
const searchInput = byId("searchInput", HTMLInputElement);
const newTaskButton = byId("newTaskBtn", HTMLButtonElement);

const newTaskModal = byId("newTaskModal", HTMLElement);
const taskTitleInput = byId("taskTitleInput", HTMLInputElement);
const taskDescriptionInput = byId("taskDescriptionInput", HTMLTextAreaElement);
const taskSprintInput = byId("taskSprintInput", HTMLSelectElement);
const subtaskInput = byId("subtaskInput", HTMLInputElement);
const newSubtaskList = byId("newSubtaskList", HTMLUListElement);

const detailsModal = byId("detailsModal", HTMLElement);
const detailsSubtaskInput = byId("detailsSubtaskInput", HTMLInputElement);

const sprintsModal = byId("sprintsModal", HTMLElement);
const sprintList = byId("sprintList", HTMLUListElement);
const sprintForm = byId("sprintForm", HTMLFormElement);
const sprintFormHeading = byId("sprintFormHeading", HTMLElement);
const sprintNameInput = byId("sprintNameInput", HTMLInputElement);
const sprintStartInput = byId("sprintStartInput", HTMLInputElement);
const sprintEndInput = byId("sprintEndInput", HTMLInputElement);
const sprintError = byId("sprintError", HTMLElement);
const saveSprintButton = byId("saveSprintBtn", HTMLButtonElement);
const cancelSprintEditButton = byId("cancelSprintEditBtn", HTMLButtonElement);

/** @type {import("./render.js").DetailsElements} */
const detailsElements = {
    title: byId("detailsTitle", HTMLInputElement),
    status: byId("detailsStatus", HTMLSelectElement),
    sprint: byId("detailsSprint", HTMLSelectElement),
    description: byId("detailsDescription", HTMLTextAreaElement),
    bar: byId("detailsBar", HTMLElement),
    mainDoneRow: byId("mainDoneRow", HTMLElement),
    mainDoneCheck: byId("mainDoneCheck", HTMLInputElement),
    subtasks: byId("detailsSubtasks", HTMLUListElement),
    created: byId("detailsCreated", HTMLElement),
    completed: byId("detailsCompleted", HTMLElement)
};

/**
 * @param {HTMLElement} element
 */
function liftForDrag(element) {
    element.classList.add("lifted");
    requestAnimationFrame(() => {
        if (element.classList.contains("lifted")) {
            element.classList.replace("lifted", "dragging");
        }
    });
}

/** @type {import("./render.js").BoardHandlers} */
const boardHandlers = {
    onOpen: openDetails,
    onMenu: openCardMenu,
    onDragStart: (taskId, card) => {
        draggedTaskId = taskId;
        liftForDrag(card);
        closeMenu();
    },
    onDragEnd: card => {
        card.classList.remove("lifted", "dragging");
        draggedTaskId = null;
        clearDropMarkers();
    }
};

/** @type {import("./render.js").DetailsHandlers} */
const detailsHandlers = {
    onToggleSubtask: (subtaskId, done) => {
        toggledSubtaskId = subtaskId;
        updateActiveTask(task => toggleSubtask(task, subtaskId, done));
    },
    onRemoveSubtask: subtaskId => updateActiveTask(task => removeSubtask(task, subtaskId)),
    onEditSubtask: subtaskId => {
        editingSubtaskId = subtaskId;
        renderActiveDetails();
        const input = query(".subtask-edit", HTMLInputElement, detailsElements.subtasks);
        input.focus();
        input.select();
    },
    onRenameSubtask: (subtaskId, title) => {
        if (editingSubtaskId !== subtaskId) {
            return;
        }
        editingSubtaskId = null;
        updateActiveTask(task => renameSubtask(task, subtaskId, title));
        focusSubtaskEditButton(subtaskId);
    },
    onCancelSubtaskEdit: () => {
        const subtaskId = editingSubtaskId;
        editingSubtaskId = null;
        renderActiveDetails();
        if (subtaskId) {
            focusSubtaskEditButton(subtaskId);
        }
    },
    onSubtaskDragStart: (subtaskId, item) => {
        draggedSubtaskId = subtaskId;
        liftForDrag(item);
    },
    onSubtaskDragEnd: item => {
        item.classList.remove("lifted", "dragging");
        draggedSubtaskId = null;
        clearDropMarkers();
    }
};

/** @type {import("./render.js").SprintListHandlers} */
const sprintListHandlers = {
    onEdit: startSprintEdit,
    onDelete: deleteSprint
};

/**
 * @param {string | null} id
 * @returns {Task | undefined}
 */
function getTask(id) {
    return data.tasks.find(task => task.id === id);
}

/**
 * @param {string | null} id
 * @returns {Sprint | undefined}
 */
function getSprint(id) {
    return data.sprints.find(sprint => sprint.id === id);
}

/**
 * @returns {Sprint | null}
 */
function currentSprint() {
    const sprint = getSprint(preferences.sprintId) ?? defaultSprint(data.sprints, toDateKey());
    preferences.sprintId = sprint?.id ?? null;
    return sprint;
}

/**
 * @param {string} sprintId
 * @returns {boolean}
 */
function adoptTasksWithoutSprint(sprintId) {
    const orphans = data.tasks.filter(task => task.sprintId === null);
    orphans.forEach(task => assignSprint(task, sprintId));
    return orphans.length > 0;
}

function render() {
    const today = toDateKey();
    const sprint = currentSprint();
    const sprintId = sprint?.id ?? null;
    renderSprintSwitcher(sprint, today);
    renderBoard(visibleTasks(data.tasks, { search, sprintId }), boardHandlers, enteringTaskId);
    enteringTaskId = null;
    renderProgress(
        data.tasks.filter(task => task.sprintId === sprintId),
        sprint
    );
    renderActiveDetails();
    if (isModalOpen(sprintsModal)) {
        renderSprintList(sprintList, data.sprints, data.tasks, today, sprintListHandlers);
    }
}

function renderActiveDetails() {
    const task = getTask(activeTaskId);
    if (task) {
        renderDetails(
            task,
            data.sprints,
            toDateKey(),
            { editingSubtaskId, toggledSubtaskId },
            detailsElements,
            detailsHandlers
        );
        toggledSubtaskId = null;
    }
}

function commit() {
    saveData(data);
    render();
}

function savePreferencesAndRender() {
    savePreferences(preferences);
    render();
}

/**
 * @param {(task: Task) => void} change
 */
function updateActiveTask(change) {
    const task = getTask(activeTaskId);
    if (!task) {
        return;
    }
    change(task);
    commit();
}

/**
 * @param {string} subtaskId
 */
function focusSubtaskEditButton(subtaskId) {
    const [button] = queryAll(`li[data-id="${subtaskId}"] .edit-btn`, HTMLButtonElement, detailsElements.subtasks);
    button?.focus();
}

function clearDropMarkers() {
    queryAll(".drop-before", HTMLElement).forEach(element => element.classList.remove("drop-before"));
    queryAll(".drop-end, .drag-over", HTMLElement).forEach(element =>
        element.classList.remove("drop-end", "drag-over")
    );
}

/**
 * @param {string} id
 */
function openDetails(id) {
    const task = getTask(id);
    if (!task) {
        return;
    }
    closeMenu();
    activeTaskId = id;
    editingSubtaskId = null;
    detailsSubtaskInput.value = "";
    renderActiveDetails();
    openModal(detailsModal, query(".modal-content", HTMLElement, detailsModal));
}

onModalClose(detailsModal, () => {
    const [card] = queryAll(`.card[data-id="${activeTaskId}"]`, HTMLElement);
    activeTaskId = null;
    editingSubtaskId = null;
    card?.focus();
});

/**
 * @param {Task} task
 * @returns {Promise<boolean>}
 */
async function deleteTask(task) {
    const confirmed = await confirmAction({
        title: "Delete task",
        message: `"${task.title}" and its subtasks will be permanently deleted.`,
        confirmLabel: "Delete"
    });
    if (!confirmed) {
        return false;
    }
    data.tasks = data.tasks.filter(item => item.id !== task.id);
    commit();
    return true;
}

/**
 * @param {string} taskId
 * @param {HTMLButtonElement} button
 */
function openCardMenu(taskId, button) {
    const task = getTask(taskId);
    if (!task) {
        return;
    }
    /** @type {import("./menu.js").MenuItem[]} */
    const items = [
        { label: "Open details", action: () => openDetails(task.id) },
        {
            label: "Duplicate",
            action: () => {
                const copy = duplicateTask(task);
                data.tasks.splice(data.tasks.indexOf(task) + 1, 0, copy);
                enteringTaskId = copy.id;
                commit();
            }
        }
    ];
    STATUSES.filter(status => status !== task.status).forEach((status, index) => {
        items.push({
            label: `Move to ${STATUS_LABELS[status]}`,
            separatorBefore: index === 0,
            action: () => {
                moveTask(task, status);
                commit();
            }
        });
    });
    items.push({
        label: "Delete",
        danger: true,
        separatorBefore: true,
        action: async () => {
            if (await deleteTask(task)) {
                newTaskButton.focus();
            } else if (document.contains(button)) {
                button.focus();
            }
        }
    });
    openMenu(button, items, { label: `Actions for ${task.title}` });
}

/**
 * @param {string} sprintId
 */
function selectSprint(sprintId) {
    preferences.sprintId = sprintId;
    savePreferencesAndRender();
}

sprintPickerButton.addEventListener("click", () => {
    const today = toDateKey();
    /** @type {import("./menu.js").MenuItem[]} */
    const items = sortSprints(data.sprints).map(sprint => ({
        label: sprintOptionLabel(sprint, today),
        selected: preferences.sprintId === sprint.id,
        action: () => selectSprint(sprint.id)
    }));
    items.push({ label: "Manage sprints…", separatorBefore: true, action: () => openSprintsModal() });
    openMenu(sprintPickerButton, items, { label: "Sprints", align: "start" });
});

sprintDatesButton.addEventListener("click", () => {
    const sprint = currentSprint();
    if (sprint) {
        openSprintsModal(sprint.id);
    }
});

byId("firstSprintBtn", HTMLButtonElement).addEventListener("click", () => openSprintsModal());
byId("addSprintBtn", HTMLButtonElement).addEventListener("click", () => openSprintsModal());

queryAll(".column-body", HTMLElement).forEach(body => {
    body.addEventListener("dragover", event => {
        if (!draggedTaskId) {
            return;
        }
        event.preventDefault();
        clearDropMarkers();
        body.classList.add("drag-over");
        const before = itemAfter(body, ".card:not(.dragging)", event.clientY);
        if (before) {
            before.classList.add("drop-before");
        } else {
            body.classList.add("drop-end");
        }
    });
    body.addEventListener("dragleave", event => {
        if (!(event.relatedTarget instanceof Node) || !body.contains(event.relatedTarget)) {
            body.classList.remove("drag-over", "drop-end");
            queryAll(".drop-before", HTMLElement, body).forEach(card => card.classList.remove("drop-before"));
        }
    });
    body.addEventListener("drop", event => {
        event.preventDefault();
        const task = getTask(draggedTaskId);
        const status = body.dataset.drop;
        clearDropMarkers();
        if (!task || !status) {
            return;
        }
        const before = itemAfter(body, ".card:not(.dragging)", event.clientY);
        data.tasks = moveItem(data.tasks, task.id, before?.dataset.id ?? null);
        moveTask(task, status);
        commit();
    });
});

detailsElements.subtasks.addEventListener("dragover", event => {
    if (!draggedSubtaskId) {
        return;
    }
    event.preventDefault();
    clearDropMarkers();
    const before = itemAfter(detailsElements.subtasks, "li:not(.dragging)", event.clientY);
    if (before) {
        before.classList.add("drop-before");
    } else {
        detailsElements.subtasks.classList.add("drop-end");
    }
});

detailsElements.subtasks.addEventListener("drop", event => {
    event.preventDefault();
    const subtaskId = draggedSubtaskId;
    clearDropMarkers();
    if (!subtaskId) {
        return;
    }
    const before = itemAfter(detailsElements.subtasks, "li:not(.dragging)", event.clientY);
    updateActiveTask(task => moveSubtask(task, subtaskId, before?.dataset.id ?? null));
});

searchInput.addEventListener("input", () => {
    search = searchInput.value;
    render();
});

function refreshDrafts() {
    renderDraftSubtasks(newSubtaskList, draftSubtasks, index => {
        draftSubtasks.splice(index, 1);
        refreshDrafts();
    });
}

function addDraftSubtask() {
    const name = subtaskInput.value.trim();
    if (!name) {
        return;
    }
    draftSubtasks.push(name);
    subtaskInput.value = "";
    refreshDrafts();
    subtaskInput.focus();
}

newTaskButton.addEventListener("click", () => {
    taskTitleInput.value = "";
    taskDescriptionInput.value = "";
    subtaskInput.value = "";
    draftSubtasks = [];
    refreshDrafts();
    const sprint = currentSprint();
    if (!sprint) {
        openSprintsModal();
        return;
    }
    renderSprintPicker(taskSprintInput, data.sprints, sprint.id, toDateKey());
    openModal(newTaskModal, taskTitleInput);
});

byId("addSubtaskBtn", HTMLButtonElement).addEventListener("click", addDraftSubtask);

subtaskInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        addDraftSubtask();
    }
});

taskTitleInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        taskDescriptionInput.focus();
    }
});

byId("createTaskBtn", HTMLButtonElement).addEventListener("click", () => {
    const title = taskTitleInput.value.trim();
    if (!title) {
        taskTitleInput.focus();
        return;
    }
    const pending = subtaskInput.value.trim();
    if (pending) {
        draftSubtasks.push(pending);
    }
    const task = createTask({
        title,
        description: taskDescriptionInput.value.trim(),
        sprintId: taskSprintInput.value,
        subtasks: draftSubtasks
    });
    data.tasks.push(task);
    enteringTaskId = task.id;
    commit();
    closeModal(newTaskModal);
});

detailsElements.mainDoneCheck.addEventListener("change", () => {
    updateActiveTask(task => setTaskDone(task, detailsElements.mainDoneCheck.checked));
});

detailsElements.status.addEventListener("change", () => {
    updateActiveTask(task => moveTask(task, detailsElements.status.value));
});

detailsElements.sprint.addEventListener("change", () => {
    updateActiveTask(task => assignSprint(task, detailsElements.sprint.value));
});

detailsElements.description.addEventListener("input", () => {
    updateActiveTask(task => setDescription(task, detailsElements.description.value));
});

detailsElements.title.addEventListener("change", () => {
    updateActiveTask(task => renameTask(task, detailsElements.title.value));
    const task = getTask(activeTaskId);
    if (task) {
        detailsElements.title.value = task.title;
    }
});

detailsElements.title.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        detailsElements.title.blur();
    }
});

function addDetailsSubtask() {
    const name = detailsSubtaskInput.value;
    if (!name.trim()) {
        return;
    }
    updateActiveTask(task => addSubtask(task, name));
    detailsSubtaskInput.value = "";
    detailsSubtaskInput.focus();
}

byId("detailsAddSubtaskBtn", HTMLButtonElement).addEventListener("click", addDetailsSubtask);

detailsSubtaskInput.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        addDetailsSubtask();
    }
});

byId("deleteTaskBtn", HTMLButtonElement).addEventListener("click", async () => {
    const task = getTask(activeTaskId);
    if (!task || !(await deleteTask(task))) {
        return;
    }
    closeModal(detailsModal);
    newTaskButton.focus();
});

/**
 * @param {string} key
 * @param {number} offset
 * @returns {string}
 */
function shiftDateKey(key, offset) {
    const [year, month, day] = key.split("-").map(Number);
    return toDateKey(new Date(year, month - 1, day + offset));
}

function resetSprintForm() {
    editingSprintId = null;
    const today = toDateKey();
    const lastEnd = data.sprints
        .map(sprint => sprint.endDate)
        .sort()
        .at(-1);
    const start = lastEnd && daysBetween(today, lastEnd) >= 0 ? shiftDateKey(lastEnd, 1) : today;
    sprintNameInput.value = `Sprint ${data.sprints.length + 1}`;
    sprintStartInput.value = formatDateKey(start);
    sprintEndInput.value = formatDateKey(shiftDateKey(start, 13));
    sprintError.textContent = "";
    sprintFormHeading.textContent = "New sprint";
    saveSprintButton.textContent = "Add sprint";
    cancelSprintEditButton.classList.add("hidden");
}

/**
 * @param {string} sprintId
 */
function startSprintEdit(sprintId) {
    const sprint = getSprint(sprintId);
    if (!sprint) {
        return;
    }
    editingSprintId = sprintId;
    sprintNameInput.value = sprint.name;
    sprintStartInput.value = formatDateKey(sprint.startDate);
    sprintEndInput.value = formatDateKey(sprint.endDate);
    sprintError.textContent = "";
    sprintFormHeading.textContent = `Edit ${sprint.name}`;
    saveSprintButton.textContent = "Save";
    cancelSprintEditButton.classList.remove("hidden");
    sprintNameInput.focus();
}

/**
 * @param {string} sprintId
 */
async function deleteSprint(sprintId) {
    const sprint = getSprint(sprintId);
    if (!sprint) {
        return;
    }
    const count = data.tasks.filter(task => task.sprintId === sprintId).length;
    const message =
        count === 0
            ? `"${sprint.name}" will be permanently deleted.`
            : `"${sprint.name}" and its ${count === 1 ? "1 task" : `${count} tasks`} will be permanently deleted.`;
    const confirmed = await confirmAction({ title: "Delete sprint", message, confirmLabel: "Delete" });
    if (!confirmed || !getSprint(sprintId)) {
        return;
    }
    data.sprints = data.sprints.filter(item => item.id !== sprintId);
    data.tasks = data.tasks.filter(task => task.sprintId !== sprintId);
    if (data.sprints.length === 0) {
        closeModal(sprintsModal);
        commit();
        savePreferences(preferences);
        byId("firstSprintBtn", HTMLButtonElement).focus();
        return;
    }
    if (editingSprintId === sprintId) {
        resetSprintForm();
    }
    commit();
    savePreferences(preferences);
    sprintNameInput.focus();
}

/**
 * @param {string} [editSprintId]
 */
function openSprintsModal(editSprintId) {
    resetSprintForm();
    renderSprintList(sprintList, data.sprints, data.tasks, toDateKey(), sprintListHandlers);
    openModal(sprintsModal, sprintNameInput);
    if (editSprintId) {
        startSprintEdit(editSprintId);
    }
}

cancelSprintEditButton.addEventListener("click", () => {
    resetSprintForm();
    sprintNameInput.focus();
});

sprintForm.addEventListener("submit", event => {
    event.preventDefault();
    const fields = {
        name: sprintNameInput.value,
        startDate: parseDateInput(sprintStartInput.value) ?? "",
        endDate: parseDateInput(sprintEndInput.value) ?? ""
    };
    const error = validateSprint(fields);
    if (error) {
        sprintError.textContent = error;
        return;
    }
    const existing = editingSprintId ? getSprint(editingSprintId) : undefined;
    if (existing) {
        updateSprint(existing, fields);
    } else {
        const sprint = createSprint(fields);
        data.sprints.push(sprint);
        adoptTasksWithoutSprint(sprint.id);
        preferences.sprintId = sprint.id;
        savePreferences(preferences);
    }
    commit();
    closeModal(sprintsModal);
});

const initialSprint = currentSprint();
if (initialSprint && adoptTasksWithoutSprint(initialSprint.id)) {
    saveData(data);
}
queryAll("[data-date-picker]", HTMLButtonElement).forEach(button => {
    const textInput = byId(button.dataset.datePicker ?? "", HTMLInputElement);
    const picker = query(".native-date", HTMLInputElement, button.parentElement ?? document);
    button.addEventListener("click", () => {
        picker.value = parseDateInput(textInput.value) ?? toDateKey();
        picker.showPicker();
    });
    picker.addEventListener("change", () => {
        if (picker.value) {
            textInput.value = formatDateKey(picker.value);
        }
        textInput.focus();
    });
});

setupModals();
setupMenu();
render();
