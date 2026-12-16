import { useEffect, useState } from "react";
import Login from "./components/Login";
import ResetPassword from "./components/ResetPassword";
import Session from "./components/Session";

function App() {
  const resetToken = new URLSearchParams(window.location.search).get("resetToken");
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(localStorage.getItem("token")));

  useEffect(() => {
    const syncAuthState = () => setIsAuthenticated(Boolean(localStorage.getItem("token")));
    window.addEventListener("auth-changed", syncAuthState);
    return () => window.removeEventListener("auth-changed", syncAuthState);
  }, []);

  if (resetToken) return <ResetPassword token={resetToken} />;
  return isAuthenticated ? <Session /> : <Login />;
}

export default App;