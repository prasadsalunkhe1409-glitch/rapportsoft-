import { useState } from "react";
import API from "../api";
import "./Login.css";

function ResetPassword({ token }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await API.post("/auth/reset-password", { token, password });
      setMessage(response.data.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to reset your password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="reset-page">
      <section className="reset-card">
        <h1>Choose a new password</h1>
        <p>Use at least 8 characters for your new password.</p>
        <form onSubmit={handleSubmit}>
          <label className="modal-label" htmlFor="new-password">New password</label>
          <input
            id="new-password"
            className="modal-input"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {message && <p className="form-feedback success" role="status">{message}</p>}
          {error && <p className="form-feedback error" role="alert">{error}</p>}
          <button className="login-btn modal-submit" type="submit" disabled={loading || Boolean(message)}>
            {loading ? "Updating…" : "Update password"}
          </button>
        </form>
        {message && <a className="back-to-login" href="/">Back to sign in</a>}
      </section>
    </main>
  );
}

export default ResetPassword;