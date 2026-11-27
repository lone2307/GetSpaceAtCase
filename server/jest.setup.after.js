/**
 * Quiet expected console noise: routes log console.error on mocked DB failures,
 * and some paths log success (e.g. profile picture). Tests still fail on assertions.
 */
beforeEach(() => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
  console.log.mockRestore();
  console.warn.mockRestore();
});
