import React, { createContext, useContext, useState, useCallback } from "react";
import { apiUrl } from "../api";

const AuthContext = createContext(null);

// Key for localStorage
const AUTH_TOKEN_KEY = "authToken";
const USER_KEY = "user";

// Retrieve stored user if available
function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Wrapper function for storing auth info, role, etc
export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(AUTH_TOKEN_KEY) || "");
  const [user, setUser] = useState(getStoredUser);

  // Handle login
  const login = useCallback(async (email, password) => {

    // Post request to server-side
    const res = await fetch(apiUrl("/api/auth/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    // Wait for server response
    const data = await res.json().catch(() => ({}));

    // Handle response retrieve fail
    if (!res.ok) {
      throw new Error(data.message || "Login failed");
    }

    // Save Auth key
    localStorage.setItem(AUTH_TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
  }, []);

  // Handle registration, indentical to login but with different route call
  const register = useCallback(async (email, password, name) => {

    // Post request to server-side
    const res = await fetch(apiUrl("/api/auth/register"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, name }),
    });

    // Wait for server response
    const data = await res.json().catch(() => ({}));

    // Handle reponse retrieve fail
    if (!res.ok) {
      throw new Error(data.message || "Registration failed");
    }

    // Automatically log in and save Auth key
    localStorage.setItem(AUTH_TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
  }, []);

  // Handle log out
  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken("");
    setUser(null);
  }, []);

  // Global variable for when calling useAuth()
  const value = {
    token,
    user,
    role: user?.role ?? "",
    isAuthenticated: !!token,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}