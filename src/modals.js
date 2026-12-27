import { queryAll } from "./dom.js";

const FOCUSABLE = "button, input, select, textarea, [href], [tabindex]:not([tabindex='-1'])";

/** @type {Map<HTMLElement, Element | null>} */
const returnFocus = new Map();
/** @type {Map<HTMLElement, Array<() => void>>} */
const closeListeners = new Map();

/**
 * @param {HTMLElement} modal
 * @returns {HTMLElement[]}
 */
function focusableElements(modal) {
    return queryAll(FOCUSABLE, HTMLElement, modal).filter(
        element => !element.hasAttribute("disabled") && element.offsetParent !== null
    );
}

/**
 * @param {HTMLElement} modal
 * @param {HTMLElement} [focusTarget]
 */
export function openModal(modal, focusTarget) {
    returnFocus.set(modal, document.activeElement);
    modal.classList.remove("hidden", "closing");
    const target = focusTarget || focusableElements(modal)[0];
    if (target) {
        target.focus();
    }
}

/**
 * @param {HTMLElement} modal
 * @returns {boolean}
 */
export function isModalOpen(modal) {
    return !modal.classList.contains("hidden") && !modal.classList.contains("closing");
}

/**
 * @param {HTMLElement} modal
 */
function hideAfterAnimation(modal) {
    modal.classList.add("closing");
    const animations = modal.getAnimations({ subtree: true });
    Promise.all(animations.map(animation => animation.finished)).then(
        () => {
            if (modal.classList.contains("closing")) {
                modal.classList.remove("closing");
                modal.classList.add("hidden");
            }
        },
        () => {}
    );
}

/**
 * @param {HTMLElement} modal
 */
export function closeModal(modal) {
    if (!isModalOpen(modal)) {
        return;
    }
    hideAfterAnimation(modal);
    (closeListeners.get(modal) || []).forEach(listener => listener());
    const previous = returnFocus.get(modal);
    returnFocus.delete(modal);
    if (previous instanceof HTMLElement && document.contains(previous)) {
        previous.focus();
    }
}

/**
 * @param {HTMLElement} modal
 * @param {() => void} listener
 */
export function onModalClose(modal, listener) {
    closeListeners.set(modal, [...(closeListeners.get(modal) || []), listener]);
}

/**
 * @param {HTMLElement} modal
 * @param {KeyboardEvent} event
 */
function trapFocus(modal, event) {
    const elements = focusableElements(modal);
    if (elements.length === 0) {
        return;
    }
    const first = elements[0];
    const last = elements[elements.length - 1];
    const active = document.activeElement;
    const outside = !(active instanceof HTMLElement) || !elements.includes(active);
    if (event.shiftKey && (active === first || outside)) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
    }
}

export function setupModals() {
    queryAll("[data-close]", HTMLButtonElement).forEach(button => {
        button.addEventListener("click", () => {
            const modal = button.closest(".modal");
            if (modal instanceof HTMLElement) {
                closeModal(modal);
            }
        });
    });

    queryAll(".modal", HTMLElement).forEach(modal => {
        modal.addEventListener("mousedown", event => {
            if (event.target === modal) {
                closeModal(modal);
            }
        });
    });

    document.addEventListener("keydown", event => {
        const modal = queryAll(".modal:not(.hidden):not(.closing)", HTMLElement).at(-1);
        if (!modal) {
            return;
        }
        if (event.key === "Escape") {
            closeModal(modal);
        } else if (event.key === "Tab") {
            trapFocus(modal, event);
        }
    });
}
