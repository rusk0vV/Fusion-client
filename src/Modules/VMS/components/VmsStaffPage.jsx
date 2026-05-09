import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Container,
  Divider,
  Group,
  List,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import LoadingSpinner from "./LoadingSpinner";
import VmsTable from "./VmsTable";
import {
  denyReasonOptions,
  gateOptions,
  idTypeOptions,
  incidentTypeOptions,
  severityOptions,
  zoneOptions,
} from "./helpers";
import useVmsController from "./useVmsController";
import "./module.css";

const reportTypeOptions = [
  { value: "full_operations", label: "Full Operations" },
  { value: "visitor_movement", label: "Visitor Movement" },
  { value: "incident_summary", label: "Incident Summary" },
  { value: "staff_roster", label: "Staff Roster" },
  { value: "vip_access", label: "VIP Access" },
  { value: "visitor_history", label: "Visitor History" },
];

function VmsStaffPage() {
  const controller = useVmsController();

  return (
    <Container size="lg" py="xl" className="vmsPage vmsThemeLight">
      <Group justify="space-between" align="center">
        <Title order={2}>VMS Staff Desk</Title>
        <Badge variant="light" color="blue" size="lg">
          Gate Operations
        </Badge>
      </Group>
      <Divider my="md" />

      {controller.isLoading && <LoadingSpinner />}

      {controller.actionStatus && (
        <Alert
          color={controller.actionStatus.type === "success" ? "teal" : "red"}
          title={
            controller.actionStatus.type === "success"
              ? "Action Successful"
              : "Action Failed"
          }
          variant="light"
          mb="md"
        >
          {controller.actionStatus.message}
        </Alert>
      )}

      <Paper withBorder p="lg" radius="lg" className="vmsHero">
        <Text className="vmsEyebrow">Role-Specific Console</Text>
        <Title order={3}>Security Personnel Workflow</Title>
        <SimpleGrid cols={{ base: 1, sm: 3 }} mt="md" spacing="sm">
          <Card className="vmsMetricCard" padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              Active Visitors
            </Text>
            <Title order={3}>{controller.metrics.activeVisitors}</Title>
          </Card>
          <Card className="vmsMetricCard" padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              Recently Registered
            </Text>
            <Title order={3}>{controller.metrics.recentRegistrations}</Title>
          </Card>
          <Card className="vmsMetricCard" padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              Current Visit Status
            </Text>
            <Title order={3}>{controller.metrics.currentVisitStatus}</Title>
          </Card>
        </SimpleGrid>
      </Paper>

      <Stack gap="lg" mt="lg">
        <Paper withBorder p="md" radius="md">
          <Title order={4}>Register Visitor</Title>
          <Stack gap="sm" mt="sm">
            <Group grow>
              <TextInput
                label="Full Name"
                value={controller.registerPayload.full_name}
                onChange={(event) =>
                  controller.setRegisterPayload({
                    ...controller.registerPayload,
                    full_name: event.currentTarget.value,
                  })
                }
              />
              <TextInput
                label="ID Number"
                value={controller.registerPayload.id_number}
                onChange={(event) =>
                  controller.setRegisterPayload({
                    ...controller.registerPayload,
                    id_number: event.currentTarget.value,
                  })
                }
              />
            </Group>
            <Group grow>
              <Select
                label="ID Type"
                value={controller.registerPayload.id_type}
                onChange={(value) =>
                  controller.setRegisterPayload({
                    ...controller.registerPayload,
                    id_type: value || "passport",
                  })
                }
                data={idTypeOptions}
              />
              <TextInput
                label="Phone"
                value={controller.registerPayload.contact_phone}
                onChange={(event) =>
                  controller.setRegisterPayload({
                    ...controller.registerPayload,
                    contact_phone: event.currentTarget.value,
                  })
                }
              />
              <TextInput
                label="Email"
                value={controller.registerPayload.contact_email}
                onChange={(event) =>
                  controller.setRegisterPayload({
                    ...controller.registerPayload,
                    contact_email: event.currentTarget.value,
                  })
                }
              />
            </Group>
            <Group grow>
              <TextInput
                label="Host Name"
                value={controller.registerPayload.host_name}
                onChange={(event) =>
                  controller.setRegisterPayload({
                    ...controller.registerPayload,
                    host_name: event.currentTarget.value,
                  })
                }
              />
              <TextInput
                label="Host Department"
                value={controller.registerPayload.host_department}
                onChange={(event) =>
                  controller.setRegisterPayload({
                    ...controller.registerPayload,
                    host_department: event.currentTarget.value,
                  })
                }
              />
            </Group>
            <TextInput
              label="Purpose"
              value={controller.registerPayload.purpose}
              onChange={(event) =>
                controller.setRegisterPayload({
                  ...controller.registerPayload,
                  purpose: event.currentTarget.value,
                })
              }
            />
            <Button color="cyan" onClick={controller.onRegisterVisitor}>
              Register Visitor
            </Button>
          </Stack>
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Group justify="space-between" align="center">
            <Title order={4}>Verify ID and Process Visit</Title>
            <Button
              color="cyan"
              variant="outline"
              onClick={controller.onRefreshActiveVisitors}
            >
              Refresh Active Visitors
            </Button>
          </Group>
          <Stack gap="sm" mt="sm">
            <TextInput
              label="Visit ID"
              value={controller.visitId}
              onChange={(event) =>
                controller.setVisitId(event.currentTarget.value)
              }
            />
            <Group grow>
              <Select
                label="Authorized Zones"
                value={controller.authorizedZones}
                onChange={(value) =>
                  controller.setAuthorizedZones(value || "lobby")
                }
                data={zoneOptions}
              />
              <Select
                label="Gate Name"
                value={controller.gateName}
                onChange={(value) =>
                  controller.setGateName(value || "Main Gate")
                }
                data={gateOptions}
              />
            </Group>
            <TextInput
              label="Items Declared"
              value={controller.itemsDeclared}
              onChange={(event) =>
                controller.setItemsDeclared(event.currentTarget.value)
              }
            />
            <Group>
              <Button
                color="blue"
                onClick={() => controller.onVerifyVisitor(true)}
              >
                Verify ID
              </Button>
              <Button
                color="indigo"
                variant="outline"
                onClick={controller.onIssuePass}
                disabled={
                  !controller.visitId ||
                  !["id_verified", "pass_issued"].includes(
                    controller.currentVisitStatus,
                  )
                }
              >
                Issue Pass
              </Button>
              <Button
                color="teal"
                variant="outline"
                onClick={controller.onRecordEntry}
                disabled={
                  !controller.visitId ||
                  !["pass_issued", "inside"].includes(
                    controller.currentVisitStatus,
                  )
                }
              >
                Record Entry
              </Button>
              <Button
                color="grape"
                variant="outline"
                onClick={controller.onRecordExit}
                disabled={
                  !controller.visitId ||
                  !["inside", "exited"].includes(controller.currentVisitStatus)
                }
              >
                Record Exit
              </Button>
            </Group>
            {controller.passQrCode && (
              <Paper withBorder p="md" radius="md" mt="sm">
                <Title order={5}>Visitor Pass QR Code</Title>
                <Text size="xs" c="dimmed" mb="sm">
                  Scan this QR code at the gate to validate the pass.
                </Text>
                <img
                  src={controller.passQrCode}
                  alt="Visitor Pass QR Code"
                  style={{ maxWidth: 200, display: "block" }}
                />
              </Paper>
            )}
            <Group grow>
              <Select
                label="Deny Reason"
                value={controller.denyReason}
                onChange={(value) =>
                  controller.setDenyReason(value || "invalid_id")
                }
                data={denyReasonOptions}
              />
              <TextInput
                label="Deny Remarks"
                value={controller.denyRemarks}
                onChange={(event) =>
                  controller.setDenyRemarks(event.currentTarget.value)
                }
              />
            </Group>
            <Button
              color="red"
              onClick={controller.onDenyEntry}
              disabled={
                !controller.visitId ||
                controller.currentVisitStatus === "exited"
              }
            >
              Deny Entry
            </Button>
          </Stack>
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={4}>Monitor Visitor Movement</Title>
          <Text size="sm" c="dimmed" mt={4}>
            Shift Lead tools for movement checks and report preparation.
          </Text>
          <Group mt="sm">
            <Button color="cyan" onClick={controller.onRefreshActiveVisitors}>
              Reload Active Visitors
            </Button>
            <Button
              color="teal"
              variant="outline"
              onClick={controller.onGenerateReport}
            >
              Build Operations Snapshot
            </Button>
          </Group>
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={4}>Handle Security Issues</Title>
          <Stack gap="sm" mt="sm">
            <TextInput
              label="Visit ID (optional)"
              value={controller.visitId}
              onChange={(event) =>
                controller.setVisitId(event.currentTarget.value)
              }
            />
            <Group grow>
              <Select
                label="Incident Severity"
                value={controller.incidentPayload.severity}
                onChange={(value) =>
                  controller.setIncidentPayload({
                    ...controller.incidentPayload,
                    severity: value || "medium",
                  })
                }
                data={severityOptions}
              />
              <Select
                label="Incident Type"
                value={controller.incidentPayload.issue_type}
                onChange={(value) =>
                  controller.setIncidentPayload({
                    ...controller.incidentPayload,
                    issue_type: value || "policy_violation",
                  })
                }
                data={incidentTypeOptions}
              />
            </Group>
            <TextInput
              label="Incident Description"
              value={controller.incidentPayload.description}
              onChange={(event) =>
                controller.setIncidentPayload({
                  ...controller.incidentPayload,
                  description: event.currentTarget.value,
                })
              }
            />
            <Button color="red" onClick={controller.onLogIncident}>
              Log Security Incident
            </Button>
          </Stack>
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={5}>Recent Incident Feed</Title>
          {controller.incidentLog.length === 0 ? (
            <Text size="sm" c="dimmed" mt="sm">
              No incidents logged yet.
            </Text>
          ) : (
            <List size="sm" mt="sm" spacing="xs">
              {controller.incidentLog.slice(0, 6).map((incident) => (
                <List.Item key={incident.id}>
                  <Text size="sm">
                    [{incident.severity}] {incident.issue_type} for Visit ID{" "}
                    {incident.visit_id}
                  </Text>
                  {incident.tracking_number && (
                    <Text size="xs" c="dimmed">
                      Tracking: {incident.tracking_number}
                    </Text>
                  )}
                  {incident.escalation_level && (
                    <Text size="xs" c="dimmed">
                      Escalation: L{incident.escalation_level}
                    </Text>
                  )}
                </List.Item>
              ))}
            </List>
          )}
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={4}>Reports and Visitor History</Title>
          <Text size="sm" c="dimmed" mt={4}>
            Build polished PDFs from staff workflow data and load visitor
            history by ID number.
          </Text>

          <Stack mt="sm" gap="sm">
            <Group grow>
              <Select
                label="Report Type"
                value={controller.reportOptions.reportType}
                onChange={(value) =>
                  controller.updateReportOption(
                    "reportType",
                    value || "full_operations",
                  )
                }
                data={reportTypeOptions}
              />
              <TextInput
                label="Start Date"
                type="date"
                value={controller.reportOptions.startDate}
                onChange={(event) =>
                  controller.updateReportOption(
                    "startDate",
                    event.currentTarget.value,
                  )
                }
              />
              <TextInput
                label="End Date"
                type="date"
                value={controller.reportOptions.endDate}
                onChange={(event) =>
                  controller.updateReportOption(
                    "endDate",
                    event.currentTarget.value,
                  )
                }
              />
            </Group>
            <Group>
              <Checkbox
                label="Include Visitor Records"
                checked={controller.reportOptions.includeVisitors}
                onChange={(event) =>
                  controller.updateReportOption(
                    "includeVisitors",
                    event.currentTarget.checked,
                  )
                }
              />
              <Checkbox
                label="Include Incidents"
                checked={controller.reportOptions.includeIncidents}
                onChange={(event) =>
                  controller.updateReportOption(
                    "includeIncidents",
                    event.currentTarget.checked,
                  )
                }
              />
              <Checkbox
                label="Include Personnel"
                checked={controller.reportOptions.includePersonnel}
                onChange={(event) =>
                  controller.updateReportOption(
                    "includePersonnel",
                    event.currentTarget.checked,
                  )
                }
              />
              <Checkbox
                label="Include VIP Access"
                checked={controller.reportOptions.includeVip}
                onChange={(event) =>
                  controller.updateReportOption(
                    "includeVip",
                    event.currentTarget.checked,
                  )
                }
              />
              <Checkbox
                label="Include Visitor History"
                checked={controller.reportOptions.includeHistory}
                onChange={(event) =>
                  controller.updateReportOption(
                    "includeHistory",
                    event.currentTarget.checked,
                  )
                }
              />
              <Checkbox
                label="Include Blacklist"
                checked={controller.reportOptions.includeBlacklist}
                onChange={(event) =>
                  controller.updateReportOption(
                    "includeBlacklist",
                    event.currentTarget.checked,
                  )
                }
              />
            </Group>
            <Group grow align="end">
              <TextInput
                label="Visitor ID (Visit ID or ID Number)"
                placeholder="e.g. 218 or DL-09-88442"
                value={controller.visitorHistoryQuery}
                onChange={(event) =>
                  controller.setVisitorHistoryQuery(event.currentTarget.value)
                }
              />
              <Button
                color="indigo"
                loading={controller.visitorHistoryLoading}
                onClick={controller.onFetchVisitorHistory}
              >
                Fetch Visitor History
              </Button>
            </Group>
            {controller.visitorHistoryResult && (
              <Paper withBorder p="sm" radius="md">
                <Text fw={600} size="sm">
                  History Source:{" "}
                  {controller.visitorHistoryResult.source || "server"}
                </Text>
                <Text size="sm" c="dimmed">
                  Visitor:{" "}
                  {controller.visitorHistoryResult?.visitor?.full_name ||
                    "Unknown"}
                </Text>
                <Text size="sm" c="dimmed">
                  ID:{" "}
                  {controller.visitorHistoryResult?.visitor?.id_number ||
                    controller.visitorHistoryResult?.id_number ||
                    "-"}
                </Text>
                <Text size="sm" c="dimmed">
                  Visits:{" "}
                  {Array.isArray(controller.visitorHistoryResult?.visits)
                    ? controller.visitorHistoryResult.visits.length
                    : 0}{" "}
                  | Incidents:{" "}
                  {Array.isArray(controller.visitorHistoryResult?.incidents)
                    ? controller.visitorHistoryResult.incidents.length
                    : 0}
                </Text>
              </Paper>
            )}
            <Group>
              <Button color="teal" onClick={controller.onGenerateReport}>
                Build Report Summary
              </Button>
              <Button color="blue" onClick={controller.onDownloadReportPdf}>
                Download Security PDF
              </Button>
            </Group>
          </Stack>
        </Paper>
      </Stack>

      <Divider my="lg" />

      <VmsTable
        visitorRows={controller.activeVisitors}
        recentRegistrations={controller.recentRegistrations}
        incidents={controller.incidentLog}
        staff={[]}
        onExportVisitorPdf={controller.onDownloadVisitorRecordsPdf}
        onExportSecurityPdf={controller.onDownloadSecuritySnapshotPdf}
        onExportRegistrationsPdf={controller.onDownloadRegistrationsPdf}
      />
    </Container>
  );
}

export default VmsStaffPage;
