import { defineConfig } from "vitest/config";

export default defineConfig({
    base: "./",
    test: {
        include: ["tests/unit/**/*.test.js"],
        coverage: {
            include: ["src/model.js", "src/storage.js", "src/sprints.js", "src/filters.js"],
            reporter: ["text", "html"]
        }
    }
});
