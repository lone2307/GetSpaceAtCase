/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: "node",
  setupFiles: ["<rootDir>/jest.setup.js"],
  setupFilesAfterEnv: ["<rootDir>/jest.setup.after.js"],

  // Measure API / routing layer only (not server bootstrap, DB init, or one-off scripts).
  collectCoverageFrom: [
    "routes/**/*.js",
    "config/**/*.js",
    "rbac.js",
  ],
  coveragePathIgnorePatterns: ["/node_modules/", "\\.test\\.js$"],

  coverageDirectory: "coverage",
  coverageReporters: ["text", "text-summary", "lcov", "html"],

  // Fail CI / pre-submit if coverage regresses. Tune upward as you add tests.
  coverageThreshold: {
    global: {
      statements: 80,
      branches: 65,
      lines: 80,
      functions: 85,
    },
  },
};
