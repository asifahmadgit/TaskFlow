
import api, {
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
} from "./axios";

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface TokenResponse {
  access: string;
  refresh: string;
}

export async function login(
  credentials: LoginCredentials
): Promise<TokenResponse> {
  const response = await api.post<TokenResponse>(
    "/token/",
    credentials
  );

  const { access, refresh } = response.data;

  localStorage.setItem(ACCESS_TOKEN_KEY, access);
  localStorage.setItem(REFRESH_TOKEN_KEY, refresh);

  return response.data;
}

export function logout(): void {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
}

export function isAuthenticated(): boolean {
  return Boolean(
    localStorage.getItem(ACCESS_TOKEN_KEY)
  );
}

export interface JWTPayload {
  token_type: string;
  exp: number;
  jti: string;
  user_id: number;
  [key: string]: unknown;
}

/**
 * Extracts and decodes the JWT payload from the existing stored access token
 * without maintaining duplicate state or separate identity stores.
 */
export function getParsedToken(): JWTPayload | null {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (!token) return null;

  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload) as JWTPayload;
  } catch {
    return null;
  }
}

/**
 * Returns the authenticated user's ID derived directly from the current JWT token.
 */
export function getCurrentUserId(): number | null {
  const payload = getParsedToken();
  return payload ? payload.user_id : null;
}

