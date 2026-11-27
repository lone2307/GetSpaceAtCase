import { HashRouter as Router, Routes, Route } from "react-router-dom";

// Authentication
import { AuthProvider } from "./contexts/AuthContext";
import { SocketProvider } from "./contexts/SocketContext";
import { NotificationProvider } from "./contexts/NotificationContext";
import { SystemDialogProvider } from "./contexts/SystemDialogContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AdminRoute } from "./components/AdminRoute";
import { FacultyRoute } from "./components/FacultyRoute";

import Layout, { LayoutFullscreen } from "./components/Layout.jsx";
import User from "./assets/pages/User.jsx";
import FacilitiesList from "./assets/pages/FacilitiesList.jsx";
import FacilityDetail from "./assets/pages/FacilityDetail.jsx";
import Events from "./assets/pages/Events.jsx";
import Login from "./assets/pages/Login.jsx";
import AdminDashboard from "./assets/pages/AdminDashboard.jsx";
import EventForm from "./assets/pages/EventForm";
import ReportConflict from "./assets/pages/ReportConflict.jsx";
import Profile from "./assets/pages/Profile.jsx";

function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <NotificationProvider>
          <SystemDialogProvider>
            <Router>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route element={<ProtectedRoute />}>
                  <Route element={<LayoutFullscreen />}>
                    <Route path="/" element={<User />} />
                  </Route>
                  <Route element={<Layout />}>
                    <Route path="/facilities" element={<FacilitiesList />} />
                    <Route path="/facility/:id" element={<FacilityDetail />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/events" element={<Events />} />
                    <Route path="/event-request" element={<EventForm />} />
                    <Route element={<FacultyRoute />}>
                      <Route path="/faculty/report-conflict" element={<ReportConflict />} />
                    </Route>
                    <Route element={<AdminRoute />}>
                      <Route path="/admin" element={<AdminDashboard />} />
                    </Route>
                  </Route>
                </Route>
              </Routes>
            </Router>
          </SystemDialogProvider>
        </NotificationProvider>
      </SocketProvider>
    </AuthProvider>
  );
}

export default App;
