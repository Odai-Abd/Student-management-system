import axios from "axios";
const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || "http://localhost:5000",
  withCredentials: true,
  timeout: 15000
});

api.interceptors.request.use((config) => {
  const fallbackToken =
    typeof window !== "undefined"
      ? window.localStorage.getItem("auth_token")
      : null;

  if (fallbackToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${fallbackToken}`;
  }

  return config;
});

export default api;
