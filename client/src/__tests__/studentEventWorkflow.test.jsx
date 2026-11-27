import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App.jsx";

vi.mock("socket.io-client", () => ({
  io: vi.fn(() => ({
    on: vi.fn(),
    off: vi.fn(),
    disconnect: vi.fn(),
  })),
}));

vi.mock("../assets/pages/User.jsx", () => ({
  default: function MockUser() {
    return <div data-testid="map-placeholder">Map</div>;
  },
}));

let createdMine = [];
let nextEventId = 900;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getRequestUrl(input) {
  if (typeof input === "string") return input;
  if (input instanceof Request) return input.url;
  return input.url;
}

function createFetchMock() {
  return vi.fn(async (input, init) => {
    const rawUrl = getRequestUrl(input);
    const u = new URL(
      rawUrl.startsWith("http") ? rawUrl : `http://localhost${rawUrl}`
    );
    const path = u.pathname;
    const method = (init?.method || "GET").toUpperCase();
    const search = u.searchParams;

    if (method === "POST" && path === "/api/auth/login") {
      return jsonResponse({
        token: "vitest-token",
        user: {
          id: 1,
          role: "student",
          name: "Vitest User",
          email: "vitest@case.edu",
        },
      });
    }

    if (method === "GET" && path === "/api/notifications") {
      return jsonResponse([]);
    }

    if (method === "GET" && path === "/api/profile") {
      return jsonResponse({ profilePicture: null, favorites: [] });
    }

    if (method === "GET" && path === "/api/event/mine") {
      return jsonResponse(createdMine);
    }

    if (method === "GET" && path === "/api/event") {
      return jsonResponse([]);
    }

    if (method === "GET" && path === "/api/facility") {
      return jsonResponse([{ id: 1, name: "Test Gym" }]);
    }

    if (method === "GET" && path === "/api/availability") {
      const date = search.get("date") || "2030-06-15";
      return jsonResponse([
        { start: `${date}T00:00:00`, end: `${date}T23:59:59` },
      ]);
    }

    if (method === "POST" && path === "/api/event") {
      const body = JSON.parse(init.body || "{}");
      const row = {
        id: nextEventId++,
        title: body.title,
        description: body.description || "",
        startTime: body.startTime,
        endTime: body.endTime,
        facilityName: "Test Gym",
        facilityId: Number(body.facilityId),
        status: "pending",
        userRole: "student",
        eventType: "user",
      };
      createdMine = [row];
      return jsonResponse({ id: row.id }, 201);
    }

    if (method === "PATCH" && path.includes("/api/notifications")) {
      return jsonResponse({ ok: true });
    }

    return new Response("Not mocked: " + path, { status: 404 });
  });
}

describe("Student workflow (mock HTTP)", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    createdMine = [];
    nextEventId = 900;
    globalThis.fetch = createFetchMock();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("logs in, submits an event request, and shows pending under My Upcoming Events", async () => {
    const user = userEvent.setup();
    render(<App />);

    await screen.findByRole("heading", { name: /welcome back/i });

    await user.type(screen.getByLabelText(/email/i), "vitest@case.edu");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await screen.findByTestId("map-placeholder");

    await user.click(screen.getByRole("link", { name: /^events$/i }));

    await screen.findByRole("heading", { name: /^my events$/i });
    expect(screen.getByText(/you have not created any events yet/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /submit event request/i }));

    await screen.findByRole("heading", { name: /create event/i });

    const form = document.querySelector("form.event-form");
    expect(form).toBeTruthy();

    await user.type(form.querySelector('input[name="title"]'), "Club Meeting");
    await user.selectOptions(form.querySelector('select[name="facilityId"]'), "1");

    const start = "2030-06-15T10:00";
    const end = "2030-06-15T11:00";
    await user.clear(form.querySelector('input[name="startTime"]'));
    await user.type(form.querySelector('input[name="startTime"]'), start);
    await user.clear(form.querySelector('input[name="endTime"]'));
    await user.type(form.querySelector('input[name="endTime"]'), end);

    await user.click(screen.getByRole("button", { name: /^create event$/i }));

    await screen.findByRole("heading", { name: /success/i });
    await user.click(screen.getByRole("button", { name: /^ok$/i }));

    await user.click(screen.getByRole("link", { name: /^events$/i }));

    await waitFor(() => {
      expect(screen.queryByText(/loading your events/i)).not.toBeInTheDocument();
    });

    const section = screen
      .getByRole("heading", { name: /my upcoming events/i })
      .closest(".events-section");
    expect(section).toBeTruthy();
    const card = within(section).getByText("Club Meeting").closest(".event-card");
    expect(card).toBeTruthy();
    expect(within(card).getByText("pending")).toBeInTheDocument();
  });
});
