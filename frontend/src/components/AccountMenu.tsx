import { FormEvent, useEffect, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Callout,
  Dialog,
  DropdownMenu,
  Flex,
  IconButton,
  Table,
  Text,
  TextField,
} from "@radix-ui/themes";
import {
  ClockIcon,
  ExitIcon,
  GearIcon,
  LockIcon,
  UpdateIcon,
} from "@radix-ui/react-icons";
import { api, AuditEvent, AuthUser, errorMessage, fieldErrors } from "../api";
import { Field } from "../Field";

interface AccountMenuProps {
  user: AuthUser;
  onSignedOut: (message: string) => void;
}

export function AccountMenu({ user, onSignedOut }: AccountMenuProps) {
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout() {
    setSigningOut(true);
    try {
      await api("/api/auth/logout/", { method: "POST" });
      onSignedOut("You have been signed out.");
    } catch {
      onSignedOut("You have been signed out.");
    } finally {
      setSigningOut(false);
    }
  }

  async function openAuditTrail() {
    setAuditOpen(true);
    setAuditLoading(true);
    setAuditError("");
    try {
      const data = await api<{ events: AuditEvent[] }>("/api/audit-events/");
      setAuditEvents(data.events);
    } catch (err) {
      setAuditError(errorMessage(err));
    } finally {
      setAuditLoading(false);
    }
  }

  return (
    <>
      <Flex align="center" gap="2" wrap="wrap">
        <Badge variant="soft" color={user.is_principal ? "grass" : "blue"} size="2">
          {user.role}
        </Badge>
        <Text size="2" weight="medium" style={{ color: "white" }}>
          {user.full_name}
        </Text>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            <IconButton variant="soft" color="gray" radius="full" aria-label="Account options">
              <GearIcon />
            </IconButton>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Label>
              {user.username} · {user.role}
            </DropdownMenu.Label>
            <DropdownMenu.Separator />
            <DropdownMenu.Item onSelect={() => setPasswordOpen(true)}>
              <LockIcon /> Change password
            </DropdownMenu.Item>
            {user.is_principal ? (
              <DropdownMenu.Item onSelect={() => void openAuditTrail()}>
                <ClockIcon /> Audit trail
              </DropdownMenu.Item>
            ) : null}
            <DropdownMenu.Separator />
            <DropdownMenu.Item color="red" onSelect={() => void handleLogout()} disabled={signingOut}>
              <ExitIcon /> Sign out
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
        <Button
          variant="soft"
          color="gray"
          size="2"
          onClick={() => void handleLogout()}
          loading={signingOut}
        >
          <ExitIcon /> Sign out
        </Button>
      </Flex>

      <PasswordChangeDialog open={passwordOpen} onOpenChange={setPasswordOpen} />

      <Dialog.Root open={auditOpen} onOpenChange={setAuditOpen}>
        <Dialog.Content maxWidth="860px">
          <Dialog.Title>Audit trail</Dialog.Title>
          <Dialog.Description size="2" color="gray" mb="3">
            Authentication events and access decisions recorded by Greenwood Admin.
          </Dialog.Description>
          {auditError ? (
            <Callout.Root color="red" mb="3">
              <Callout.Text>{auditError}</Callout.Text>
            </Callout.Root>
          ) : null}
          {auditLoading ? (
            <Text color="gray">Loading audit trail…</Text>
          ) : (
            <div className="table-scroll" style={{ maxHeight: "60vh", overflowY: "auto" }}>
              <Table.Root size="1">
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeaderCell>Time</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>User</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Event</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Scope</Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell>Details</Table.ColumnHeaderCell>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {auditEvents.map((event) => (
                    <Table.Row key={event.id}>
                      <Table.Cell>{new Date(event.created_at).toLocaleString()}</Table.Cell>
                      <Table.Cell>{event.username || "—"}</Table.Cell>
                      <Table.Cell>
                        <Badge color={event.success ? "green" : "red"} variant="soft">
                          {event.action}
