import { GoogleOAuthProvider } from "@react-oauth/google";
import { useEffect, useState } from "react";
import Login from "./components/Login";
import ResetPassword from "./components/ResetPassword";
import Session from "./components/Session";

function App() {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const resetToken = new URLSearchParams(window.location.search).get("resetToken");
  const [isAuthenticated, setIsAuthenticated] = useState(() => Boolean(localStorage.getItem("token")));

  useEffect(() => {
    const syncAuthState = () => setIsAuthenticated(Boolean(localStorage.getItem("token")));
    window.addEventListener("auth-changed", syncAuthState);
    return () => window.removeEventListener("auth-changed", syncAuthState);
  }, []);

  if (resetToken) return <ResetPassword token={resetToken} />;
  if (!googleClientId) {
    return isAuthenticated ? <Session /> : <Login />;
  }

  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      {isAuthenticated ? <Session /> : <Login />}
    </GoogleOAuthProvider>
  );
}

export default App;