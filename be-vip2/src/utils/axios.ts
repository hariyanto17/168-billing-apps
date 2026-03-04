import axios from "axios";
import { logger } from "../services/logger";
import { VIP_BACKEND_URL } from "../config/constants";

// Axios instance for the backend-vip-1 API
const vipBackendApi = axios.create({
  baseURL: VIP_BACKEND_URL || "http://localhost:3001/api",
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor
vipBackendApi.interceptors.request.use(
  (config) => {
    // You can add auth tokens or other headers here
    // const token = process.env.VIP_BACKEND_TOKEN;
    // if (token) {
    //     config.headers.Authorization = `Bearer ${token}`;
    // }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Response interceptor
vipBackendApi.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    // Handle errors
    if (error.response) {
      logger.error("VIP Backend API Error:", {
        status: error.response.status,
        data: error.response.data,
        url: error.config?.url,
      });
    } else if (error.request) {
      logger.error("VIP Backend API No Response:", { message: error.message });
    } else {
      logger.error("VIP Backend API Request Error:", {
        message: error.message,
      });
    }
    return Promise.reject(error);
  },
);

export default vipBackendApi;
