import { api } from "./api";

export function createLot({ clientLotId, farmerId, crop, kg, photo }, token) {
  const body = new FormData();
  for (const [key, value] of Object.entries({ clientLotId, farmerId, crop, kg, photo })) body.append(key, value);
  return api("/lots", { method: "POST", body, token, headers: { "Idempotency-Key": clientLotId } });
}

const path = (id) => "/lots/" + encodeURIComponent(id);
export const getLot = (id, token) => api(path(id), { token });
export const getGradcam = (id, token) => api(path(id) + "/gradcam", { token });
export const getPhoto = (id, token) => api(path(id) + "/photo", { token, responseType: "blob" });
export const reviewLot = (id, grade, reason, token) => api(path(id) + "/review", { method: "POST", body: { grade, reason }, token });
export const publishLot = (id, token) => api(path(id) + "/publish", { method: "POST", token });
export function retakeLot(id, photo, token) {
  const body = new FormData();
  body.append("photo", photo);
  return api(path(id) + "/photo", { method: "POST", body, token });
}

export const jpegOk = (photo) => photo && /\.jpe?g$/i.test(photo.name) && photo.size <= 5 * 1024 * 1024;
export function newClientId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, "0")).join("");
}
