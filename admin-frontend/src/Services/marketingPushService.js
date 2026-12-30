import api from "./axios";
const base = "/admin/push-notifications";
export const fetchRecipients = async (params, signal) => (await api.get(base + "/recipients", {params, signal})).data;
export const fetchPushHistory = async (params, signal) => (await api.get(base, {params, signal})).data;
export const sendPushNow = async (body) => (await api.post(base + "/send", body)).data;
export const fetchPushDetails = async (id) => (await api.get(base + "/" + id)).data;
