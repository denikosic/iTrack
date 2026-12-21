import { byId, queryAll } from "./dom.js";

/**
 * @typedef {object} MenuItem
 * @property {string} label
 * @property {() => void} action
 * @property {boolean} [danger]
 * @property {boolean} [separatorBefore]
 * @property {boolean} [selected]
 */

/**
 * @typedef {object} MenuOptions
 * @property {string} label
 * @property {"start" | "end"} [align]
 */

const menu = byId("cardMenu", HTMLElement);

/** @type {HTMLElement | null} */
let anchor = null;
/** @type {"start" | "end"} */
let alignment = "end";

/**
 * @returns {HTMLButtonElement[]}
 */
function menuButtons() {
    return queryAll("button", HTMLButtonElement, menu);
}

/**
 * @param {boolean} restoreFocus
 */
export function closeMenu(restoreFocus = false) {
    if (menu.classList.contains("hidden")) {
        return;
    }
    menu.classList.add("hidden");
    menu.replaceChildren();
    if (anchor) {
        anchor.setAttribute("aria-expanded", "false");
        if (restoreFocus && document.contains(anchor)) {
            anchor.focus();
        }
    }
    anchor = null;
}

/**
 * @returns {boolean}
 */
export function isMenuOpen() {
    return !menu.classList.contains("hidden");
}

function position() {
    if (!anchor) {
        return;
    }
    const rect = anchor.getBoundingClientRect();
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    const preferred = alignment === "start" ? rect.left : rect.right - width;
    const left = Math.max(8, Math.min(preferred, window.innerWidth - width - 8));
    const below = rect.bottom + 4;
    const top = below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 4) : below;
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.classList.toggle("above", top < rect.top);
}

/**
 * @param {HTMLElement} target
 * @param {MenuItem[]} items
 * @param {MenuOptions} options
 */
export function openMenu(target, items, options) {
    const wasSameAnchor = anchor === target;
    closeMenu();
    if (wasSameAnchor) {
        return;
    }
    anchor = target;
    alignment = options.align ?? "end";
    menu.setAttribute("aria-label", options.label);
    anchor.setAttribute("aria-expanded", "true");
    items.forEach(item => {
        if (item.separatorBefore) {
            const separator = document.createElement("div");
            separator.className = "menu-separator";
            separator.setAttribute("role", "separator");
            menu.appendChild(separator);
        }
        const button = document.createElement("button");
        button.type = "button";
        button.className = item.danger ? "menu-item danger" : "menu-item";
        if (item.selected === undefined) {
            button.setAttribute("role", "menuitem");
        } else {
            button.setAttribute("role", "menuitemradio");
            button.setAttribute("aria-checked", String(item.selected));
        }
        button.tabIndex = -1;
        button.textContent = item.label;
        button.addEventListener("click", () => {
            closeMenu();
            item.action();
        });
        menu.appendChild(button);
    });
    menu.classList.remove("hidden");
    position();
    const buttons = menuButtons();
    (buttons.find(button => button.getAttribute("aria-checked") === "true") ?? buttons[0])?.focus();
}

/**
 * @param {number} step
 */
function moveFocus(step) {
    const buttons = menuButtons();
    const index = buttons.findIndex(button => button === document.activeElement);
    const next = (index + step + buttons.length) % buttons.length;
    buttons[next]?.focus();
}

export function setupMenu() {
    document.addEventListener("mousedown", event => {
        if (!isMenuOpen() || !(event.target instanceof Node)) {
            return;
        }
        if (!menu.contains(event.target) && !anchor?.contains(event.target)) {
            closeMenu();
        }
    });

    menu.addEventListener("keydown", event => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            moveFocus(1);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            moveFocus(-1);
        } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            closeMenu(true);
        } else if (event.key === "Tab") {
            closeMenu(true);
        }
    });

    window.addEventListener("resize", () => closeMenu());
    document.addEventListener("scroll", () => closeMenu(), true);
}
