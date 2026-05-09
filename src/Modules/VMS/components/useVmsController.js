import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { jsPDF as JsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import {
  addBlacklistEntry,
  assignEscort,
  denyEntry,
  exportVisitorData,
  fetchAccessZones,
  fetchActiveVisitors,
  fetchBlacklistAudit,
  fetchBlacklistEntries,
  fetchConfigHistory,
  fetchEscortAssignments,
  fetchIncidents,
  fetchRecentVisits,
  fetchSystemConfigs,
  fetchVisitorHistoryById,
  fetchVisitingHours,
  importVisitorData,
  issuePass,
  logIncident,
  releaseEscortAssignment,
  removeBlacklistEntry,
  recordEntry,
  recordExit,
  registerVisitor,
  updateAccessZone,
  updateSystemConfig,
  updateVisitingHours,
  verifyVisitor,
} from "./api";
import {
  buildOperationalReport,
  defaultIncidentPayload,
  defaultRegisterPayload,
  defaultSecurityPersonnel,
  defaultVipPermissions,
  extractErrorPayload,
  formatIncidentRecord,
  parseVisitorRecords,
} from "./helpers";

const parseIncidentRows = (payload) => {
  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload?.results)) {
    return payload.results;
  }

  if (Array.isArray(payload?.incidents)) {
    return payload.incidents;
  }

  return [];
};

const REPORT_TYPE_LABELS = {
  full_operations: "Full Operations",
  visitor_movement: "Visitor Movement",
  incident_summary: "Incident Summary",
  staff_roster: "Staff Roster",
  vip_access: "VIP Access",
  visitor_history: "Visitor History",
  security_snapshot: "Security Snapshot",
  new_registrations: "New Registrations",
};

const DEFAULT_END_DATE = new Date().toISOString().slice(0, 10);
const DEFAULT_START_DATE = (() => {
  const date = new Date();
  date.setDate(date.getDate() - 7);
  return date.toISOString().slice(0, 10);
})();

const toDateStart = (value) => {
  if (!value) {
    return null;
  }
  return new Date(`${value}T00:00:00`);
};

const toDateEnd = (value) => {
  if (!value) {
    return null;
  }
  return new Date(`${value}T23:59:59.999`);
};

const isWithinDateRange = (value, startDate, endDate) => {
  if (!value) {
    return true;
  }

  const dateValue = new Date(value);
  if (Number.isNaN(dateValue.getTime())) {
    return true;
  }

  const start = toDateStart(startDate);
  const end = toDateEnd(endDate);

  if (start && dateValue < start) {
    return false;
  }

  if (end && dateValue > end) {
    return false;
  }

  return true;
};

const safeRows = (rows, fallbackWidth) => {
  if (rows.length > 0) {
    return rows;
  }

  const fallback = ["No records for selected range"];
  while (fallback.length < fallbackWidth) {
    fallback.push("-");
  }
  return [fallback];
};

const buildExportFilename = (format, startDate, endDate) => {
  const safeFormat = ["csv", "json", "xlsx"].includes(format) ? format : "json";
  return `vms-export-${startDate}-to-${endDate}.${safeFormat}`;
};

const triggerFileDownload = (content, type, filename) => {
  const blob = new Blob([content], { type });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const downloadExportRows = (rows, format, startDate, endDate) => {
  const filename = buildExportFilename(format, startDate, endDate);

  if (format === "json") {
    triggerFileDownload(
      JSON.stringify(rows, null, 2),
      "application/json;charset=utf-8",
      filename,
    );
    return filename;
  }

  const worksheet = XLSX.utils.json_to_sheet(rows);

  if (format === "xlsx") {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "VMS Export");
    XLSX.writeFile(workbook, filename);
    return filename;
  }

  const csv = XLSX.utils.sheet_to_csv(worksheet);
  triggerFileDownload(csv, "text/csv;charset=utf-8", filename);
  return filename;
};

const isNumericQuery = (value) => /^\d+$/.test(String(value || "").trim());

const canUseServerHistoryLookup = (value) => {
  const normalized = String(value || "").trim();
  return Boolean(normalized) && !normalized.includes("*");
};

const QUALIFIED_ESCORT_ROLES = new Set([
  "Gate Officer",
  "Patrol Officer",
  "Shift Lead",
]);

const parseEscortAssignments = (payload) =>
  Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.results)
      ? payload.results
      : [];

