
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import {
  login as loginRequest,
  logout as logoutRequest,
  isAuthenticated,
} from "../api/auth";

import type { LoginCredentials } from "../api/auth";

interface AuthContextType {
  isLoggedIn: boolean;
  loading: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(
  undefined
);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Restore authentication state after a browser refresh.
    setIsLoggedIn(isAuthenticated());
    setLoading(false);

    // Listen for failed refresh-token authentication.
    const handleUnauthorized = () => {
      setIsLoggedIn(false);
    };

    window.addEventListener(
      "taskflow:unauthorized",
      handleUnauthorized
    );

    return () => {
      window.removeEventListener(
        "taskflow:unauthorized",
        handleUnauthorized
      );
    };
  }, []);

  const login = async (credentials: LoginCredentials) => {
    await loginRequest(credentials);
    setIsLoggedIn(true);
  };

  const logout = () => {
    logoutRequest();
    setIsLoggedIn(false);
  };

  return (
    <AuthContext.Provider
      value={{
        isLoggedIn,
        loading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
}
