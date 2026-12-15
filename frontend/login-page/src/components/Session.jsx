import { useEffect, useState } from "react";
import API from "../api";
import "./Login.css";

const roleNames = {
  admin: "Administrator",
  manager: "Manager",
  employee: "Employee",
  viewer: "Viewer",
};

function Session() {
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    API.get("/users/profile")
      .then((response) => {
        if (active) setUser(response.data.user);
      })
      .catch(() => {
        localStorage.removeItem("token");
        window.dispatchEvent(new Event("auth-changed"));
      });

    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = () => {
    localStorage.removeItem("token");
    setUser(null);
    setError("");
    window.dispatchEvent(new Event("auth-changed"));
  };

  if (error) {
    return <main className="session-page"><p className="session-error" role="alert">{error}</p></main>;
  }

  return (
    <main className="session-page">
      <section className="session-card">
        <p className="session-eyebrow">RapportSoft account</p>
        <h1>{user ? `Welcome, ${user.name}` : "Loading your account…"}</h1>
        {user && (
          <>
            <p className="session-email">{user.email}</p>
            <p className="session-role">
              You are logged in as {user.role === "admin" || user.role === "employee" ? "an" : "a"}{" "}
              <strong>{roleNames[user.role] || "Employee"}</strong>.
            </p>
          </>
        )}
        <button className="signout-btn" type="button" onClick={handleSignOut}>
          Sign out
        </button>
      </section>
    </main>
  );
}

export default Session;
