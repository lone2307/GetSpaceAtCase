import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { apiUrl, readJsonResponse } from "../../api.js";

const ROLE_OPTIONS = [
  { value: "student", label: "Student" },
  { value: "organizer", label: "Organizer" },
  { value: "faculty", label: "Faculty" },
  { value: "admin", label: "Administrator" },
];

const ROLE_FILTER_OPTIONS = [
  { value: "all", label: "All roles" },
  ...ROLE_OPTIONS,
];

const LIMIT_OPTIONS = [10, 25, 50, 100];

const SEARCH_DEBOUNCE_MS = 400;

function buildQuery(page, limit, q, roleFilter, sort, order) {
  const p = new URLSearchParams();
  p.set("page", String(page));
  p.set("limit", String(limit));
  if (q.trim()) p.set("q", q.trim());
  if (roleFilter && roleFilter !== "all") p.set("role", roleFilter);
  if (sort) p.set("sort", sort);
  if (order) p.set("order", order);
  return p.toString();
}

/** Server returns { users, total, page, limit, totalPages }; older handlers may return a bare array. */
function normalizeUsersListPayload(data) {
  if (Array.isArray(data)) {
    const n = data.length;
    return {
      users: data,
      total: n,
      page: 1,
      limit: n,
      totalPages: n === 0 ? 0 : 1,
    };
  }
  if (data && typeof data === "object" && Array.isArray(data.users)) {
    const total = Number(data.total);
    const totalPages = Number(data.totalPages);
    return {
      users: data.users,
      total: Number.isFinite(total) ? total : 0,
      page: Number(data.page) || 1,
      limit: Number(data.limit) || 25,
      totalPages: Number.isFinite(totalPages) ? totalPages : 0,
    };
  }
  return null;
}

export default function AdminUserRoles() {
  const { token, user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [totalPages, setTotalPages] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [sort, setSort] = useState("email");
  const [order, setOrder] = useState("asc");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingId, setSavingId] = useState(null);
  const [notice, setNotice] = useState("");
  const fetchIdRef = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadUsers = useCallback(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    const requestId = ++fetchIdRef.current;
    setError("");
    setLoading(true);
    const qs = buildQuery(page, limit, debouncedSearch, roleFilter, sort, order);
    const url = apiUrl(`/api/admin/users${qs ? `?${qs}` : ""}`);
    fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then(readJsonResponse)
      .then(({ ok, data, errorText, isHtml }) => {
        if (requestId !== fetchIdRef.current) return;
        if (isHtml || (errorText && !data)) {
          throw new Error(
            "Server returned a non-JSON response. Is the API running on port 3000?"
          );
        }
        if (!ok) {
          const msg = data?.message || data?.error || "Failed to load users";
          throw new Error(msg);
        }
        const payload = normalizeUsersListPayload(data);
        if (!payload) {
          throw new Error(
            "Invalid response from server. Restart the API so GET /api/admin/users returns { users, total, … }."
          );
        }
        const tp = payload.totalPages;
        if (tp > 0 && page > tp) {
          setPage(tp);
          return;
        }
        setUsers(payload.users);
        setTotal(payload.total);
        setTotalPages(tp);
        setLoading(false);
      })
      .catch((err) => {
        if (requestId !== fetchIdRef.current) return;
        setError(err.message || "Failed to load users");
        setUsers([]);
        setTotal(0);
        setTotalPages(0);
        setLoading(false);
      });
  }, [token, page, limit, debouncedSearch, roleFilter, sort, order]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  function handleRoleChange(targetUser, newRole) {
    if (targetUser.role === newRole) return;
    setNotice("");
    setSavingId(targetUser.id);
    fetch(apiUrl(`/api/admin/users/${targetUser.id}`), {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ role: newRole }),
    })
      .then(readJsonResponse)
      .then(({ ok, data, errorText, isHtml }) => {
        if (isHtml || (errorText && !data)) {
          throw new Error(
            "Server returned a non-JSON response. Is the API running on port 3000?"
          );
        }
        if (!ok) {
          throw new Error(data?.message || data?.error || "Update failed");
        }
        const role = data?.user?.role || newRole;
        setUsers((prev) =>
          prev.map((u) => (u.id === targetUser.id ? { ...u, role } : u))
        );
        setNotice(
          `Updated ${targetUser.email} to ${role}. They must sign in again for a fresh token.`
        );
      })
      .catch((err) => {
        setNotice(err.message || "Update failed");
      })
      .finally(() => {
        setSavingId(null);
      });
  }

  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  return (
    <section className="admin-user-roles">
      <h2>User roles</h2>
      <p className="admin-user-roles-hint">
        Promote users to <strong>Organizer</strong> or <strong>Faculty</strong>, or assign{" "}
        <strong>Administrator</strong>. Users keep their old permissions until they log in again
        (new JWT).
      </p>

      <div className="admin-user-roles-toolbar">
        <label className="admin-user-roles-field">
          <span className="admin-user-roles-label">Search</span>
          <input
            type="search"
            className="admin-user-roles-search"
            placeholder="Email or name"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Search users by email or name"
          />
        </label>
        <label className="admin-user-roles-field">
          <span className="admin-user-roles-label">Role</span>
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by role"
          >
            {ROLE_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <label className="admin-user-roles-field">
          <span className="admin-user-roles-label">Sort</span>
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            aria-label="Sort by column"
          >
            <option value="email">Email</option>
            <option value="name">Name</option>
            <option value="role">Role</option>
          </select>
        </label>
        <label className="admin-user-roles-field">
          <span className="admin-user-roles-label">Order</span>
          <select
            value={order}
            onChange={(e) => {
              setOrder(e.target.value);
              setPage(1);
            }}
            aria-label="Sort order"
          >
            <option value="asc">A–Z</option>
            <option value="desc">Z–A</option>
          </select>
        </label>
        <label className="admin-user-roles-field">
          <span className="admin-user-roles-label">Rows</span>
          <select
            value={limit}
            onChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(1);
            }}
            aria-label="Rows per page"
          >
            {LIMIT_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="admin-user-roles-error">{error}</p>}
      {notice && <p className="admin-user-roles-notice">{notice}</p>}

      <div className={`admin-user-roles-table-wrap${loading ? " admin-user-roles-table-loading" : ""}`}>
        <table>
          <thead>
            <tr>
              <th>Email</th>
              <th>Name</th>
              <th>Role</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={3} className="admin-user-roles-skeleton">
                  Loading users…
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={3} className="admin-user-roles-empty">
                  {debouncedSearch || roleFilter !== "all"
                    ? "No users match your filters."
                    : "No users yet."}
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id}>
                  <td>{u.email}</td>
                  <td>{u.name}</td>
                  <td>
                    <select
                      value={u.role}
                      disabled={savingId === u.id}
                      onChange={(e) => handleRoleChange(u, e.target.value)}
                      aria-label={`Role for ${u.email}`}
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {currentUser?.id === u.id && (
                      <span className="admin-user-roles-you"> (you)</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && total > 0 && (
        <div className="admin-user-roles-pagination" role="navigation" aria-label="Pagination">
          <span className="admin-user-roles-range">
            Showing {start}–{end} of {total}
          </span>
          <div className="admin-user-roles-page-buttons">
            <button
              type="button"
              className="admin-user-roles-page-btn"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="admin-user-roles-page-indicator">
              Page {page}
              {totalPages > 0 ? ` of ${totalPages}` : ""}
            </span>
            <button
              type="button"
              className="admin-user-roles-page-btn"
              disabled={totalPages === 0 || page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
