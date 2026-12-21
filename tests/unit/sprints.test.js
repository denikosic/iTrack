import { describe, expect, it } from "vitest";
import {
    createSprint,
    daysBetween,
    defaultSprint,
    formatDateKey,
    formatShortRange,
    formatSprintRange,
    isDateKey,
    parseDateInput,
    sortSprints,
    sprintTiming,
    toDateKey,
    updateSprint,
    validateSprint
} from "../../src/sprints.js";

/** @typedef {import("../../src/sprints.js").Sprint} Sprint */

/**
 * @param {string} startDate
 * @param {string} endDate
 * @param {string} [id]
 * @returns {Sprint}
 */
function sprint(startDate, endDate, id = "sp") {
    return { id, name: "Sprint", startDate, endDate };
}

describe("date helpers", () => {
    it("recognises real calendar dates only", () => {
        expect(isDateKey("2026-12-21")).toBe(true);
        expect(isDateKey("2026-02-30")).toBe(false);
        expect(isDateKey("21.12.2026")).toBe(false);
        expect(isDateKey("")).toBe(false);
    });

    it("formats local dates as keys", () => {
        expect(toDateKey(new Date(2026, 0, 5))).toBe("2026-01-05");
        expect(isDateKey(toDateKey())).toBe(true);
    });

    it("counts days between keys across months and years", () => {
        expect(daysBetween("2026-12-21", "2027-01-03")).toBe(13);
        expect(daysBetween("2026-03-01", "2026-02-27")).toBe(-2);
    });

    it("formats dates and ranges for display", () => {
        expect(formatDateKey("2026-12-21")).toBe("21.12.2026.");
        expect(formatSprintRange(sprint("2026-12-21", "2027-01-03"))).toBe("21.12.2026. – 03.01.2027.");
    });

    it("parses dates typed as day, month and year", () => {
        expect(parseDateInput("21.12.2026.")).toBe("2026-12-21");
        expect(parseDateInput(" 1.2.2027 ")).toBe("2027-02-01");
        expect(parseDateInput("31/01/2027")).toBe("2027-01-31");
        expect(parseDateInput("05-03-2030")).toBe("2030-03-05");
    });

    it("rejects malformed or impossible dates", () => {
        expect(parseDateInput("30.02.2026")).toBeNull();
        expect(parseDateInput("2026-12-21")).toBeNull();
        expect(parseDateInput("")).toBeNull();
    });
});

describe("formatShortRange", () => {
    it("shortens ranges within one month", () => {
        expect(formatShortRange(sprint("2026-12-17", "2026-12-21"))).toBe("17 — 21 Dec");
    });

    it("shows both months when they differ", () => {
        expect(formatShortRange(sprint("2026-11-28", "2026-12-04"))).toBe("28 Nov — 4 Dec");
    });

    it("shows years when they differ", () => {
        expect(formatShortRange(sprint("2026-12-28", "2027-01-03"))).toBe("28 Dec 2026 — 3 Jan 2027");
    });

    it("shows a single day once", () => {
        expect(formatShortRange(sprint("2026-12-21", "2026-12-21"))).toBe("21 Dec");
    });
});

describe("validateSprint", () => {
    it("accepts a valid sprint", () => {
        expect(validateSprint({ name: "Sprint 1", startDate: "2026-12-21", endDate: "2026-12-21" })).toBeNull();
    });

    it("requires a name", () => {
        expect(validateSprint({ name: "  ", startDate: "2026-12-21", endDate: "2026-12-30" })).toMatch(/name/);
    });

    it("requires both dates", () => {
        expect(validateSprint({ name: "S", startDate: "", endDate: "2026-12-30" })).toMatch(/dd\.mm\.yyyy/);
    });

    it("rejects an end date before the start date", () => {
        expect(validateSprint({ name: "S", startDate: "2026-12-21", endDate: "2026-12-20" })).toMatch(/before/);
    });
});

describe("createSprint and updateSprint", () => {
    it("trim the name", () => {
        const created = createSprint({ name: " Sprint 1 ", startDate: "2026-12-21", endDate: "2027-01-03" }, () => "x");
        expect(created).toEqual({ id: "x", name: "Sprint 1", startDate: "2026-12-21", endDate: "2027-01-03" });
        updateSprint(created, { name: " Sprint A ", startDate: "2027-01-04", endDate: "2027-01-17" });
        expect(created).toEqual({ id: "x", name: "Sprint A", startDate: "2027-01-04", endDate: "2027-01-17" });
    });

    it("generate ids by default", () => {
        expect(createSprint({ name: "S", startDate: "2026-12-21", endDate: "2026-12-22" }).id).not.toBe("");
    });
});

describe("sortSprints", () => {
    it("orders by start date, then end date, without mutating", () => {
        const input = [
            sprint("2027-01-04", "2027-01-17", "c"),
            sprint("2026-12-21", "2027-01-03", "b"),
            sprint("2026-12-21", "2026-12-28", "a")
        ];
        expect(sortSprints(input).map(item => item.id)).toEqual(["a", "b", "c"]);
        expect(input[0].id).toBe("c");
    });
});

describe("sprintTiming", () => {
    const current = sprint("2026-12-21", "2027-01-03");

    it("describes an upcoming sprint", () => {
        expect(sprintTiming(current, "2026-12-20")).toEqual({ state: "upcoming", text: "Starts in 1 day" });
        expect(sprintTiming(current, "2026-12-18").text).toBe("Starts in 3 days");
    });

    it("describes an active sprint", () => {
        expect(sprintTiming(current, "2026-12-21")).toEqual({ state: "active", text: "13 days left" });
        expect(sprintTiming(current, "2027-01-02").text).toBe("1 day left");
        expect(sprintTiming(current, "2027-01-03").text).toBe("Due today");
    });

    it("marks a sprint past its deadline as ended", () => {
        expect(sprintTiming(current, "2027-01-04")).toEqual({ state: "ended", text: "Ended 1 day ago" });
        expect(sprintTiming(current, "2027-01-10").text).toBe("Ended 7 days ago");
    });
});

describe("defaultSprint", () => {
    const past = sprint("2026-11-01", "2026-11-14", "past");
    const current = sprint("2026-12-15", "2026-12-28", "current");
    const next = sprint("2027-01-05", "2027-01-18", "next");
    const later = sprint("2027-02-01", "2027-02-14", "later");

    it("prefers the active sprint", () => {
        expect(defaultSprint([later, past, current, next], "2026-12-21")?.id).toBe("current");
    });

    it("falls back to the nearest upcoming sprint", () => {
        expect(defaultSprint([later, past, next], "2026-12-21")?.id).toBe("next");
    });

    it("falls back to the latest sprint when all have ended", () => {
        expect(defaultSprint([current, past], "2027-03-01")?.id).toBe("current");
    });

    it("returns null without sprints", () => {
        expect(defaultSprint([], "2026-12-21")).toBeNull();
    });
});