function useVmsController() {
  const location = useLocation();
  const isAdminRoute = location.pathname.includes("/vms-demo-admin");
  const isStaffRoute = location.pathname.includes("/vms-demo-staff");

  const [registerPayload, setRegisterPayload] = useState(
    defaultRegisterPayload,
  );
  const [visitId, setVisitId] = useState("");
  const [authorizedZones, setAuthorizedZones] = useState("lobby");
  const [gateName, setGateName] = useState("Main Gate");
  const [itemsDeclared, setItemsDeclared] = useState("Laptop");
  const [denyReason, setDenyReason] = useState("invalid_id");
  const [denyRemarks, setDenyRemarks] = useState("Photo mismatch");
  const [incidentPayload, setIncidentPayload] = useState(
    defaultIncidentPayload,
  );
  const [activeVisitors, setActiveVisitors] = useState([]);
  const [recentRegistrations, setRecentRegistrations] = useState([]);
  const [incidentLog, setIncidentLog] = useState([]);
  const [securityPersonnel, setSecurityPersonnel] = useState(
    defaultSecurityPersonnel,
  );
  const [vipPermissions, setVipPermissions] = useState(defaultVipPermissions);
  const [blacklistEntries, setBlacklistEntries] = useState([]);

  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffRole, setNewStaffRole] = useState("Gate Officer");
  const [newStaffShift, setNewStaffShift] = useState("Morning");
  const [vipVisitorName, setVipVisitorName] = useState("");
  const [vipAccessLevel, setVipAccessLevel] = useState("admin_block");
  const [actionStatus, setActionStatus] = useState(null);
  const [currentVisitStatus, setCurrentVisitStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [passQrCode, setPassQrCode] = useState(null);
  const [reportOptions, setReportOptions] = useState({
    reportType: "full_operations",
    startDate: DEFAULT_START_DATE,
    endDate: DEFAULT_END_DATE,
    includeVisitors: true,
    includeIncidents: true,
    includePersonnel: true,
    includeVip: true,
    includeHistory: true,
    includeBlacklist: true,
  });
  const [lastReportSnapshot, setLastReportSnapshot] = useState(null);
  const [visitorHistoryQuery, setVisitorHistoryQuery] = useState("");
  const [visitorHistoryResult, setVisitorHistoryResult] = useState(null);
  const [visitorHistoryLoading, setVisitorHistoryLoading] = useState(false);
  const [importFormat, setImportFormat] = useState("json");
  const [importFieldMappingInput, setImportFieldMappingInput] = useState(
    JSON.stringify(
      {
        visitor_name: "full_name",
        visitor_id: "id_number",
        host_department_name: "host_department",
      },
      null,
      2,
    ),
  );
  const [importRowsInput, setImportRowsInput] = useState(
    JSON.stringify(
      [
        {
          visitor_name: "John Doe",
          visitor_id: "DL-09-88442",
          host_department_name: "CSE",
        },
      ],
      null,
      2,
    ),
  );
  const [importLoading, setImportLoading] = useState(false);
  const [exportFormat, setExportFormat] = useState("json");
  const [exportStartDate, setExportStartDate] = useState(DEFAULT_START_DATE);
  const [exportEndDate, setExportEndDate] = useState(DEFAULT_END_DATE);
  const [exportLoading, setExportLoading] = useState(false);
  const [exportPreviewRows, setExportPreviewRows] = useState([]);
  const [blacklistLoading, setBlacklistLoading] = useState(false);
  const [blacklistAuditLoading, setBlacklistAuditLoading] = useState(false);
  const [blacklistIdNumber, setBlacklistIdNumber] = useState("");
  const [blacklistReason, setBlacklistReason] = useState("");
  const [blacklistEvidence, setBlacklistEvidence] = useState("");
  const [blacklistAuditQuery, setBlacklistAuditQuery] = useState("");
  const [blacklistAuditEntries, setBlacklistAuditEntries] = useState([]);
  const [configLoading, setConfigLoading] = useState(false);
  const [systemConfigs, setSystemConfigs] = useState([]);
  const [configHistory, setConfigHistory] = useState([]);
  const [visitingHours, setVisitingHours] = useState([]);
  const [accessZoneConfigs, setAccessZoneConfigs] = useState([]);
  const [configKey, setConfigKey] = useState("max_daily_visitors");
  const [configValue, setConfigValue] = useState("500");
  const [configDescription, setConfigDescription] = useState("");
  const [visitingDay, setVisitingDay] = useState("monday");
  const [visitingStartTime, setVisitingStartTime] = useState("09:00");
  const [visitingEndTime, setVisitingEndTime] = useState("18:00");
  const [visitingHoliday, setVisitingHoliday] = useState(false);
  const [zoneName, setZoneName] = useState("");
  const [zoneDescription, setZoneDescription] = useState("");
  const [zoneRequiresVip, setZoneRequiresVip] = useState(false);
  const [zoneRequiresEscort, setZoneRequiresEscort] = useState(false);
  const [zoneRestricted, setZoneRestricted] = useState(false);
  const [zoneActive, setZoneActive] = useState(true);
  const [escortVisitId, setEscortVisitId] = useState("");
  const [escortOfficerId, setEscortOfficerId] = useState("");
  const [escortNotes, setEscortNotes] = useState(
    "Protocol: accompany to admin block",
  );
  const [escortAssignments, setEscortAssignments] = useState([]);
  const [escortLoading, setEscortLoading] = useState(false);

  useEffect(() => {
    const loadInitialData = async () => {
      setIsLoading(true);
      try {
        const blacklistRequest = isAdminRoute
          ? fetchBlacklistEntries()
          : Promise.resolve({ data: [] });
        const configsRequest = isAdminRoute
          ? fetchSystemConfigs()
          : Promise.resolve({ data: [] });
        const configHistoryRequest = isAdminRoute
          ? fetchConfigHistory()
          : Promise.resolve({ data: [] });
        const visitingHoursRequest = isAdminRoute
          ? fetchVisitingHours()
          : Promise.resolve({ data: [] });
        const accessZonesRequest = isAdminRoute
          ? fetchAccessZones()
          : Promise.resolve({ data: [] });
        const escortsRequest = isAdminRoute
          ? fetchEscortAssignments()
          : Promise.resolve({ data: [] });

        const [
          activeRes,
          recentRes,
          incidentsRes,
          blacklistRes,
          configsRes,
          configHistoryRes,
          visitingHoursRes,
          accessZonesRes,
          escortsRes,
        ] = await Promise.allSettled([
          fetchActiveVisitors(),
          fetchRecentVisits(5),
          fetchIncidents(20),
          blacklistRequest,
          configsRequest,
          configHistoryRequest,
          visitingHoursRequest,
          accessZonesRequest,
          escortsRequest,
        ]);

        if (activeRes.status === "fulfilled") {
          setActiveVisitors(parseVisitorRecords(activeRes.value.data));
        }

        if (recentRes.status === "fulfilled") {
          const recentData = parseVisitorRecords(recentRes.value.data);
          setRecentRegistrations(
            recentData.map((r) => ({
              id: r.id,
              id_number: r.id_number,
              name: r.name,
              host_name: r.host_name,
              status: r.status,
              registered_at: r.registered_at,
              is_vip: r.is_vip,
            })),
          );
        }

        if (incidentsRes.status === "fulfilled") {
          const incidents = parseIncidentRows(incidentsRes.value.data);
          setIncidentLog(incidents.map((inc) => formatIncidentRecord(inc)));
        }

        if (isAdminRoute && blacklistRes.status === "fulfilled") {
          const entries = Array.isArray(blacklistRes.value.data)
            ? blacklistRes.value.data
            : [];
          setBlacklistEntries(entries);
        }

        if (isAdminRoute && configsRes.status === "fulfilled") {
          const configRows = Array.isArray(configsRes.value.data)
            ? configsRes.value.data
            : [];
          setSystemConfigs(configRows);
        }

        if (isAdminRoute && configHistoryRes.status === "fulfilled") {
          const historyRows = Array.isArray(configHistoryRes.value.data)
            ? configHistoryRes.value.data
            : [];
          setConfigHistory(historyRows);
        }

        if (isAdminRoute && visitingHoursRes.status === "fulfilled") {
          const hourRows = Array.isArray(visitingHoursRes.value.data)
            ? visitingHoursRes.value.data
            : [];
          setVisitingHours(hourRows);
        }

        if (isAdminRoute && accessZonesRes.status === "fulfilled") {
          const zoneRows = Array.isArray(accessZonesRes.value.data)
            ? accessZonesRes.value.data
            : [];
          setAccessZoneConfigs(zoneRows);
        }

        if (isAdminRoute && escortsRes.status === "fulfilled") {
          setEscortAssignments(parseEscortAssignments(escortsRes.value.data));
        }
      } finally {
        setIsLoading(false);
      }
    };

    loadInitialData();
  }, [isAdminRoute]);

  useEffect(() => {
    if (!isAdminRoute) {
      return undefined;
    }

    const intervalId = setInterval(async () => {
      try {
        const { data } = await fetchEscortAssignments();
        setEscortAssignments(parseEscortAssignments(data));
      } catch (_error) {
        // Keep silent background refresh for admin escort panel.
      }
    }, 8000);

    return () => {
      clearInterval(intervalId);
    };
  }, [isAdminRoute]);

  useEffect(() => {
    if (!escortVisitId && visitId) {
      setEscortVisitId(String(visitId));
    }
  }, [visitId, escortVisitId]);

  const ensureStaffAction = (label) => {
    if (isStaffRoute) {
      return true;
    }

    setActionStatus({
      type: "error",
      message: `${label} failed: staff route is required for this action`,
    });
    return false;
  };

  const ensureAdminAction = (label) => {
    if (isAdminRoute) {
      return true;
    }

    setActionStatus({
      type: "error",
      message: `${label} failed: admin route is required for this action`,
    });
    return false;
  };

  const handleFailure = (label, error) => {
    const errorPayload = extractErrorPayload(error);
    let message =
      typeof errorPayload === "string"
        ? errorPayload
        : "Request failed. Please check request details.";

    const rowErrors = error?.response?.data?.row_errors;
    if (Array.isArray(rowErrors) && rowErrors.length > 0) {
      const preview = rowErrors
        .slice(0, 3)
        .map((row) => `row ${row.row_number}: ${row.detail}`)
        .join(" | ");
      message = `${message} (${preview})`;
    }

    setActionStatus({
      type: "error",
      message: `${label} failed: ${message}`,
    });
  };

  const execute = async (label, action, { onSuccess } = {}) => {
    setIsLoading(true);
    setActionStatus(null);
    try {
      const { data } = await action();
      setActionStatus({
        type: "success",
        message: `${label} completed successfully`,
      });
      if (onSuccess) {
        onSuccess(data);
      }
    } catch (error) {
      handleFailure(label, error);
    } finally {
      setIsLoading(false);
    }
  };

  const syncEscortAssignments = async () => {
    const { data } = await fetchEscortAssignments();
    const rows = parseEscortAssignments(data);
    setEscortAssignments(rows);
    return rows;
  };

  const activeEscortIds = new Set(
    escortAssignments
      .filter((row) => row?.released !== true)
      .map((row) => Number(row.escort_id))
      .filter((value) => Number.isFinite(value) && value > 0),
  );

  const escortOfficerOptions = securityPersonnel
    .filter(
      (member) =>
        member.status === "on-duty" && QUALIFIED_ESCORT_ROLES.has(member.role),
    )
    .map((member) => ({
      value: String(member.id),
      label: `${member.name} (${member.role})`,
      assigned: activeEscortIds.has(Number(member.id)),
    }));

  const availableEscortOptions = escortOfficerOptions.filter(
    (item) => !item.assigned,
  );

  const upsertVisitorRecord = (record) => {
    setActiveVisitors((previous) => {
      const next = previous.filter(
        (item) => String(item.id) !== String(record.id),
      );
      return [record, ...next];
    });
  };

  const patchVisitorRecord = (currentVisitId, updates) => {
    if (!currentVisitId) {
      return;
    }

    setActiveVisitors((previous) =>
      previous.map((item) =>
        String(item.id) === String(currentVisitId)
          ? { ...item, ...updates }
          : item,
      ),
    );

    setRecentRegistrations((previous) =>
      previous.map((item) =>
        String(item.id) === String(currentVisitId)
          ? { ...item, ...updates }
          : item,
      ),
    );
  };

  const onRegisterVisitor = () => {
    if (!ensureStaffAction("register")) {
      return;
    }

    execute("register", () => registerVisitor(registerPayload), {
      onSuccess: (data) => {
        const nextVisitId = data?.visit_id || Date.now();
        setVisitId(String(nextVisitId));

        upsertVisitorRecord({
          id: nextVisitId,
          name: registerPayload.full_name,
          id_type: registerPayload.id_type,
          host_name: registerPayload.host_name,
          status: "registered",
          gate_name: gateName,
          authorized_zones: authorizedZones,
          is_vip: registerPayload.is_vip,
        });
        setCurrentVisitStatus("registered");

        setRecentRegistrations((previous) =>
          [
            {
              id: nextVisitId,
              id_number: registerPayload.id_number,
              name: registerPayload.full_name,
              host_name: registerPayload.host_name,
              status: "registered",
              registered_at: new Date().toISOString(),
              is_vip: registerPayload.is_vip,
            },
            ...previous,
          ].slice(0, 5),
        );
      },
    });
  };

  const onVerifyVisitor = (result) => {
    if (!ensureStaffAction("verify")) {
      return;
    }

    execute(
      "verify",
      () =>
        verifyVisitor({
          visit_id: Number(visitId),
          method: "manual",
          result,
          notes: result ? "ID matched" : "ID mismatch",
        }),
      {
        onSuccess: () => {
          patchVisitorRecord(visitId, {
            status: result ? "id_verified" : "verification_failed",
          });
          setCurrentVisitStatus(result ? "id_verified" : "verification_failed");
        },
      },
    );
  };

  const onIssuePass = () => {
    if (!ensureStaffAction("issue-pass")) {
      return;
    }

    if (!["id_verified", "pass_issued"].includes(currentVisitStatus)) {
      setActionStatus({
        type: "error",
        message: "issue-pass failed: verify visitor ID first",
      });
      return;
    }

    execute(
      "issue-pass",
      () =>
        issuePass({
          visit_id: Number(visitId),
          authorized_zones: authorizedZones,
        }),
      {
        onSuccess: (data) => {
          patchVisitorRecord(visitId, {
            status: "pass_issued",
            authorized_zones: authorizedZones,
          });
          setCurrentVisitStatus("pass_issued");
          if (data?.qr_code) {
            setPassQrCode(data.qr_code);
          }
        },
      },
    );
  };

  const onRecordEntry = () => {
    if (!ensureStaffAction("record-entry")) {
      return;
    }

    if (!["pass_issued", "inside"].includes(currentVisitStatus)) {
      setActionStatus({
        type: "error",
        message: "record-entry failed: issue pass before recording entry",
      });
      return;
    }

    execute(
      "record-entry",
      () =>
        recordEntry({
          visit_id: Number(visitId),
          gate_name: gateName,
          items_declared: itemsDeclared,
        }),
      {
        onSuccess: () => {
          patchVisitorRecord(visitId, {
            status: "inside",
            gate_name: gateName,
          });
          setCurrentVisitStatus("inside");
        },
      },
    );
  };

  const onRecordExit = () => {
    if (!ensureStaffAction("record-exit")) {
      return;
    }

    if (!["inside", "exited"].includes(currentVisitStatus)) {
      setActionStatus({
        type: "error",
        message: "record-exit failed: record entry before exit",
      });
      return;
    }

    execute(
      "record-exit",
      () =>
        recordExit({
          visit_id: Number(visitId),
          gate_name: gateName,
          items_declared: itemsDeclared,
        }),
      {
        onSuccess: (data) => {
          patchVisitorRecord(visitId, {
            status: "exited",
            gate_name: gateName,
          });
          setCurrentVisitStatus("exited");

          if (data?.escort_auto_released) {
            setActionStatus({
              type: "success",
              message:
                "record-exit completed successfully: VIP escort assignment auto-released",
            });
          }
        },
      },
    );
  };

  const onDenyEntry = () => {
    if (!ensureStaffAction("deny-entry")) {
      return;
    }

    execute(
      "deny-entry",
      () =>
        denyEntry({
          visit_id: Number(visitId),
          reason: denyReason,
          remarks: denyRemarks,
          escalated: true,
        }),
      {
        onSuccess: () => {
          patchVisitorRecord(visitId, {
            status: "denied",
          });
          setCurrentVisitStatus("denied");
        },
      },
    );
  };

  const onRefreshActiveVisitors = () =>
    execute("active", fetchActiveVisitors, {
      onSuccess: (data) => {
        const records = parseVisitorRecords(data);
        setActiveVisitors(records);

        const selectedVisit = records.find(
          (record) => String(record.id) === String(visitId),
        );
        if (selectedVisit) {
          setCurrentVisitStatus(selectedVisit.status);
        }
      },
    });

  const onLogIncident = () => {
    if (!ensureStaffAction("incident")) {
      return;
    }

    execute(
      "incident",
      () =>
        logIncident({
          visit_id: Number(visitId) || undefined,
          ...incidentPayload,
        }),
      {
        onSuccess: (data) => {
          const incidentRecord = formatIncidentRecord(
            data,
            incidentPayload,
            visitId,
          );
          setIncidentLog((previous) => [incidentRecord, ...previous]);

          if (incidentRecord.tracking_number) {
            setActionStatus({
              type: "success",
              message: `incident completed successfully: tracking ${incidentRecord.tracking_number}`,
            });
          }
        },
      },
    );
  };

  const updateReportOption = (key, value) => {
    setReportOptions((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const buildLocalVisitorHistory = (idNumber) => {
    const normalized = String(idNumber || "")
      .trim()
      .toLowerCase();
    if (!normalized) {
      return null;
    }

    const visitMap = new Map();
    activeVisitors.forEach((row) => {
      const key = String(row.id);
      visitMap.set(key, {
        ...row,
      });
    });

    recentRegistrations.forEach((row) => {
      const key = String(row.id);
      const existing = visitMap.get(key) || {};
      visitMap.set(key, {
        ...existing,
        ...row,
        id_number: row.id_number || existing.id_number || "",
      });
    });

    const allVisitors = Array.from(visitMap.values());

    const idSuffix = normalized.slice(-4);
    const matchesRow = (row) => {
      const rowVisitId = String(row.id || "")
        .trim()
        .toLowerCase();
      const idNumberRaw = String(row.id_number || "")
        .trim()
        .toLowerCase();
      const idNumberVisibleTail = idNumberRaw.replace(/^\*+/, "");

      if (rowVisitId && rowVisitId === normalized) {
        return true;
      }

      if (!idNumberRaw) {
        return false;
      }

      if (idNumberRaw === normalized) {
        return true;
      }

      if (idNumberVisibleTail && normalized.endsWith(idNumberVisibleTail)) {
        return true;
      }

      if (idSuffix && idNumberRaw.endsWith(idSuffix)) {
        return true;
      }

      return false;
    };

    const visitorMatches = allVisitors.filter((row) => matchesRow(row));
    if (visitorMatches.length === 0) {
      return null;
    }

    const visitIds = new Set(visitorMatches.map((row) => String(row.id)));
    const incidentMatches = incidentLog.filter((incident) =>
      visitIds.has(String(incident.visit_id)),
    );

    return {
      source: "local_cache",
      id_number: idNumber,
      visitor: {
        full_name: visitorMatches[0].name || "Unknown",
        id_number: visitorMatches[0].id_number || idNumber,
      },
      visits: visitorMatches.map((row) => ({
        id: row.id,
        status: row.status,
        host_name: row.host_name,
        gate_name: row.gate_name,
        registered_at: row.registered_at,
      })),
      incidents: incidentMatches.map((row) => ({
        id: row.id,
        tracking_number: row.tracking_number,
        severity: row.severity,
        issue_type: row.issue_type,
        status: row.status,
        created_at: row.raised_at || row.notified_at,
      })),
    };
  };

  const onFetchVisitorHistory = async () => {
    const query = visitorHistoryQuery.trim();
    if (!query) {
      setActionStatus({
        type: "error",
        message: "visitor-history failed: enter an ID number",
      });
      return;
    }

    setVisitorHistoryLoading(true);
    const localCandidate = buildLocalVisitorHistory(query);
    const resolvedServerLookup =
      localCandidate?.visitor?.id_number || localCandidate?.id_number || query;
    const shouldTryServer =
      canUseServerHistoryLookup(resolvedServerLookup) &&
      (!isNumericQuery(query) ||
        (localCandidate && canUseServerHistoryLookup(resolvedServerLookup)));

    try {
      if (!shouldTryServer) {
        throw new Error("skip_server_lookup");
      }

      const { data } = await fetchVisitorHistoryById(resolvedServerLookup);
      const serverResult = {
        ...data,
        source: "server",
      };
      setVisitorHistoryResult(serverResult);
      setActionStatus({
        type: "success",
        message: `visitor-history loaded: ${resolvedServerLookup}`,
      });
    } catch (error) {
      const fallback = localCandidate;
      if (fallback) {
        setVisitorHistoryResult(fallback);
        setActionStatus({
          type: "success",
          message: `visitor-history loaded from current session data: ${query}`,
        });
      } else {
        setActionStatus({
          type: "error",
          message:
            "visitor-history failed: no matching records found. Use Visit ID from this session or a full ID number.",
        });
      }
    } finally {
      setVisitorHistoryLoading(false);
    }
  };

  const buildReportSnapshot = () => {
    const visitors = activeVisitors.filter((record) =>
      isWithinDateRange(
        record.registered_at,
        reportOptions.startDate,
        reportOptions.endDate,
      ),
    );

    const incidents = incidentLog.filter((incident) =>
      isWithinDateRange(
        incident.raised_at || incident.notified_at,
        reportOptions.startDate,
        reportOptions.endDate,
      ),
    );

    const blacklist = blacklistEntries.filter((entry) =>
      isWithinDateRange(
        entry.created_at,
        reportOptions.startDate,
        reportOptions.endDate,
      ),
    );

    const summary = buildOperationalReport({
      records: visitors,
      incidents,
      vipPermissions,
      securityPersonnel,
    });

    return {
      reportType: reportOptions.reportType,
      range: {
        startDate: reportOptions.startDate,
        endDate: reportOptions.endDate,
      },
      summary,
      visitors,
      incidents,
      personnel: securityPersonnel,
      vip: vipPermissions,
      blacklist,
      visitorHistory: reportOptions.includeHistory
        ? visitorHistoryResult
        : null,
    };
  };

  const onGenerateReport = () => {
    const snapshot = buildReportSnapshot();
    setLastReportSnapshot(snapshot);
    setActionStatus({
      type: "success",
      message: `${REPORT_TYPE_LABELS[snapshot.reportType]} report ready: ${snapshot.summary.total_active_visitors} visitors, ${snapshot.summary.total_incidents} incidents`,
    });
  };

  const buildSnapshotWithOverrides = (overrides = {}) => {
    const baseSnapshot = buildReportSnapshot();
    const visitors = overrides.visitors ?? baseSnapshot.visitors;
    const incidents = overrides.incidents ?? baseSnapshot.incidents;
    const personnel = overrides.personnel ?? baseSnapshot.personnel;
    const vip = overrides.vip ?? baseSnapshot.vip;
    const blacklist = overrides.blacklist ?? baseSnapshot.blacklist;
    const visitorHistory =
      overrides.visitorHistory ?? baseSnapshot.visitorHistory;

    return {
      ...baseSnapshot,
      ...overrides,
      reportType: overrides.reportType || baseSnapshot.reportType,
      visitors,
      incidents,
      personnel,
      vip,
      blacklist,
      visitorHistory,
      summary:
        overrides.summary ||
        buildOperationalReport({
          records: visitors,
          incidents,
          vipPermissions: vip,
          securityPersonnel: personnel,
        }),
    };
  };

  const resolveSectionsForPdf = (reportType, customSections) => {
    if (customSections) {
      return customSections;
    }

    if (reportType === "full_operations") {
      return {
        visitors: reportOptions.includeVisitors,
        incidents: reportOptions.includeIncidents,
        personnel: reportOptions.includePersonnel,
        vip: reportOptions.includeVip,
        history: reportOptions.includeHistory,
        blacklist: reportOptions.includeBlacklist,
      };
    }

    if (reportType === "visitor_movement") {
      return {
        visitors: true,
        incidents: false,
        personnel: false,
        vip: false,
        history: false,
      };
    }

    if (reportType === "incident_summary") {
      return {
        visitors: false,
        incidents: true,
        personnel: false,
        vip: false,
        history: false,
      };
    }

    if (reportType === "staff_roster") {
      return {
        visitors: false,
        incidents: false,
        personnel: true,
        vip: false,
        history: false,
        blacklist: true,
      };
    }

    if (reportType === "vip_access") {
      return {
        visitors: false,
        incidents: false,
        personnel: false,
        vip: true,
        history: false,
      };
    }

    if (reportType === "visitor_history") {
      return {
        visitors: false,
        incidents: false,
        personnel: false,
        vip: false,
        history: true,
      };
    }

    if (reportType === "security_snapshot") {
      return {
        visitors: false,
        incidents: true,
        personnel: true,
        vip: false,
        history: false,
      };
    }

    if (reportType === "new_registrations") {
      return {
        visitors: true,
        incidents: false,
        personnel: false,
        vip: false,
        history: false,
        blacklist: false,
      };
    }

    return {
      visitors: true,
      incidents: true,
      personnel: true,
      vip: false,
      history: false,
      blacklist: true,
    };
  };

  const onDownloadReportPdf = (overrides = {}) => {
    const hasOverrides = Object.keys(overrides).length > 0;
    const snapshot = hasOverrides
      ? buildSnapshotWithOverrides(overrides)
      : lastReportSnapshot || buildReportSnapshot();
    const reportType =
      overrides.reportType || snapshot.reportType || "full_operations";
    const title =
      overrides.title || REPORT_TYPE_LABELS[reportType] || "Operations";
    const sections = resolveSectionsForPdf(reportType, overrides.sections);

    const offDutyCount = snapshot.personnel.filter(
      (row) => row.status !== "on-duty",
    ).length;
    const criticalIncidentCount = snapshot.incidents.filter(
      (row) => String(row.severity || "").toLowerCase() === "critical",
    ).length;
    const openIncidentCount = snapshot.incidents.filter((row) =>
      ["open", "escalated", "investigating"].includes(
        String(row.status || "").toLowerCase(),
      ),
    ).length;
    const visitorsInsideCount = snapshot.visitors.filter(
      (row) => String(row.status || "").toLowerCase() === "inside",
    ).length;
    const activeBlacklistCount = snapshot.blacklist.filter(
      (row) => row.active !== false,
    ).length;

    const history = snapshot.visitorHistory;
    const historyVisits = Array.isArray(history?.visits) ? history.visits : [];
    const historyIncidents = Array.isArray(history?.incidents)
      ? history.incidents
      : [];

    const summaryRows = (() => {
      if (reportType === "visitor_movement") {
        return [
          ["Visitors in Range", String(snapshot.visitors.length)],
          ["Currently Inside", String(visitorsInsideCount)],
          [
            "Recently Registered",
            String(
              snapshot.visitors.filter(
                (row) =>
                  String(row.status || "").toLowerCase() === "registered",
              ).length,
            ),
          ],
          ["VIP Visitors", String(snapshot.summary.vip_visitors_inside)],
        ];
      }

      if (reportType === "incident_summary") {
        return [
          ["Incidents in Range", String(snapshot.incidents.length)],
          ["High Severity", String(snapshot.summary.high_severity_incidents)],
          ["Critical Incidents", String(criticalIncidentCount)],
          ["Open Incidents", String(openIncidentCount)],
          ["Active Blacklist Entries", String(activeBlacklistCount)],
        ];
      }

      if (reportType === "staff_roster") {
        return [
          ["Total Personnel", String(snapshot.personnel.length)],
          ["On Duty", String(snapshot.summary.staff_on_duty)],
          ["Off Duty", String(offDutyCount)],
          [
            "Coverage Risk",
            snapshot.summary.staff_on_duty < 2 ? "High" : "Normal",
          ],
        ];
      }

      if (reportType === "vip_access") {
        return [
          ["VIP Records", String(snapshot.vip.length)],
          [
            "Active VIP Access",
            String(snapshot.summary.active_vip_permissions),
          ],
          ["VIP Visitors Inside", String(snapshot.summary.vip_visitors_inside)],
          [
            "Inactive VIP Access",
            String(snapshot.vip.filter((row) => !row.active).length),
          ],
        ];
      }

      if (reportType === "visitor_history") {
        return [
          ["Lookup Query", visitorHistoryQuery || "-"],
          ["History Loaded", history ? "Yes" : "No"],
          ["Visits Found", String(historyVisits.length)],
          ["Incidents Found", String(historyIncidents.length)],
        ];
      }

      if (reportType === "security_snapshot") {
        return [
          ["Incidents in Range", String(snapshot.incidents.length)],
          ["High Severity", String(snapshot.summary.high_severity_incidents)],
          ["Critical Incidents", String(criticalIncidentCount)],
          ["Staff On Duty", String(snapshot.summary.staff_on_duty)],
          ["Off Duty", String(offDutyCount)],
          ["Active Blacklist Entries", String(activeBlacklistCount)],
        ];
      }

      if (reportType === "new_registrations") {
        return [
          ["Registrations in Range", String(snapshot.visitors.length)],
          [
            "Registered Status",
            String(
              snapshot.visitors.filter(
                (row) =>
                  String(row.status || "").toLowerCase() === "registered",
              ).length,
            ),
          ],
          [
            "Pass Issued",
            String(
              snapshot.visitors.filter(
                (row) =>
                  String(row.status || "").toLowerCase() === "pass_issued",
              ).length,
            ),
          ],
          ["VIP Registrations", String(snapshot.summary.vip_visitors_inside)],
        ];
      }

      return [
        [
          "Total Active Visitors",
          String(snapshot.summary.total_active_visitors),
        ],
        ["Total Incidents", String(snapshot.summary.total_incidents)],
        [
          "High Severity Incidents",
          String(snapshot.summary.high_severity_incidents),
        ],
        ["Staff On Duty", String(snapshot.summary.staff_on_duty)],
        ["VIP Visitors Inside", String(snapshot.summary.vip_visitors_inside)],
        ["Active Blacklist Entries", String(activeBlacklistCount)],
      ];
    })();

    const palette = {
      ink: [17, 24, 39],
      slate: [71, 85, 105],
      primary: [15, 23, 42],
      accent: [6, 182, 212],
      paper: [248, 250, 252],
      danger: [190, 78, 78],
      warning: [245, 158, 11],
      safe: [5, 150, 105],
    };

    const doc = new JsPDF({
      unit: "pt",
      format: "a4",
    });

    doc.setFillColor(...palette.primary);
    doc.rect(0, 0, doc.internal.pageSize.getWidth(), 92, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(18);
    doc.text("Visitor Management Security Report", 40, 38);
    doc.setFontSize(10);
    doc.setTextColor(226, 232, 240);
    doc.text(`Type: ${title}`, 40, 58);
    doc.text(
      `Date Range: ${snapshot.range.startDate} to ${snapshot.range.endDate}`,
      40,
      72,
    );
    doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 86);

    let y = 118;

    if (snapshot.summary.high_severity_incidents > 0 && sections.incidents) {
      doc.setFillColor(...palette.danger);
      doc.roundedRect(
        40,
        y,
        doc.internal.pageSize.getWidth() - 80,
        24,
        4,
        4,
        "F",
      );
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(10);
      doc.text(
        `Security Alert: ${snapshot.summary.high_severity_incidents} high-risk incidents detected in selected range`,
        48,
        y + 16,
      );
      y += 34;
    }

    doc.setTextColor(...palette.ink);

    autoTable(doc, {
      startY: y + 12,
      head: [["Metric", "Value"]],
      body: summaryRows,
      theme: "striped",
      headStyles: {
        fillColor: palette.primary,
        textColor: [255, 255, 255],
      },
      alternateRowStyles: {
        fillColor: palette.paper,
      },
      styles: {
        textColor: palette.ink,
      },
    });

    let tableY = doc.lastAutoTable.finalY + 18;

    if (sections.visitors) {
      doc.setFontSize(12);
      doc.setTextColor(...palette.primary);
      doc.text("Visitor Records", 40, tableY);
      autoTable(doc, {
        startY: tableY + 8,
        head: [["Visit ID", "ID Number", "Name", "Host", "Status", "Zone"]],
        body: safeRows(
          snapshot.visitors.map((row) => [
            String(row.id || "-"),
            row.id_number || "-",
            row.name || "-",
            row.host_name || "-",
            row.status || "-",
            row.authorized_zones || "-",
          ]),
          6,
        ),
        theme: "grid",
        headStyles: {
          fillColor: palette.accent,
          textColor: [255, 255, 255],
        },
        styles: {
          textColor: palette.ink,
        },
      });
      tableY = doc.lastAutoTable.finalY + 18;
    }

    if (sections.incidents) {
      doc.setFontSize(12);
      doc.setTextColor(...palette.primary);
      doc.text("Incident Summary", 40, tableY);
      autoTable(doc, {
        startY: tableY + 8,
        head: [["Tracking", "Severity", "Type", "Status", "Visit ID"]],
        body: safeRows(
          snapshot.incidents.map((row) => [
            row.tracking_number || "-",
            row.severity || "-",
            row.issue_type || "-",
            row.status || "-",
            String(row.visit_id || "-"),
          ]),
          5,
        ),
        theme: "grid",
        headStyles: {
          fillColor: palette.primary,
          textColor: [255, 255, 255],
        },
        styles: {
          textColor: palette.ink,
        },
        didParseCell: (hookData) => {
          if (hookData.section !== "body" || hookData.column.index !== 1) {
            return;
          }

          const severity = String(hookData.cell.raw || "").toLowerCase();
          if (severity === "critical") {
            hookData.cell.styles.fillColor = palette.danger;
            hookData.cell.styles.textColor = [255, 255, 255];
          } else if (severity === "high") {
            hookData.cell.styles.fillColor = palette.warning;
            hookData.cell.styles.textColor = [17, 24, 39];
          } else if (severity === "medium") {
            hookData.cell.styles.fillColor = [254, 240, 138];
            hookData.cell.styles.textColor = [17, 24, 39];
          } else if (severity === "low") {
            hookData.cell.styles.fillColor = [187, 247, 208];
            hookData.cell.styles.textColor = [17, 24, 39];
          }
        },
      });
      tableY = doc.lastAutoTable.finalY + 18;
    }

    if (sections.personnel) {
      doc.setFontSize(12);
      doc.setTextColor(...palette.primary);
      doc.text("Personnel Roster", 40, tableY);
      autoTable(doc, {
        startY: tableY + 8,
        head: [["Name", "Role", "Shift", "Status"]],
        body: safeRows(
          snapshot.personnel.map((row) => [
            row.name || "-",
            row.role || "-",
            row.shift || "-",
            row.status || "-",
          ]),
          4,
        ),
        theme: "striped",
        headStyles: {
          fillColor: palette.accent,
          textColor: [255, 255, 255],
        },
        styles: {
          textColor: palette.ink,
        },
      });
      tableY = doc.lastAutoTable.finalY + 18;
    }

    if (sections.vip) {
      doc.setFontSize(12);
      doc.setTextColor(...palette.primary);
      doc.text("VIP Access", 40, tableY);
      autoTable(doc, {
        startY: tableY + 8,
        head: [["Visitor", "Access Level", "Active"]],
        body: safeRows(
          snapshot.vip.map((row) => [
            row.visitor || "-",
            row.access_level || "-",
            row.active ? "Yes" : "No",
          ]),
          3,
        ),
        theme: "striped",
        headStyles: {
          fillColor: palette.accent,
          textColor: [255, 255, 255],
        },
        styles: {
          textColor: palette.ink,
        },
      });
      tableY = doc.lastAutoTable.finalY + 18;
    }

    if (sections.blacklist) {
      doc.setFontSize(12);
      doc.setTextColor(...palette.primary);
      doc.text("Blacklist Records", 40, tableY);
      autoTable(doc, {
        startY: tableY + 8,
        head: [["ID Number", "Reason", "Active", "Created At"]],
        body: safeRows(
          snapshot.blacklist.map((row) => [
            row.id_number || "-",
            row.reason || "-",
            row.active ? "Yes" : "No",
            row.created_at || "-",
          ]),
          4,
        ),
        theme: "striped",
        headStyles: {
          fillColor: palette.accent,
          textColor: [255, 255, 255],
        },
        styles: {
          textColor: palette.ink,
        },
      });
      tableY = doc.lastAutoTable.finalY + 18;
    }

    if (sections.history) {
      doc.setFontSize(12);
      doc.setTextColor(...palette.primary);
      doc.text("Visitor History Lookup", 40, tableY);

      if (history) {
        const historyName =
          history?.visitor?.full_name ||
          history?.visits?.[0]?.visitor?.full_name ||
          "Unknown";
        const historyId =
          history?.visitor?.id_number ||
          history?.id_number ||
          visitorHistoryQuery ||
          "-";
        autoTable(doc, {
          startY: tableY + 8,
          head: [["Field", "Value"]],
          body: [
            ["Source", history.source || "server"],
            ["Visitor Name", historyName],
            ["ID Number", historyId],
            ["Visits Found", String(historyVisits.length)],
            ["Incidents Found", String(historyIncidents.length)],
          ],
          theme: "grid",
          headStyles: {
            fillColor: palette.primary,
            textColor: [255, 255, 255],
          },
          styles: {
            textColor: palette.ink,
          },
        });
      } else {
        autoTable(doc, {
          startY: tableY + 8,
          head: [["Field", "Value"]],
          body: [["Status", "No visitor history loaded for this report."]],
          theme: "grid",
          headStyles: {
            fillColor: palette.primary,
            textColor: [255, 255, 255],
          },
          styles: {
            textColor: palette.ink,
          },
        });
      }
    }

    const filenamePrefix = overrides.filenamePrefix || "vms";
    const filename = `${filenamePrefix}-${reportType}-${snapshot.range.startDate}-to-${snapshot.range.endDate}.pdf`;

    const totalPages = doc.getNumberOfPages();
    for (let index = 1; index <= totalPages; index += 1) {
      doc.setPage(index);
      doc.setFontSize(9);
      doc.setTextColor(...palette.slate);
      doc.text(
        `Fusion VMS · Security Report · Page ${index} of ${totalPages}`,
        40,
        doc.internal.pageSize.getHeight() - 18,
      );
    }

    doc.save(filename);

    setLastReportSnapshot(snapshot);
    setActionStatus({
      type: "success",
      message: `PDF downloaded: ${filename}`,
    });
  };

  const onDownloadVisitorRecordsPdf = () =>
    onDownloadReportPdf({
      reportType: "visitor_movement",
      title: "Visitor Records Snapshot",
      sections: {
        visitors: true,
        incidents: false,
        personnel: false,
        vip: false,
        history: false,
      },
      filenamePrefix: "vms-visitor-records",
    });

  const onDownloadSecuritySnapshotPdf = () =>
    onDownloadReportPdf({
      reportType: "security_snapshot",
      title: "Security Snapshot",
      sections: {
        visitors: false,
        incidents: true,
        personnel: true,
        vip: false,
        history: false,
        blacklist: true,
      },
      filenamePrefix: "vms-security-snapshot",
    });

  const onDownloadRegistrationsPdf = () =>
    onDownloadReportPdf({
      reportType: "new_registrations",
      title: "New Registrations",
      visitors: recentRegistrations.filter((row) =>
        isWithinDateRange(
          row.registered_at,
          reportOptions.startDate,
          reportOptions.endDate,
        ),
      ),
      sections: {
        visitors: true,
        incidents: false,
        personnel: false,
        vip: false,
        history: false,
        blacklist: false,
      },
      filenamePrefix: "vms-new-registrations",
    });

  const onImportData = async () => {
    let fieldMapping = {};
    let rows = [];

    try {
      const mappingSource = importFieldMappingInput.trim();
      if (mappingSource) {
        fieldMapping = JSON.parse(mappingSource);
      }

      const rowsSource = importRowsInput.trim();
      if (!rowsSource) {
        throw new Error("rows JSON is required");
      }

      rows = JSON.parse(rowsSource);

      if (fieldMapping === null || Array.isArray(fieldMapping)) {
        throw new Error("field_mapping must be a JSON object");
      }

      if (!Array.isArray(rows)) {
        throw new Error("rows must be a JSON array");
      }
    } catch (error) {
      setActionStatus({
        type: "error",
        message: `import-data failed: ${error.message}`,
      });
      return;
    }

    setImportLoading(true);
    setActionStatus(null);
    try {
      const { data } = await importVisitorData({
        format: importFormat,
        field_mapping: fieldMapping,
        rows,
      });

      const operationText =
        data?.operation_id !== undefined
          ? ` (operation #${data.operation_id})`
          : "";
      const importedCount = Number(data?.imported_count ?? rows.length);
      const failedCount = Number(data?.failed_count ?? 0);
      setActionStatus({
        type: "success",
        message: `${data?.detail || "Import submitted"}${operationText} - imported: ${importedCount}, failed: ${failedCount}`,
      });

      if (importedCount > 0) {
        try {
          const activeResponse = await fetchActiveVisitors();
          setActiveVisitors(parseVisitorRecords(activeResponse.data));
        } catch (_error) {
          // Keep import success response even when background refresh fails.
        }
      }
    } catch (error) {
      handleFailure("import-data", error);
    } finally {
      setImportLoading(false);
    }
  };

  const onExportData = async () => {
    if (!ensureAdminAction("export-data")) {
      return;
    }

    if (!exportStartDate || !exportEndDate) {
      setActionStatus({
        type: "error",
        message: "export-data failed: start and end dates are required",
      });
      return;
    }

    if (exportStartDate > exportEndDate) {
      setActionStatus({
        type: "error",
        message:
          "export-data failed: start date must be before or equal to end date",
      });
      return;
    }

    setExportLoading(true);
    setActionStatus(null);
    try {
      const { data } = await exportVisitorData({
        format: exportFormat,
        start_date: exportStartDate,
        end_date: exportEndDate,
      });

      const rows = Array.isArray(data?.data) ? data.data : [];
      setExportPreviewRows(rows.slice(0, 10));

      const downloadedFile = downloadExportRows(
        rows,
        exportFormat,
        exportStartDate,
        exportEndDate,
      );

      const operationText =
        data?.operation_id !== undefined
          ? ` (operation #${data.operation_id})`
          : "";

      setActionStatus({
        type: "success",
        message: `${data?.detail || "Export completed"}${operationText} - downloaded ${rows.length} rows as ${downloadedFile}`,
      });
    } catch (error) {
      handleFailure("export-data", error);
    } finally {
      setExportLoading(false);
    }
  };

  const onRefreshEscortAssignments = async () => {
    if (!ensureAdminAction("escort-refresh")) {
      return;
    }

    setEscortLoading(true);
    try {
      const rows = await syncEscortAssignments();
      setActionStatus({
        type: "success",
        message: `escort-refresh completed: ${rows.length} assignments loaded`,
      });
    } catch (error) {
      handleFailure("escort-refresh", error);
    } finally {
      setEscortLoading(false);
    }
  };

  const onAssignEscort = async () => {
    if (!ensureAdminAction("escort-assign")) {
      return;
    }

    const visitValue = String(escortVisitId || "").trim();
    const visitNumber = Number(visitValue);
    if (!visitValue || !Number.isInteger(visitNumber) || visitNumber <= 0) {
      setActionStatus({
        type: "error",
        message: "escort-assign failed: valid visit ID is required",
      });
      return;
    }

    const selectedEscort = String(escortOfficerId || "").trim();
    let resolvedEscortId = Number(selectedEscort);

    if (!selectedEscort) {
      const autoPick = availableEscortOptions[0] || escortOfficerOptions[0];
      if (!autoPick) {
        setActionStatus({
          type: "error",
          message:
            "escort-assign failed: no qualified on-duty escort available",
        });
        return;
      }
      resolvedEscortId = Number(autoPick.value);
    }

    if (!Number.isInteger(resolvedEscortId) || resolvedEscortId <= 0) {
      setActionStatus({
        type: "error",
        message: "escort-assign failed: invalid escort selection",
      });
      return;
    }

    setEscortLoading(true);
    try {
      const { data } = await assignEscort({
        visit_id: visitNumber,
        escort_id: resolvedEscortId,
        notes: escortNotes.trim(),
      });

      if (data?.id) {
        setEscortAssignments((previous) => {
          const withoutCurrent = previous.filter(
            (row) => Number(row.id) !== Number(data.id),
          );
          return [{ ...data, released: false }, ...withoutCurrent];
        });
      }

      try {
        await syncEscortAssignments();
      } catch (_error) {
        // Keep optimistic state if fetch refresh fails.
      }

      setEscortOfficerId("");
      setActionStatus({
        type: "success",
        message: `escort-assign completed: assignment #${data?.id || "-"} for visit ${visitNumber}`,
      });
    } catch (error) {
      handleFailure("escort-assign", error);
    } finally {
      setEscortLoading(false);
    }
  };

  const onReleaseEscort = async (assignmentId) => {
    if (!ensureAdminAction("escort-release")) {
      return;
    }

    setEscortLoading(true);
    try {
      await releaseEscortAssignment(assignmentId);

      setEscortAssignments((previous) =>
        previous.map((row) =>
          Number(row.id) === Number(assignmentId)
            ? {
                ...row,
                released: true,
                released_at: new Date().toISOString(),
              }
            : row,
        ),
      );

      try {
        await syncEscortAssignments();
      } catch (_error) {
        // Keep optimistic state if fetch refresh fails.
      }

      setActionStatus({
        type: "success",
        message: `escort-release completed: assignment #${assignmentId}`,
      });
    } catch (error) {
      handleFailure("escort-release", error);
    } finally {
      setEscortLoading(false);
    }
  };

  const onRefreshBlacklist = async () => {
    setBlacklistLoading(true);
    try {
      const { data } = await fetchBlacklistEntries();
      const entries = Array.isArray(data) ? data : [];
      setBlacklistEntries(entries);
      setActionStatus({
        type: "success",
        message: `blacklist loaded: ${entries.length} entries`,
      });
    } catch (error) {
      handleFailure("blacklist", error);
    } finally {
      setBlacklistLoading(false);
    }
  };

  const onAddBlacklistEntry = async () => {
    const idNumber = blacklistIdNumber.trim();
    const reason = blacklistReason.trim();
    const evidence = blacklistEvidence.trim();

    if (!idNumber || !reason || !evidence) {
      setActionStatus({
        type: "error",
        message:
          "blacklist-add failed: ID number, reason, and evidence are required",
      });
      return;
    }

    setBlacklistLoading(true);
    try {
      const { data } = await addBlacklistEntry({
        id_number: idNumber,
        reason,
        evidence,
      });

      const nextEntry = {
        ...data,
        created_at: new Date().toISOString(),
      };
      setBlacklistEntries((previous) => [nextEntry, ...previous]);
      setBlacklistIdNumber("");
      setBlacklistReason("");
      setBlacklistEvidence("");
      setActionStatus({
        type: "success",
        message: `blacklist-add completed: ${idNumber}`,
      });
    } catch (error) {
      handleFailure("blacklist-add", error);
    } finally {
      setBlacklistLoading(false);
    }
  };

  const onRemoveBlacklistEntry = async (entryId) => {
    setBlacklistLoading(true);
    try {
      await removeBlacklistEntry(entryId);
      setBlacklistEntries((previous) =>
        previous.filter((entry) => Number(entry.id) !== Number(entryId)),
      );
      setActionStatus({
        type: "success",
        message: `blacklist-remove completed: entry ${entryId}`,
      });
    } catch (error) {
      handleFailure("blacklist-remove", error);
    } finally {
      setBlacklistLoading(false);
    }
  };

  const onFetchBlacklistAudit = async () => {
    const query = blacklistAuditQuery.trim();
    if (!query) {
      setActionStatus({
        type: "error",
        message: "blacklist-audit failed: provide an ID number",
      });
      return;
    }

    setBlacklistAuditLoading(true);
    try {
      const { data } = await fetchBlacklistAudit(query);
      const entries = Array.isArray(data) ? data : [];
      setBlacklistAuditEntries(entries);
      setActionStatus({
        type: "success",
        message: `blacklist-audit loaded: ${entries.length} events`,
      });
    } catch (error) {
      handleFailure("blacklist-audit", error);
    } finally {
      setBlacklistAuditLoading(false);
    }
  };

  const syncSystemConfigurationData = async () => {
    const [configsRes, historyRes, hoursRes, zonesRes] = await Promise.all([
      fetchSystemConfigs(),
      fetchConfigHistory(),
      fetchVisitingHours(),
      fetchAccessZones(),
    ]);

    const configRows = Array.isArray(configsRes.data) ? configsRes.data : [];
    const historyRows = Array.isArray(historyRes.data) ? historyRes.data : [];
    const hoursRows = Array.isArray(hoursRes.data) ? hoursRes.data : [];
    const zoneRows = Array.isArray(zonesRes.data) ? zonesRes.data : [];

    setSystemConfigs(configRows);
    setConfigHistory(historyRows);
    setVisitingHours(hoursRows);
    setAccessZoneConfigs(zoneRows);

    return {
      configRows,
      historyRows,
      hoursRows,
      zoneRows,
    };
  };

  const onRefreshSystemConfiguration = async () => {
    if (!ensureAdminAction("config-refresh")) {
      return;
    }

    setConfigLoading(true);
    try {
      const snapshot = await syncSystemConfigurationData();
      setActionStatus({
        type: "success",
        message: `config-refresh completed: ${snapshot.configRows.length} settings, ${snapshot.historyRows.length} change logs`,
      });
    } catch (error) {
      handleFailure("config-refresh", error);
    } finally {
      setConfigLoading(false);
    }
  };

  const onApplySystemConfig = async () => {
    if (!ensureAdminAction("config-apply")) {
      return;
    }

    const key = configKey.trim().toLowerCase();
    const value = configValue.trim();
    const description = configDescription.trim();

    if (!key || !value) {
      setActionStatus({
        type: "error",
        message: "config-apply failed: key and value are required",
      });
      return;
    }

    setConfigLoading(true);
    try {
      const { data } = await updateSystemConfig({
        key,
        value,
        description,
      });
      await syncSystemConfigurationData();
      setActionStatus({
        type: "success",
        message: data?.detail || `config-apply completed: ${key}`,
      });
    } catch (error) {
      handleFailure("config-apply", error);
    } finally {
      setConfigLoading(false);
    }
  };

  const onApplyVisitingHours = async () => {
    if (!ensureAdminAction("visiting-hours")) {
      return;
    }

    if (!visitingHoliday && (!visitingStartTime || !visitingEndTime)) {
      setActionStatus({
        type: "error",
        message: "visiting-hours failed: start and end times are required",
      });
      return;
    }

    if (!visitingHoliday && visitingStartTime >= visitingEndTime) {
      setActionStatus({
        type: "error",
        message:
          "visiting-hours failed: start time must be earlier than end time",
      });
      return;
    }

    setConfigLoading(true);
    try {
      const { data } = await updateVisitingHours({
        day: visitingDay,
        start_time: visitingHoliday ? null : visitingStartTime,
        end_time: visitingHoliday ? null : visitingEndTime,
        is_holiday: visitingHoliday,
      });
      await syncSystemConfigurationData();
      setActionStatus({
        type: "success",
        message: `visiting-hours completed: ${data?.day || visitingDay}`,
      });
    } catch (error) {
      handleFailure("visiting-hours", error);
    } finally {
      setConfigLoading(false);
    }
  };

  const onApplyAccessZone = async () => {
    if (!ensureAdminAction("access-zone")) {
      return;
    }

    const name = zoneName.trim().toLowerCase();
    if (!name) {
      setActionStatus({
        type: "error",
        message: "access-zone failed: zone name is required",
      });
      return;
    }

    setConfigLoading(true);
    try {
      const { data } = await updateAccessZone({
        name,
        description: zoneDescription.trim(),
        requires_vip: zoneRequiresVip,
        requires_escort: zoneRequiresEscort,
        is_restricted: zoneRestricted,
        active: zoneActive,
      });
      await syncSystemConfigurationData();
      setZoneName("");
      setZoneDescription("");
      setZoneRequiresVip(false);
      setZoneRequiresEscort(false);
      setZoneRestricted(false);
      setZoneActive(true);
      setActionStatus({
        type: "success",
        message: `access-zone completed: ${data?.name || name}`,
      });
    } catch (error) {
      handleFailure("access-zone", error);
    } finally {
      setConfigLoading(false);
    }
  };

  const onAddSecurityPersonnel = () => {
    if (!newStaffName.trim()) {
      setActionStatus({
        type: "error",
        message: "security-personnel failed: staff name is required",
      });
      return;
    }

    const newRecord = {
      id: Date.now(),
      name: newStaffName.trim(),
      role: newStaffRole,
      shift: newStaffShift,
      status: "on-duty",
    };

    setSecurityPersonnel((previous) => [newRecord, ...previous]);
    setNewStaffName("");
    setActionStatus({
      type: "success",
      message: `security-personnel completed: ${newRecord.name} added`,
    });
  };

  const onTogglePersonnelStatus = (id) => {
    setSecurityPersonnel((previous) =>
      previous.map((member) =>
        member.id === id
          ? {
              ...member,
              status: member.status === "on-duty" ? "off-duty" : "on-duty",
            }
          : member,
      ),
    );
  };

  const onAddVipPermission = () => {
    if (!vipVisitorName.trim()) {
      setActionStatus({
        type: "error",
        message: "vip-permission failed: visitor name is required",
      });
      return;
    }

    const newPermission = {
      id: Date.now(),
      visitor: vipVisitorName.trim(),
      access_level: vipAccessLevel,
      active: true,
    };

    setVipPermissions((previous) => [newPermission, ...previous]);
    setVipVisitorName("");
    setActionStatus({
      type: "success",
      message: `vip-permission completed: access granted to ${newPermission.visitor}`,
    });
  };

  const onToggleVipPermission = (id) => {
    setVipPermissions((previous) =>
      previous.map((record) =>
        record.id === id ? { ...record, active: !record.active } : record,
      ),
    );
  };

  const escortOfficerSelectOptions = escortOfficerOptions.map((option) => ({
    value: option.value,
    label: option.assigned ? `${option.label} (busy)` : option.label,
    disabled: option.assigned,
  }));

  const metrics = {
    activeVisitors: activeVisitors.length,
    openIncidents: incidentLog.length,
    vipAccess: vipPermissions.filter((record) => record.active).length,
    blacklistedVisitors: blacklistEntries.filter(
      (entry) => entry.active !== false,
    ).length,
    staffOnDuty: securityPersonnel.filter(
      (member) => member.status === "on-duty",
    ).length,
    recentRegistrations: recentRegistrations.length,
    currentVisitStatus: currentVisitStatus || "not-started",
  };

  return {
    registerPayload,
    setRegisterPayload,
    visitId,
    setVisitId,
    authorizedZones,
    setAuthorizedZones,
    gateName,
    setGateName,
    itemsDeclared,
    setItemsDeclared,
    denyReason,
    setDenyReason,
    denyRemarks,
    setDenyRemarks,
    incidentPayload,
    setIncidentPayload,
    activeVisitors,
    setActiveVisitors,
    recentRegistrations,
    setRecentRegistrations,
    incidentLog,
    setIncidentLog,
    securityPersonnel,
    setSecurityPersonnel,
    vipPermissions,
    setVipPermissions,
    blacklistEntries,
    setBlacklistEntries,
    newStaffName,
    setNewStaffName,
    newStaffRole,
    setNewStaffRole,
    newStaffShift,
    setNewStaffShift,
    vipVisitorName,
    setVipVisitorName,
    vipAccessLevel,
    setVipAccessLevel,
    actionStatus,
    setActionStatus,
    currentVisitStatus,
    setCurrentVisitStatus,
    isLoading,
    passQrCode,
    reportOptions,
    setReportOptions,
    updateReportOption,
    visitorHistoryQuery,
    setVisitorHistoryQuery,
    visitorHistoryResult,
    visitorHistoryLoading,
    importFormat,
    setImportFormat,
    importFieldMappingInput,
    setImportFieldMappingInput,
    importRowsInput,
    setImportRowsInput,
    importLoading,
    exportFormat,
    setExportFormat,
    exportStartDate,
    setExportStartDate,
    exportEndDate,
    setExportEndDate,
    exportLoading,
    exportPreviewRows,
    escortVisitId,
    setEscortVisitId,
    escortOfficerId,
    setEscortOfficerId,
    escortNotes,
    setEscortNotes,
    escortAssignments,
    escortLoading,
    escortOfficerSelectOptions,
    blacklistLoading,
    blacklistAuditLoading,
    blacklistIdNumber,
    setBlacklistIdNumber,
    blacklistReason,
    setBlacklistReason,
    blacklistEvidence,
    setBlacklistEvidence,
    blacklistAuditQuery,
    setBlacklistAuditQuery,
    blacklistAuditEntries,
    configLoading,
    systemConfigs,
    configHistory,
    visitingHours,
    accessZoneConfigs,
    configKey,
    setConfigKey,
    configValue,
    setConfigValue,
    configDescription,
    setConfigDescription,
    visitingDay,
    setVisitingDay,
    visitingStartTime,
    setVisitingStartTime,
    visitingEndTime,
    setVisitingEndTime,
    visitingHoliday,
    setVisitingHoliday,
    zoneName,
    setZoneName,
    zoneDescription,
    setZoneDescription,
    zoneRequiresVip,
    setZoneRequiresVip,
    zoneRequiresEscort,
    setZoneRequiresEscort,
    zoneRestricted,
    setZoneRestricted,
    zoneActive,
    setZoneActive,
    metrics,
    onRegisterVisitor,
    onVerifyVisitor,
    onIssuePass,
    onRecordEntry,
    onRecordExit,
    onDenyEntry,
    onRefreshActiveVisitors,
    onLogIncident,
    onGenerateReport,
    onDownloadReportPdf,
    onDownloadVisitorRecordsPdf,
    onDownloadSecuritySnapshotPdf,
    onDownloadRegistrationsPdf,
    onImportData,
    onExportData,
    onRefreshEscortAssignments,
    onAssignEscort,
    onReleaseEscort,
    onRefreshBlacklist,
    onAddBlacklistEntry,
    onRemoveBlacklistEntry,
    onFetchBlacklistAudit,
    onRefreshSystemConfiguration,
    onApplySystemConfig,
    onApplyVisitingHours,
    onApplyAccessZone,
    onFetchVisitorHistory,
    onAddSecurityPersonnel,
    onTogglePersonnelStatus,
    onAddVipPermission,
    onToggleVipPermission,
  };
}

export default useVmsController;
