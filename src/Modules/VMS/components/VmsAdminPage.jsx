import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Container,
  Divider,
  Group,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import LoadingSpinner from "./LoadingSpinner";
import VmsTable from "./VmsTable";
import { shiftOptions, staffRoleOptions, vipAccessOptions } from "./helpers";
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

const importFormatOptions = [
  { value: "json", label: "JSON" },
  { value: "csv", label: "CSV" },
  { value: "xlsx", label: "XLSX" },
];

const visitingDayOptions = [
  { value: "monday", label: "Monday" },
  { value: "tuesday", label: "Tuesday" },
  { value: "wednesday", label: "Wednesday" },
  { value: "thursday", label: "Thursday" },
  { value: "friday", label: "Friday" },
  { value: "saturday", label: "Saturday" },
  { value: "sunday", label: "Sunday" },
];

function VmsAdminPage() {
  const controller = useVmsController();
  const activeEscortAssignments = controller.escortAssignments.filter(
    (assignment) => assignment?.released !== true,
  );
  const releasedEscortAssignments = controller.escortAssignments
    .filter((assignment) => assignment?.released === true)
    .slice(-5)
    .reverse();

  return (
    <Container size="lg" py="xl" className="vmsPage vmsThemeLight">
      <Group justify="space-between" align="center">
        <Title order={2}>VMS Admin Console</Title>
        <Badge variant="light" color="lime" size="lg">
          Supervisor and Administrator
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
        <Title order={3}>Security Supervision and Administration</Title>
        <SimpleGrid cols={{ base: 2, md: 5 }} mt="md" spacing="sm">
          <Card className="vmsMetricCard" padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              Active Visitors
            </Text>
            <Title order={3}>{controller.metrics.activeVisitors}</Title>
          </Card>
          <Card className="vmsMetricCard" padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              Open Incidents
            </Text>
            <Title order={3}>{controller.metrics.openIncidents}</Title>
          </Card>
          <Card className="vmsMetricCard" padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              Active VIP Access
            </Text>
            <Title order={3}>{controller.metrics.vipAccess}</Title>
          </Card>
          <Card className="vmsMetricCard" padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              Staff On Duty
            </Text>
            <Title order={3}>{controller.metrics.staffOnDuty}</Title>
          </Card>
          <Card className="vmsMetricCard" padding="sm" radius="md">
            <Text size="xs" c="dimmed">
              Blacklisted IDs
            </Text>
            <Title order={3}>{controller.metrics.blacklistedVisitors}</Title>
          </Card>
        </SimpleGrid>
      </Paper>

      <Stack gap="lg" mt="lg">
        <Paper withBorder p="md" radius="md">
          <Title order={4}>Administrative Overview</Title>
          <Text size="sm" c="dimmed" mt={4}>
            Admin panel for managing security staffing and VIP permissions.
          </Text>
          <Group mt="sm">
            <Button color="cyan" onClick={controller.onRefreshActiveVisitors}>
              Refresh Active Visitors
            </Button>
          </Group>
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Group justify="space-between" align="center">
            <div>
              <Title order={4}>System Configuration Management</Title>
              <Text size="sm" c="dimmed" mt={4}>
                Admin-only workflow for validation, conflict checks, cache
                updates, audit logs, and notifications.
              </Text>
            </div>
            <Group>
              <Badge color="blue" variant="light">
                Admin Only
              </Badge>
              <Button
                color="blue"
                variant="light"
                loading={controller.configLoading}
                onClick={controller.onRefreshSystemConfiguration}
              >
                Refresh Config Data
              </Button>
            </Group>
          </Group>

          <Divider my="sm" />

          <Stack gap="sm">
            <Title order={5}>Apply System Setting</Title>
            <Group grow align="end">
              <TextInput
                label="Config Key"
                placeholder="max_daily_visitors"
                value={controller.configKey}
                onChange={(event) =>
                  controller.setConfigKey(event.currentTarget.value)
                }
              />
              <TextInput
                label="Config Value"
                placeholder="500"
                value={controller.configValue}
                onChange={(event) =>
                  controller.setConfigValue(event.currentTarget.value)
                }
              />
              <TextInput
                label="Description"
                placeholder="Daily capacity for visitors"
                value={controller.configDescription}
                onChange={(event) =>
                  controller.setConfigDescription(event.currentTarget.value)
                }
              />
              <Button
                color="blue"
                loading={controller.configLoading}
                onClick={controller.onApplySystemConfig}
              >
                Apply Configuration
              </Button>
            </Group>
          </Stack>

          <Divider my="sm" />

          <Stack gap="sm">
            <Title order={5}>Configure Visiting Hours</Title>
            <Group grow align="end">
              <Select
                label="Day"
                data={visitingDayOptions}
                value={controller.visitingDay}
                onChange={(value) =>
                  controller.setVisitingDay(value || "monday")
                }
              />
              <TextInput
                label="Start Time"
                type="time"
                value={controller.visitingStartTime}
                disabled={controller.visitingHoliday}
                onChange={(event) =>
                  controller.setVisitingStartTime(event.currentTarget.value)
                }
              />
              <TextInput
                label="End Time"
                type="time"
                value={controller.visitingEndTime}
                disabled={controller.visitingHoliday}
                onChange={(event) =>
                  controller.setVisitingEndTime(event.currentTarget.value)
                }
              />
              <Checkbox
                label="Holiday"
                checked={controller.visitingHoliday}
                onChange={(event) =>
                  controller.setVisitingHoliday(event.currentTarget.checked)
                }
              />
              <Button
                color="blue"
                loading={controller.configLoading}
                onClick={controller.onApplyVisitingHours}
              >
                Save Hours
              </Button>
            </Group>
          </Stack>

          <Divider my="sm" />

          <Stack gap="sm">
            <Title order={5}>Configure Access Zones</Title>
            <Group grow align="end">
              <TextInput
                label="Zone Name"
                placeholder="server_room"
                value={controller.zoneName}
                onChange={(event) =>
                  controller.setZoneName(event.currentTarget.value)
                }
              />
              <TextInput
                label="Description"
                placeholder="Restricted infra zone"
                value={controller.zoneDescription}
                onChange={(event) =>
                  controller.setZoneDescription(event.currentTarget.value)
                }
              />
              <Checkbox
                label="Requires VIP"
                checked={controller.zoneRequiresVip}
                onChange={(event) =>
                  controller.setZoneRequiresVip(event.currentTarget.checked)
                }
              />
              <Checkbox
                label="Requires Escort"
                checked={controller.zoneRequiresEscort}
                onChange={(event) =>
                  controller.setZoneRequiresEscort(event.currentTarget.checked)
                }
              />
              <Checkbox
                label="Restricted"
                checked={controller.zoneRestricted}
                onChange={(event) =>
                  controller.setZoneRestricted(event.currentTarget.checked)
                }
              />
              <Checkbox
                label="Active"
                checked={controller.zoneActive}
                onChange={(event) =>
                  controller.setZoneActive(event.currentTarget.checked)
                }
              />
              <Button
                color="blue"
                loading={controller.configLoading}
                onClick={controller.onApplyAccessZone}
              >
                Save Zone
              </Button>
            </Group>
          </Stack>

          <Divider my="sm" />

          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="sm">
            <Paper withBorder p="sm" radius="md">
              <Title order={5}>Current Settings</Title>
              {controller.systemConfigs.length === 0 ? (
                <Text size="sm" c="dimmed" mt="sm">
                  No configuration rows available.
                </Text>
              ) : (
                <Stack mt="sm" gap="xs">
                  {controller.systemConfigs.slice(0, 10).map((row) => (
                    <Group key={row.key} justify="space-between" align="start">
                      <div>
                        <Text size="sm" fw={600}>
                          {row.key}
                        </Text>
                        <Text size="xs" c="dimmed">
                          Value: {row.value}
                        </Text>
                        <Text size="xs" c="dimmed">
                          Category: {row.category}
                        </Text>
                      </div>
                      <Badge variant="light" color="blue">
                        {row.updated_by || "system"}
                      </Badge>
                    </Group>
                  ))}
                </Stack>
              )}
            </Paper>

            <Paper withBorder p="sm" radius="md">
              <Title order={5}>Recent Change Log</Title>
              {controller.configHistory.length === 0 ? (
                <Text size="sm" c="dimmed" mt="sm">
                  No configuration changes recorded.
                </Text>
              ) : (
                <Stack mt="sm" gap="xs">
                  {controller.configHistory.slice(0, 10).map((row) => (
                    <Group key={row.id} justify="space-between" align="start">
                      <div>
                        <Text size="sm" fw={600}>
                          {row.key}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {row.old_value || "<empty>"} {"->"}{" "}
                          {row.new_value || "<empty>"}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {row.changed_by || "system"}
                        </Text>
                      </div>
                      <Badge
                        variant="light"
                        color={row.action === "created" ? "teal" : "cyan"}
                      >
                        {row.action}
                      </Badge>
                    </Group>
                  ))}
                </Stack>
              )}
            </Paper>
          </SimpleGrid>

          <Divider my="sm" />

          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="sm">
            <Paper withBorder p="sm" radius="md">
              <Title order={5}>Configured Visiting Hours</Title>
              {controller.visitingHours.length === 0 ? (
                <Text size="sm" c="dimmed" mt="sm">
                  No visiting-hour records configured.
                </Text>
              ) : (
                <Stack mt="sm" gap="xs">
                  {controller.visitingHours.map((row) => (
                    <Group key={row.day} justify="space-between">
                      <Text size="sm">
                        {row.day}:{" "}
                        {row.is_holiday
                          ? "Holiday"
                          : `${row.start_time || "-"} to ${row.end_time || "-"}`}
                      </Text>
                      <Badge
                        variant="light"
                        color={row.active ? "teal" : "gray"}
                      >
                        {row.active ? "active" : "inactive"}
                      </Badge>
                    </Group>
                  ))}
                </Stack>
              )}
            </Paper>

            <Paper withBorder p="sm" radius="md">
              <Title order={5}>Configured Access Zones</Title>
              {controller.accessZoneConfigs.length === 0 ? (
                <Text size="sm" c="dimmed" mt="sm">
                  No access-zone records configured.
                </Text>
              ) : (
                <Stack mt="sm" gap="xs">
                  {controller.accessZoneConfigs.map((row) => (
                    <Group key={row.name} justify="space-between">
                      <Text size="sm">
                        {row.name} · VIP: {row.requires_vip ? "yes" : "no"} ·
                        Escort: {row.requires_escort ? "yes" : "no"}
                      </Text>
                      <Badge
                        variant="light"
                        color={row.active ? "teal" : "gray"}
                      >
                        {row.active ? "active" : "inactive"}
                      </Badge>
                    </Group>
                  ))}
                </Stack>
              )}
            </Paper>
          </SimpleGrid>
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={4}>Admin Reports</Title>
          <Text size="sm" c="dimmed" mt={4}>
            Build and download PDF reports from the administrator dashboard.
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
                  Loaded Visitor:{" "}
                  {controller.visitorHistoryResult?.visitor?.full_name ||
                    "Unknown"}
                </Text>
                <Text size="sm" c="dimmed">
                  ID:{" "}
                  {controller.visitorHistoryResult?.visitor?.id_number ||
                    controller.visitorHistoryResult?.id_number ||
                    "-"}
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

        <Paper withBorder p="md" radius="md">
          <Title order={4}>Manage Security Personnel</Title>
          <Group mt="sm" align="end" grow>
            <TextInput
              label="Staff Name"
              value={controller.newStaffName}
              onChange={(event) =>
                controller.setNewStaffName(event.currentTarget.value)
              }
            />
            <Select
              label="Role"
              value={controller.newStaffRole}
              onChange={(value) =>
                controller.setNewStaffRole(value || "Gate Officer")
              }
              data={staffRoleOptions}
            />
            <Select
              label="Shift"
              value={controller.newStaffShift}
              onChange={(value) =>
                controller.setNewStaffShift(value || "Morning")
              }
              data={shiftOptions}
            />
            <Button onClick={controller.onAddSecurityPersonnel}>
              Add Staff
            </Button>
          </Group>
          <Stack mt="md" gap="xs">
            {controller.securityPersonnel.map((member) => (
              <Group key={member.id} justify="space-between">
                <Text size="sm">
                  {member.name} · {member.role} · {member.shift}
                </Text>
                <Button
                  size="xs"
                  variant="light"
                  color={member.status === "on-duty" ? "green" : "gray"}
                  onClick={() => controller.onTogglePersonnelStatus(member.id)}
                >
                  {member.status}
                </Button>
              </Group>
            ))}
          </Stack>
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={4}>Manage VIP Permission</Title>
          <Group mt="sm" align="end" grow>
            <TextInput
              label="VIP Visitor / Group"
              value={controller.vipVisitorName}
              onChange={(event) =>
                controller.setVipVisitorName(event.currentTarget.value)
              }
            />
            <Select
              label="Access Level"
              value={controller.vipAccessLevel}
              onChange={(value) =>
                controller.setVipAccessLevel(value || "admin_block")
              }
              data={vipAccessOptions}
            />
            <Button color="cyan" onClick={controller.onAddVipPermission}>
              Grant Access
            </Button>
          </Group>
          <Stack mt="md" gap="xs">
            {controller.vipPermissions.map((record) => (
              <Group key={record.id} justify="space-between">
                <Text size="sm">
                  {record.visitor} · {record.access_level}
                </Text>
                <Button
                  size="xs"
                  variant="light"
                  color={record.active ? "teal" : "gray"}
                  onClick={() => controller.onToggleVipPermission(record.id)}
                >
                  {record.active ? "active" : "inactive"}
                </Button>
              </Group>
            ))}
          </Stack>
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={4}>VIP Escort Assignment</Title>
          <Text size="sm" c="dimmed" mt={4}>
            Assign an escort for BR-046 VIP visits. Leave escort empty to
            auto-pick the first available qualified officer.
          </Text>

          <Group mt="sm" align="end" grow>
            <TextInput
              label="Visit ID"
              placeholder="394"
              value={controller.escortVisitId}
              onChange={(event) =>
                controller.setEscortVisitId(event.currentTarget.value)
              }
            />
            <Select
              label="Escort (optional)"
              placeholder="auto-pick available"
              value={controller.escortOfficerId}
              clearable
              onChange={(value) => controller.setEscortOfficerId(value || "")}
              data={controller.escortOfficerSelectOptions}
            />
            <TextInput
              label="Notes"
              value={controller.escortNotes}
              onChange={(event) =>
                controller.setEscortNotes(event.currentTarget.value)
              }
            />
            <Button
              color="blue"
              loading={controller.escortLoading}
              onClick={controller.onAssignEscort}
            >
              Assign Escort
            </Button>
          </Group>

          <Group mt="sm">
            <Button
              variant="light"
              color="blue"
              loading={controller.escortLoading}
              onClick={controller.onRefreshEscortAssignments}
            >
              Refresh Escort Assignments
            </Button>
          </Group>

          {activeEscortAssignments.length === 0 ? (
            <Text size="sm" c="dimmed" mt="sm">
              No escort assignments found.
            </Text>
          ) : (
            <Stack mt="sm" gap="xs">
              {activeEscortAssignments.map((assignment) => (
                <Group
                  key={assignment.id}
                  justify="space-between"
                  align="center"
                >
                  <Text size="sm" style={{ flex: 1, paddingRight: 12 }}>
                    #{assignment.id} · Visit {assignment.visit_id} · Escort ID{" "}
                    {assignment.escort_id} · {assignment.notes || "-"} ·
                    assigned {assignment.created_at || "-"}
                  </Text>
                  <Button
                    size="xs"
                    variant="light"
                    color="red"
                    loading={controller.escortLoading}
                    onClick={() => controller.onReleaseEscort(assignment.id)}
                    styles={{
                      root: {
                        backgroundColor: "rgba(239, 68, 68, 0.16)",
                        color: "rgba(185, 28, 28, 0.95)",
                        border: "1px solid rgba(239, 68, 68, 0.36)",
                      },
                    }}
                  >
                    Release
                  </Button>
                </Group>
              ))}
            </Stack>
          )}

          {releasedEscortAssignments.length > 0 && (
            <>
              <Divider my="sm" />
              <Text size="xs" c="dimmed" fw={600}>
                Recently Released
              </Text>
              <Stack mt="xs" gap="xs">
                {releasedEscortAssignments.map((assignment) => (
                  <Group
                    key={`released-${assignment.id}`}
                    justify="space-between"
                    align="center"
                  >
                    <Text size="xs" c="dimmed">
                      #{assignment.id} · Visit {assignment.visit_id} · Escort ID{" "}
                      {assignment.escort_id} · released{" "}
                      {assignment.released_at || "-"}
                    </Text>
                    <Badge variant="light" color="gray">
                      released
                    </Badge>
                  </Group>
                ))}
              </Stack>
            </>
          )}
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={4}>Manage Blacklist</Title>
          <Text size="sm" c="dimmed" mt={4}>
            Add or remove restricted ID numbers and review audit events.
          </Text>

          <Group mt="sm" align="end" grow>
            <TextInput
              label="ID Number"
              placeholder="DL-09-88442"
              value={controller.blacklistIdNumber}
              onChange={(event) =>
                controller.setBlacklistIdNumber(event.currentTarget.value)
              }
            />
            <TextInput
              label="Reason"
              placeholder="Policy violation"
              value={controller.blacklistReason}
              onChange={(event) =>
                controller.setBlacklistReason(event.currentTarget.value)
              }
            />
            <TextInput
              label="Evidence"
              placeholder="Report ref INC-..."
              value={controller.blacklistEvidence}
              onChange={(event) =>
                controller.setBlacklistEvidence(event.currentTarget.value)
              }
            />
            <Button
              color="blue"
              loading={controller.blacklistLoading}
              onClick={controller.onAddBlacklistEntry}
            >
              Add to Blacklist
            </Button>
          </Group>

          <Group mt="sm">
            <Button
              color="blue"
              variant="light"
              loading={controller.blacklistLoading}
              onClick={controller.onRefreshBlacklist}
            >
              Refresh Blacklist
            </Button>
          </Group>

          {controller.blacklistEntries.length === 0 ? (
            <Text size="sm" c="dimmed" mt="sm">
              No active blacklist entries.
            </Text>
          ) : (
            <Stack mt="sm" gap="xs">
              {controller.blacklistEntries.map((entry) => (
                <Group key={entry.id} justify="space-between" align="start">
                  <div>
                    <Text size="sm" fw={600}>
                      {entry.id_number}
                    </Text>
                    <Text size="xs" c="dimmed">
                      Reason: {entry.reason || "-"}
                    </Text>
                    <Text size="xs" c="dimmed">
                      Added: {entry.created_at || "-"}
                    </Text>
                  </div>
                  <Button
                    size="xs"
                    color="blue"
                    variant="outline"
                    loading={controller.blacklistLoading}
                    onClick={() => controller.onRemoveBlacklistEntry(entry.id)}
                  >
                    Remove
                  </Button>
                </Group>
              ))}
            </Stack>
          )}

          <Divider my="sm" />

          <Group grow align="end">
            <TextInput
              label="Audit by ID Number"
              placeholder="DL-09-88442"
              value={controller.blacklistAuditQuery}
              onChange={(event) =>
                controller.setBlacklistAuditQuery(event.currentTarget.value)
              }
            />
            <Button
              color="blue"
              loading={controller.blacklistAuditLoading}
              onClick={controller.onFetchBlacklistAudit}
            >
              Fetch Audit
            </Button>
          </Group>

          {controller.blacklistAuditEntries.length > 0 && (
            <Stack mt="sm" gap="xs">
              {controller.blacklistAuditEntries.map((entry, index) => (
                <Group
                  key={`${entry.timestamp || index}-${entry.action || "event"}`}
                  justify="space-between"
                >
                  <Text size="sm">
                    {entry.action || "event"} by {entry.performed_by || "-"}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {entry.timestamp || "-"}
                  </Text>
                </Group>
              ))}
            </Stack>
          )}
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={4}>Administrative Actions</Title>
          <Group mt="sm">
            <Button color="cyan" onClick={controller.onRefreshActiveVisitors}>
              View Records
            </Button>
            <Button
              color="teal"
              variant="outline"
              onClick={controller.onGenerateReport}
            >
              Build Reports
            </Button>
            <Button color="blue" onClick={controller.onDownloadReportPdf}>
              Export PDF
            </Button>
          </Group>
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={4}>Import Data</Title>
          <Text size="sm" c="dimmed" mt={4}>
            Submit mapped visitor rows to the VMS import API.
          </Text>
          <Stack mt="sm" gap="sm">
            <Group grow>
              <Select
                label="Format"
                value={controller.importFormat}
                onChange={(value) =>
                  controller.setImportFormat(value || "json")
                }
                data={importFormatOptions}
              />
            </Group>
            <Textarea
              label="Field Mapping (JSON object)"
              minRows={5}
              autosize
              value={controller.importFieldMappingInput}
              onChange={(event) =>
                controller.setImportFieldMappingInput(event.currentTarget.value)
              }
            />
            <Textarea
              label="Rows (JSON array)"
              minRows={7}
              autosize
              value={controller.importRowsInput}
              onChange={(event) =>
                controller.setImportRowsInput(event.currentTarget.value)
              }
            />
            <Group>
              <Button
                color="blue"
                loading={controller.importLoading}
                onClick={controller.onImportData}
              >
                Import Data
              </Button>
            </Group>
          </Stack>
        </Paper>

        <Paper withBorder p="md" radius="md">
          <Title order={4}>Export Data</Title>
          <Text size="sm" c="dimmed" mt={4}>
            Export visitor data for a selected date range in UC10-supported
            formats.
          </Text>
          <Stack mt="sm" gap="sm">
            <Group grow>
              <Select
                label="Format"
                value={controller.exportFormat}
                onChange={(value) =>
                  controller.setExportFormat(value || "json")
                }
                data={importFormatOptions}
              />
              <TextInput
                label="Start Date"
                type="date"
                value={controller.exportStartDate}
                onChange={(event) =>
                  controller.setExportStartDate(event.currentTarget.value)
                }
              />
              <TextInput
                label="End Date"
                type="date"
                value={controller.exportEndDate}
                onChange={(event) =>
                  controller.setExportEndDate(event.currentTarget.value)
                }
              />
            </Group>
            <Textarea
              label="Export Preview (first 10 rows)"
              minRows={6}
              autosize
              readOnly
              value={JSON.stringify(controller.exportPreviewRows, null, 2)}
            />
            <Group>
              <Button
                color="blue"
                loading={controller.exportLoading}
                onClick={controller.onExportData}
              >
                Export Data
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
        staff={controller.securityPersonnel}
        onExportVisitorPdf={controller.onDownloadVisitorRecordsPdf}
        onExportSecurityPdf={controller.onDownloadSecuritySnapshotPdf}
        onExportRegistrationsPdf={controller.onDownloadRegistrationsPdf}
      />
    </Container>
  );
}

export default VmsAdminPage;
