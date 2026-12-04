import "@testing-library/jest-dom/vitest";

// jsdom não implementa ResizeObserver, usado por Switch/Checkbox/RadioGroup do Radix dentro de formulários.
if (!("ResizeObserver" in globalThis)) {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
