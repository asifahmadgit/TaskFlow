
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
