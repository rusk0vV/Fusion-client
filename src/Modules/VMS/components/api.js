import axios from "axios";
import { host } from "../../../routes/globalRoutes";

const getClient = () => {
  const token = localStorage.getItem("authToken");
  return axios.create({
    baseURL: host,
    headers: token ? { Authorization: `Token ${token}` } : {},
  });
};

export const registerVisitor = (payload) =>
  getClient().post("/vms/register/", payload);

export const verifyVisitor = (payload) =>
  getClient().post("/vms/verify/", payload);

export const issuePass = (payload) => getClient().post("/vms/pass/", payload);

export const recordEntry = (payload) =>
  getClient().post("/vms/entry/", payload);

export const recordExit = (payload) => getClient().post("/vms/exit/", payload);

export const denyEntry = (payload) => getClient().post("/vms/deny/", payload);

export const fetchActiveVisitors = () => getClient().get("/vms/active/");

export const fetchRecentVisits = (limit = 5) =>
  getClient().get(`/vms/recent/?limit=${limit}`);

export const fetchIncidents = (limit = 20) =>
  getClient().get(`/vms/incidents/?limit=${limit}`);

export const logIncident = (payload) =>
  getClient().post("/vms/incidents/", payload);

export const fetchVisitorHistoryById = (idNumber) =>
  getClient().get(`/vms/history/${encodeURIComponent(idNumber)}/`);

export const importVisitorData = (payload) =>
  getClient().post("/vms/import/", payload);

export const exportVisitorData = (payload) =>
  getClient().post("/vms/export/", payload);

export const fetchBlacklistEntries = () => getClient().get("/vms/blacklist/");

export const addBlacklistEntry = (payload) =>
  getClient().post("/vms/blacklist/", payload);

export const removeBlacklistEntry = (entryId) =>
  getClient().post(`/vms/blacklist/${entryId}/remove/`);

export const fetchBlacklistAudit = (idNumber) =>
  getClient().get(`/vms/blacklist/audit/${encodeURIComponent(idNumber)}/`);

export const fetchSystemConfigs = () => getClient().get("/vms/config/");

export const updateSystemConfig = (payload) =>
  getClient().post("/vms/config/", payload);

export const fetchConfigHistory = () => getClient().get("/vms/config/history/");

export const fetchVisitingHours = () => getClient().get("/vms/visiting-hours/");

export const updateVisitingHours = (payload) =>
  getClient().post("/vms/visiting-hours/", payload);

export const fetchAccessZones = () => getClient().get("/vms/zones/");

export const updateAccessZone = (payload) =>
  getClient().post("/vms/zones/", payload);

export const fetchEscortAssignments = () => getClient().get("/vms/escorts/");

export const assignEscort = (payload) =>
  getClient().post("/vms/escorts/", payload);

export const releaseEscortAssignment = (assignmentId) =>
  getClient().post(`/vms/escorts/${assignmentId}/release/`);
