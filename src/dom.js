/**
 * @template {Element} T
 * @param {string} id
 * @param {new () => T} type
 * @returns {T}
 */
export function byId(id, type) {
    const element = document.getElementById(id);
    if (!(element instanceof type)) {
        throw new Error(`Missing element #${id}`);
    }
    return element;
}

/**
 * @template {Element} T
 * @param {string} selector
 * @param {new () => T} type
 * @param {ParentNode} [root]
 * @returns {T}
 */
export function query(selector, type, root = document) {
    const element = root.querySelector(selector);
    if (!(element instanceof type)) {
        throw new Error(`Missing element ${selector}`);
    }
    return element;
}

/**
 * @template {Element} T
 * @param {string} selector
 * @param {new () => T} type
 * @param {ParentNode} [root]
 * @returns {T[]}
 */
export function queryAll(selector, type, root = document) {
    return [...root.querySelectorAll(selector)].filter(
        /** @returns {element is T} */ element => element instanceof type
    );
}

/**
 * @param {ParentNode} container
 * @param {string} selector
 * @param {number} y
 * @returns {HTMLElement | null}
 */
export function itemAfter(container, selector, y) {
    return (
        queryAll(selector, HTMLElement, container).find(element => {
            const rect = element.getBoundingClientRect();
            return y < rect.top + rect.height / 2;
        }) ?? null
    );
}
