import { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import "./Login.css";
import { Button, Card } from "../../components/ui";
import { useAuth } from "../../contexts/AuthContext";

function Login() {
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const { login, register, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || "/";

  useEffect(() => {
    if (!isAuthenticated) return;
    navigate(from, { replace: true });
  }, [isAuthenticated, from, navigate]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    const trimmedEmail = email.trim().toLowerCase();
    if (!isLoginMode && !trimmedEmail.endsWith("@case.edu")) {
      setError("Registration is limited to CWRU email addresses (@case.edu).");
      return;
    }
    setLoading(true);
    try {
      if (isLoginMode) {
        await login(email, password);
      } else {
        await register(email, password, name);
      }
      navigate(from, { replace: true });
    } catch (e) {
      setError(e.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  function switchMode() {
    setIsLoginMode((prev) => !prev);
    setEmail("");
    setPassword("");
    setName("");
    setError("");
  }

  function getHeaderTitle() {
    return isLoginMode ? "Welcome Back" : "Create Account";
  }
  function getHeaderSubtitle() {
    return isLoginMode ? "Sign in to your account" : "Join the campus community";
  }
  function getButtonText() {
    return isLoginMode ? "Sign In" : "Create Account";
  }

  if (isAuthenticated) {
    return null;
  }

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-header">
          <Link to="/" className="login-brand">
            <div className="login-logo">
              <img src="/cwru-logo.png" alt="CWRU Logo" height="80" />
            </div>
            <div className="login-brand-text">
              <span className="login-title">Get Space</span>
              <span className="login-subtitle">at Case</span>
            </div>
          </Link>
        </div>

        <Card variant="elevated" padding="large" className="login-card">
          <div className="login-card-header">
            <h1>{getHeaderTitle()}</h1>
            <p>{getHeaderSubtitle()}</p>
          </div>

          {error && <p className="login-error">{error}</p>}

          <form onSubmit={handleSubmit} className="login-form">
            {!isLoginMode && (
              <div className="form-group">
                <label htmlFor="name">Full Name</label>
                <input
                  type="text"
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  required
                />
              </div>
            )}
            <div className="form-group">
              <label htmlFor="email">Email</label>
              <input
                type="email"
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your.email@case.edu"
                required
                autoComplete="email"
              />
              {!isLoginMode && (
                <p className="login-hint">Sign up requires a CWRU email ending in @case.edu.</p>
              )}
            </div>
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <input
                type="password"
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                autoComplete={isLoginMode ? "current-password" : "new-password"}
              />
            </div>
            <Button type="submit" variant="primary" size="large" fullWidth disabled={loading}>
              {loading ? "Please wait..." : getButtonText()}
            </Button>
          </form>

          <p className="login-footer">
            {isLoginMode ? (
              <span>
                Don&apos;t have an account?{" "}
                <button type="button" className="switch-mode" onClick={switchMode}>
                  Sign up
                </button>
              </span>
            ) : (
              <span>
                Already have an account?{" "}
                <button type="button" className="switch-mode" onClick={switchMode}>
                  Sign in
                </button>
              </span>
            )}
          </p>
        </Card>
      </div>
    </div>
  );
}

export default Login;
