
import axios from "axios";

import type {
  AxiosError,
  InternalAxiosRequestConfig,
} from "axios";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL as string
).replace(/\/+$/, "");

export const ACCESS_TOKEN_KEY = "taskflow_access";
export const REFRESH_TOKEN_KEY = "taskflow_refresh";

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

declare module "axios" {
  interface InternalAxiosRequestConfig {
    _retry?: boolean;
  }
}

function clearSession() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);

  window.dispatchEvent(new Event("taskflow:unauthorized"));
}

// Attach access token to outgoing requests.
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const accessToken = localStorage.getItem(ACCESS_TOKEN_KEY);

    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Prevent multiple simultaneous refresh requests.
let refreshPromise: Promise<string> | null = null;

api.interceptors.response.use(
  (response) => response,

  async (error: AxiosError) => {
    const originalRequest = error.config;

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry
    ) {
      return Promise.reject(error);
    }

    const requestUrl = originalRequest.url ?? "";

    // Never refresh the login or refresh endpoint.
    if (requestUrl.includes("/token/")) {
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY);

    if (!refreshToken) {
      clearSession();
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      if (!refreshPromise) {
        refreshPromise = axios
          .post(
            `${API_BASE_URL}/token/refresh/`,
            { refresh: refreshToken },
            {
              headers: {
                "Content-Type": "application/json",
              },
            }
          )
          .then((response) => {
            const newAccessToken: string = response.data.access;

            localStorage.setItem(
              ACCESS_TOKEN_KEY,
              newAccessToken
            );

            // Save rotated refresh token if Django returns one.
            if (response.data.refresh) {
              localStorage.setItem(
                REFRESH_TOKEN_KEY,
                response.data.refresh
              );
            }

            return newAccessToken;
          })
          .catch((refreshError) => {
            clearSession();
            return Promise.reject(refreshError);
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const newAccessToken = await refreshPromise;

      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      return api(originalRequest);

    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  }
);

export default api;
