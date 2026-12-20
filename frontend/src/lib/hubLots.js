import { api } from "./api";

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
