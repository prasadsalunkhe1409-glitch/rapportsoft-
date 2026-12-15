import "./Login.css";
import { useState } from "react";
import { useGoogleLogin } from "@react-oauth/google";
import {
  FaEnvelope,
  FaLock,
  FaEye,
  FaEyeSlash,
} from "react-icons/fa";
import { FcGoogle } from "react-icons/fc";
import API from "../api";

const onAuthenticated = () => window.dispatchEvent(new Event("auth-changed"));

const getLoginMessage = (role) => {
  const roleNames = {
    admin: "Administrator",
    manager: "Manager",
    employee: "Employee",
    viewer: "Viewer",
  };
  const roleName = roleNames[role] || "Employee";
  const article = roleName === "Administrator" || roleName === "Employee" ? "an" : "a";
  return `You are logged in as ${article} ${roleName}.`;
};

function Login() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetMessage, setResetMessage] = useState("");
  const [resetUrl, setResetUrl] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    role: "employee",
  });

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleAuthSubmit = async (event) => {
    event.preventDefault();
    setAuthLoading(true);
    setAuthMessage("");
    setAuthError("");

    if (isSignUp && formData.password !== confirmPassword) {
      setAuthError("Passwords do not match.");
      setAuthLoading(false);
      return;
    }

    try {
      if (isSignUp) {
        const response = await API.post("/auth/register", {
          name: formData.name.trim(),
          email: formData.email.trim(),
          password: formData.password,
          role: formData.role,
        });
        setAuthMessage(response.data.message || "Account created. You can now sign in.");
        setIsSignUp(false);
        setConfirmPassword("");
        setFormData((current) => ({ ...current, name: "", password: "" }));
      } else {
        const res = await API.post("/auth/login", {
          email: formData.email.trim(),
          password: formData.password,
          role: formData.role,
        });
        localStorage.setItem("token", res.data.token);
        setAuthMessage(getLoginMessage(res.data.user.role));
        onAuthenticated();
      }
    } catch (error) {
      setAuthError(error.response?.data?.message || (isSignUp ? "Sign up failed." : "Login failed."));
    } finally {
      setAuthLoading(false);
    }
  };

  const toggleAuthMode = () => {
    setIsSignUp((current) => !current);
    setShowPassword(false);
    setConfirmPassword("");
    setAuthMessage("");
    setAuthError("");
  };

  const handleGoogleSuccess = async (tokenResponse) => {
    try {
      const res = await API.post("/auth/google", {
        accessToken: tokenResponse.access_token,
        role: formData.role,
      });
      localStorage.setItem("token", res.data.token);
      setAuthError("");
      setAuthMessage(getLoginMessage(res.data.user.role));
      onAuthenticated();
    } catch (error) {
      setAuthMessage("");
      setAuthError(error.response?.data?.message || "Google sign-in failed");
    }
  };

  const handleForgotPassword = async (event) => {
    event.preventDefault();
    setResetLoading(true);
    setResetMessage("");
    setResetUrl("");
    setResetError("");

    try {
      const response = await API.post("/auth/forgot-password", { email: resetEmail });
      setResetMessage(response.data.message);
      setResetUrl(response.data.resetUrl || "");
    } catch (error) {
      setResetError(error.response?.data?.message || "Unable to send a reset email right now.");
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="login-container">

      {/* Left Side */}

      <div className="left-panel">

        <div className="brand">

          <h1>RapportSoft</h1>

          <p>
            Build smarter applications with modern
            MERN Stack Development.
          </p>

        </div>

      </div>

      {/* Right Side */}

      <div className="right-panel">

        <div className="login-card">

          <h2>{isSignUp ? "Create your account" : "Welcome Back 👋"}</h2>

          <p className="subtitle">
            {isSignUp ? "Sign up to get started with RapportSoft." : "Login to continue your journey."}
          </p>

          <form onSubmit={handleAuthSubmit}>
          {isSignUp && (
            <div className="input-group">
              <input
                type="text"
                name="name"
                placeholder="Full Name"
                autoComplete="name"
                minLength={2}
                required
                value={formData.name}
                onChange={handleChange}
              />
            </div>
          )}

          {isSignUp && (
            <div className="role-field">
              <label htmlFor="signup-role">Company role</label>
              <select
                id="signup-role"
                name="role"
                value={formData.role}
                onChange={handleChange}
                required
              >
                <option value="employee">Employee</option>
                <option value="manager">Manager</option>
                <option value="viewer">Viewer</option>
              </select>
              <small>Administrator access is assigned by an existing administrator.</small>
            </div>
          )}

          {/* Email */}

          {!isSignUp && (
            <div className="role-field">
              <label htmlFor="login-role">Company role</label>
              <select
                id="login-role"
                name="role"
                value={formData.role}
                onChange={handleChange}
                required
              >
                <option value="admin">Administrator</option>
                <option value="manager">Manager</option>
                <option value="employee">Employee</option>
                <option value="viewer">Viewer</option>
              </select>
              <small>Choose the role assigned to your account.</small>
            </div>
          )}

          <div className="input-group">

            <FaEnvelope className="icon" />

            <input
              type="email"
              name="email"
              placeholder="Email Address"
              autoComplete="email"
              required
              value={formData.email}
              onChange={handleChange}
            />

          </div>

          {/* Password */}

          <div className="input-group">

            <FaLock className="icon" />

            <input
              type={showPassword ? "text" : "password"}
              name="password"
              placeholder={isSignUp ? "Password (at least 8 characters)" : "Password"}
              autoComplete={isSignUp ? "new-password" : "current-password"}
              minLength={isSignUp ? 8 : undefined}
              required
              value={formData.password}
              onChange={handleChange}
            />

            <span
              className="eye"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? (
                <FaEyeSlash />
              ) : (
                <FaEye />
              )}
            </span>

          </div>

          {isSignUp && (
            <div className="input-group">
              <FaLock className="icon" />
              <input
                type="password"
                name="confirmPassword"
                placeholder="Confirm Password"
                autoComplete="new-password"
                minLength={8}
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </div>
          )}

          {!isSignUp && (
          <div className="options">

            <label>

              <input type="checkbox" />

              Remember Me

            </label>

            <button type="button" className="text-link" onClick={() => {
              setResetEmail(formData.email);
              setResetMessage("");
              setResetUrl("");
              setResetError("");
              setForgotPasswordOpen(true);
            }}>
              Forgot Password?
            </button>

          </div>
          )}

          {authMessage && <p className="auth-feedback success" role="status">{authMessage}</p>}
          {authError && <p className="auth-feedback error" role="alert">{authError}</p>}

          <button className="login-btn" type="submit" disabled={authLoading}>
            {authLoading ? (isSignUp ? "Creating account…" : "Signing in…") : (isSignUp ? "Create Account" : "Sign In")}
          </button>
          </form>

          {!isSignUp && <>
          <div className="divider">
            <span>OR</span>
          </div>

          {/* Google */}

          {googleClientId ? (
            <GoogleSignInButton onSuccess={handleGoogleSuccess} />
          ) : (
            <button className="google-btn" type="button" disabled title="Set VITE_GOOGLE_CLIENT_ID to enable Google sign-in">
              <FcGoogle size={22} />
              Continue with Google
            </button>
          )}
          </>}

          <p className="signup">

            {isSignUp ? "Already have an account?" : "Don't have an account?"}
            <button type="button" className="signup-link" onClick={toggleAuthMode}>
              {isSignUp ? " Sign In" : " Sign Up"}
            </button>

          </p>

        </div>

        {forgotPasswordOpen && (
          <div className="modal-backdrop" onClick={() => setForgotPasswordOpen(false)}>
            <section
              className="forgot-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="forgot-title"
              onClick={(event) => event.stopPropagation()}
            >
              <button className="modal-close" type="button" aria-label="Close" onClick={() => setForgotPasswordOpen(false)}>
                ×
              </button>
              <h2 id="forgot-title">Reset your password</h2>
              <p>Enter your account email and we’ll send you a secure password reset link.</p>
              <form onSubmit={handleForgotPassword}>
                <label className="modal-label" htmlFor="reset-email">Email address</label>
                <input
                  id="reset-email"
                  className="modal-input"
                  type="email"
                  autoComplete="email"
                  required
                  value={resetEmail}
                  onChange={(event) => setResetEmail(event.target.value)}
                />
                {resetMessage && <p className="form-feedback success" role="status">{resetMessage}</p>}
                {resetUrl && <a className="dev-reset-link" href={resetUrl}>Open password reset page</a>}
                {resetError && <p className="form-feedback error" role="alert">{resetError}</p>}
                <button className="login-btn modal-submit" type="submit" disabled={resetLoading}>
                  {resetLoading ? "Sending…" : "Send reset link"}
                </button>
              </form>
            </section>
          </div>
        )}

      </div>

    </div>
  );
}

function GoogleSignInButton({ onSuccess }) {
  const startGoogleLogin = useGoogleLogin({
    onSuccess,
    onError: () => alert("Google sign-in failed. Please try again."),
  });

  return (
    <button className="google-btn" type="button" onClick={() => startGoogleLogin()}>
      <FcGoogle size={22} />
      Continue with Google
    </button>
  );
}

export default Login;