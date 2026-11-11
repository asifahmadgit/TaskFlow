import api from "./axios";

export async function testBackendConnection() {
  try {
    const response = await api.get("/health/");

    console.log("Backend connected:", response.data);

    return response.data;
  } catch (error) {
    console.error("Backend connection failed:", error);
    throw error;
  }
}