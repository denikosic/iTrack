import { byId } from "./dom.js";
import { closeModal, onModalClose, openModal } from "./modals.js";

/**
 * @typedef {object} ConfirmOptions
 * @property {string} title
 * @property {string} message
 * @property {string} confirmLabel
 */

const modal = byId("confirmModal", HTMLElement);
const heading = byId("confirmHeading", HTMLElement);
const message = byId("confirmMessage", HTMLElement);
const confirmButton = byId("confirmActionBtn", HTMLButtonElement);

/** @type {((confirmed: boolean) => void) | null} */
let settle = null;

/**
 * @param {boolean} confirmed
 */
function finish(confirmed) {
    const resolve = settle;
    settle = null;
    resolve?.(confirmed);
}

confirmButton.addEventListener("click", () => {
    finish(true);
    closeModal(modal);
});

onModalClose(modal, () => finish(false));

/**
 * @param {ConfirmOptions} options
 * @returns {Promise<boolean>}
 */
export function confirmAction(options) {
    finish(false);
    heading.textContent = options.title;
    message.textContent = options.message;
    confirmButton.textContent = options.confirmLabel;
    openModal(modal, confirmButton);
    return new Promise(resolve => {
        settle = resolve;
    });
}
