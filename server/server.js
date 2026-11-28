const path = require("path");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { normalizeRole } = require("./rbac.js");
dotenv.config({ path: path.join(__dirname, ".env") });

const { getJwtSecret } = require("./config/jwtSecret");

// Use shared db (creates data/database.db and init tables)
const db = require("./db.js");

// Auth routes
const authRoutes = require("./routes/auth.js");
const requireAuth = authRoutes.requireAuth;
const requireStaff = authRoutes.requireStaff;
const requireFaculty = authRoutes.requireFaculty;

// Protected API routes
const facilityRouter = require("./routes/facilities.js");
const eventRouter = require("./routes/events.js");
const getEventsRoutes = require("./routes/getEvents.js");
const notificationRouter = require("./routes/notifications.js");
const availabilityRouter = require("./routes/availability.js");
const slotsRouter = require("./routes/slots.js");
const busyStatusRouter = require("./routes/busyStatus.js");
const profileRouter = require("./routes/profile.js");
const adminUsersRouter = require("./routes/adminUsers.js");
const getEventsSchedule = require("./routes/getSchedule");

const { facultyRouter: conflictReportsFaculty, adminRouter: conflictReportsAdmin } = require("./routes/conflictReports.js");

// Express init + socket.io setup
const app = express();
const server = http.createServer(app);
const clientOrigin =
  process.env.CLIENT_ORIGIN ||
  (process.env.NODE_ENV === "production"
    ? "https://getspaceatcase.vercel.app"
    : "http://localhost:5173");

const io = new Server(server, {
  cors: {
    origin: clientOrigin,
    credentials: true,
  },
});

// Store io on app so routes can use it
app.set("io", io);

app.use(express.json());
app.use(cors({
  origin: clientOrigin,
  credentials: true,
}));

// Serve profile pictures and other static files from data directory
app.use("/data", express.static(path.join(__dirname, "data")));

// Check JWT when a socket connects
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) return next(new Error("Authentication required"));

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const role = normalizeRole(decoded.role) || decoded.role;
    socket.user = { id: decoded.userId, email: decoded.email, role };
    next();
  } catch {
    next(new Error("Invalid token"));
  }
});

// Handle socket connections
io.on("connection", (socket) => {
  const { id, role } = socket.user;
  console.log(`Socket connected: user ${id} (${role})`);

  // Put user in their own room + role room (for targeted + broadcast events)
  socket.join(`user:${id}`);
  if (role === "admin") socket.join("role:admin");
  if (role === "faculty") socket.join("role:faculty");

  // Let clients join a facility room so they get live updates
  socket.on("facility:join", (facilityId) => {
    socket.join(`facility:${facilityId}`);
  });

  socket.on("facility:leave", (facilityId) => {
    socket.leave(`facility:${facilityId}`);
  });

  socket.on("disconnect", () => {
    console.log(`Socket disconnected: user ${id}`);
  });
});

// Public auth routes (no auth required)
app.use("/api/auth", authRoutes);

// Protected API routes
app.use("/api/event", requireAuth, eventRouter);
// Plural alias (client uses /api/events/... e.g. attend); same router as /api/event
app.use("/api/events", requireAuth, eventRouter);
app.use("/api/facility", requireAuth, facilityRouter);
app.use("/api/notifications", requireAuth, notificationRouter);
app.use("/api/profile", requireAuth, profileRouter);
app.use("/api/admin/users", requireAuth, requireStaff, adminUsersRouter);
app.use("/api/faculty/conflict-reports", requireAuth, requireFaculty, conflictReportsFaculty);
app.use("/api/admin/conflict-reports", requireAuth, requireStaff, conflictReportsAdmin);

app.use("/routes/getEvents", getEventsRoutes);
app.use("/api/getSchedule", getEventsSchedule);
app.use("/api/availability", requireAuth, availabilityRouter);
app.use("/api/slots", requireAuth, slotsRouter);
app.use("/api/busy-status", requireAuth, busyStatusRouter);

app.get("/", (req, res) => {
  res.send("Server is running");
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
