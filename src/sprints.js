import { generateId } from "./model.js";

/**
 * @typedef {object} Sprint
 * @property {string} id
 * @property {string} name
 * @property {string} startDate
 * @property {string} endDate
 */

/** @typedef {Omit<Sprint, "id">} SprintFields */

/**
 * @typedef {object} SprintTiming
 * @property {"upcoming" | "active" | "ended"} state
 * @property {string} text
 */

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * @param {string} key
 * @returns {number}
 */
function parseDateKey(key) {
    const [year, month, day] = key.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
}

/**
 * @param {string} value
 * @returns {boolean}
 */
export function isDateKey(value) {
    if (!DATE_KEY.test(value)) {
        return false;
    }
    return new Date(parseDateKey(value)).toISOString().slice(0, 10) === value;
}

/**
 * @param {Date} [date]
 * @returns {string}
 */
export function toDateKey(date = new Date()) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * @param {string} from
 * @param {string} to
 * @returns {number}
 */
export function daysBetween(from, to) {
    return Math.round((parseDateKey(to) - parseDateKey(from)) / DAY_MS);
}

/**
 * @param {number} count
 * @returns {string}
 */
function days(count) {
    return count === 1 ? "1 day" : `${count} days`;
}

/**
 * @param {SprintFields} fields
 * @returns {string | null}
 */
export function validateSprint(fields) {
    if (!fields.name.trim()) {
        return "Sprint name is required.";
    }
    if (!isDateKey(fields.startDate) || !isDateKey(fields.endDate)) {
        return "Enter both dates as dd.mm.yyyy.";
    }
    if (fields.endDate < fields.startDate) {
        return "End date cannot be before the start date.";
    }
    return null;
}

/**
 * @param {SprintFields} fields
 * @param {() => string} [idFn]
 * @returns {Sprint}
 */
export function createSprint(fields, idFn = generateId) {
    return { id: idFn(), name: fields.name.trim(), startDate: fields.startDate, endDate: fields.endDate };
}

/**
 * @param {Sprint} sprint
 * @param {SprintFields} fields
 * @returns {Sprint}
 */
export function updateSprint(sprint, fields) {
    sprint.name = fields.name.trim();
    sprint.startDate = fields.startDate;
    sprint.endDate = fields.endDate;
    return sprint;
}

/**
 * @param {Sprint[]} sprints
 * @returns {Sprint[]}
 */
export function sortSprints(sprints) {
    return [...sprints].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate));
}

/**
 * @param {Sprint} sprint
 * @param {string} today
 * @returns {SprintTiming}
 */
export function sprintTiming(sprint, today) {
    const untilStart = daysBetween(today, sprint.startDate);
    if (untilStart > 0) {
        return { state: "upcoming", text: `Starts in ${days(untilStart)}` };
    }
    const untilEnd = daysBetween(today, sprint.endDate);
    if (untilEnd < 0) {
        return { state: "ended", text: `Ended ${days(-untilEnd)} ago` };
    }
    if (untilEnd === 0) {
        return { state: "active", text: "Due today" };
    }
    return { state: "active", text: `${days(untilEnd)} left` };
}

/**
 * @param {string} key
 * @returns {string}
 */
export function formatDateKey(key) {
    const [year, month, day] = key.split("-");
    return `${day}.${month}.${year}.`;
}

/**
 * @param {string} text
 * @returns {string | null}
 */
export function parseDateInput(text) {
    const match = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})\.?$/.exec(text.trim());
    if (!match) {
        return null;
    }
    const [, day, month, year] = match;
    const key = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    return isDateKey(key) ? key : null;
}

/**
 * @param {Sprint} sprint
 * @returns {string}
 */
export function formatSprintRange(sprint) {
    return `${formatDateKey(sprint.startDate)} – ${formatDateKey(sprint.endDate)}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * @param {Sprint} sprint
 * @returns {string}
 */
export function formatShortRange(sprint) {
    const [startYear, startMonth, startDay] = sprint.startDate.split("-").map(Number);
    const [endYear, endMonth, endDay] = sprint.endDate.split("-").map(Number);
    const end = `${endDay} ${MONTHS[endMonth - 1]}`;
    if (startYear !== endYear) {
        return `${startDay} ${MONTHS[startMonth - 1]} ${startYear} — ${end} ${endYear}`;
    }
    if (startMonth !== endMonth) {
        return `${startDay} ${MONTHS[startMonth - 1]} — ${end}`;
    }
    if (startDay === endDay) {
        return end;
    }
    return `${startDay} — ${end}`;
}

/**
 * @param {Sprint[]} sprints
 * @param {string} today
 * @returns {Sprint | null}
 */
export function defaultSprint(sprints, today) {
    const ordered = sortSprints(sprints);
    return (
        ordered.find(sprint => sprintTiming(sprint, today).state === "active") ??
        ordered.find(sprint => sprintTiming(sprint, today).state === "upcoming") ??
        ordered.at(-1) ??
        null
    );
}
