import "@testing-library/jest-dom/vitest";

// jsdom: Leaflet / maps and some UI libs expect ResizeObserver
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
