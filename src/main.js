import { addSubtask, createTask, moveTask, removeSubtask, renameTask, setTaskDone, toggleSubtask } from "./model.js";
import { loadTasks, saveTasks } from "./storage.js";
import { byId, queryAll } from "./dom.js";
import { closeModal, onModalClose, openModal, setupModals } from "./modals.js";
import { renderBoard, renderDetails, renderDraftSubtasks } from "./render.js";

/** @typedef {import("./model.js").Task} Task */

let tasks = loadTasks();
/** @type {string[]} */
let draftSubtasks = [];
/** @type {string | null} */
let activeTaskId = null;

const newTaskModal = byId("newTaskModal", HTMLElement);
const detailsModal = byId("detailsModal", HTMLElement);
const newTaskButton = byId("newTaskBtn", HTMLButtonElement);
const taskTitleInput = byId("taskTitleInput", HTMLInputElement);
const subtaskInput = byId("subtaskInput", HTMLInputElement);
const newSubtaskList = byId("newSubtaskList", HTMLUListElement);
const detailsSubtaskInput = byId("detailsSubtaskInput", HTMLInputElement);

/** @type {import("./render.js").DetailsElements} */
const detailsElements = {
    title: byId("detailsTitle", HTMLInputElement),
    status: byId("detailsStatus", HTMLSelectElement),
    percent: byId("detailsPercent", HTMLElement),
    bar: byId("detailsBar", HTMLElement),
    mainDoneRow: byId("mainDoneRow", HTMLElement),
    mainDoneCheck: byId("mainDoneCheck", HTMLInputElement),
    subtasks: byId("detailsSubtasks", HTMLUListElement)
};

/** @type {import("./render.js").BoardHandlers} */
const boardHandlers = { onOpen: openDetails };

/** @type {import("./render.js").DetailsHandlers} */
const detailsHandlers = {
    onToggleSubtask: (subtaskId, done) => updateActiveTask(task => toggleSubtask(task, subtaskId, done)),
    onRemoveSubtask: subtaskId => updateActiveTask(task => removeSubtask(task, subtaskId))
};

/**
 * @param {string | null} id
 * @returns {Task | undefined}
 */
function getTask(id) {
    return tasks.find(task => task.id === id);
}

function commit() {
    saveTasks(tasks);
    renderBoard(tasks, boardHandlers);
    const task = getTask(activeTaskId);
    if (task) {
        renderDetails(task, detailsElements, detailsHandlers);
    }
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
 * @param {string} id
 */
function openDetails(id) {
    const task = getTask(id);
    if (!task) {
        return;
    }
    activeTaskId = id;
    detailsSubtaskInput.value = "";
    renderDetails(task, detailsElements, detailsHandlers);
    openModal(detailsModal, detailsElements.title);
}

onModalClose(detailsModal, () => {
    const [card] = queryAll(`.card[data-id="${activeTaskId}"]`, HTMLElement);
    activeTaskId = null;
    if (card) {
        card.focus();
    }
});

queryAll(".column-body", HTMLElement).forEach(body => {
    body.addEventListener("dragover", event => {
        event.preventDefault();
        body.classList.add("drag-over");
    });
    body.addEventListener("dragleave", event => {
        if (!(event.relatedTarget instanceof Node) || !body.contains(event.relatedTarget)) {
            body.classList.remove("drag-over");
        }
    });
    body.addEventListener("drop", event => {
        event.preventDefault();
        body.classList.remove("drag-over");
        const task = getTask(event.dataTransfer?.getData("text/plain") ?? null);
        if (!task || !body.dataset.drop) {
            return;
        }
        moveTask(task, body.dataset.drop);
        commit();
    });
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
    subtaskInput.value = "";
    draftSubtasks = [];
    refreshDrafts();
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
        subtaskInput.focus();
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
    tasks.push(createTask(title, draftSubtasks));
    commit();
    closeModal(newTaskModal);
});

detailsElements.mainDoneCheck.addEventListener("change", () => {
    updateActiveTask(task => setTaskDone(task, detailsElements.mainDoneCheck.checked));
});

detailsElements.status.addEventListener("change", () => {
    updateActiveTask(task => moveTask(task, detailsElements.status.value));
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

byId("deleteTaskBtn", HTMLButtonElement).addEventListener("click", () => {
    const task = getTask(activeTaskId);
    if (!task || !confirm(`Delete "${task.title}"?`)) {
        return;
    }
    tasks = tasks.filter(item => item.id !== task.id);
    commit();
    closeModal(detailsModal);
    newTaskButton.focus();
});

setupModals();
renderBoard(tasks, boardHandlers);
