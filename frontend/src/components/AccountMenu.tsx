import { FormEvent, useEffect, useState } from "react";
import {
  Badge,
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
  LockClosedIcon,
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
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            <IconButton variant="soft" color="gray" radius="full" aria-label="Account options">
              <GearIcon />
            </IconButton>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Label>{user.username}</DropdownMenu.Label>
            <DropdownMenu.Separator />
            <DropdownMenu.Item onSelect={() => setPasswordOpen(true)}>
              <LockClosedIcon /> Change password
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
          ) : auditEvents.length === 0 ? (
            <Text color="gray">No audit events recorded yet.</Text>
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
                        </Badge>
                      </Table.Cell>
                      <Table.Cell>{event.scope}</Table.Cell>
                      <Table.Cell>{event.detail}</Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Root>
    </>
  );
}

interface PasswordChangeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function PasswordChangeDialog({ open, onOpenChange }: PasswordChangeDialogProps) {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) {
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setErrors({});
      setGeneralError("");
      setSuccessMessage("");
    }
  }, [open]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setGeneralError("");
    setSuccessMessage("");
    try {
      const result = await api<{ message: string }>("/api/auth/password/", {
        method: "POST",
        body: JSON.stringify({
          old_password: oldPassword,
          new_password: newPassword,
          new_password_confirm: confirmPassword,
        }),
      });
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMessage(result.message || "Password updated.");
    } catch (error) {
      setGeneralError(errorMessage(error));
      setErrors(fieldErrors(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content maxWidth="420px">
        <Dialog.Title>Change password</Dialog.Title>
        <Dialog.Description size="2" color="gray">
          Choose a new password of at least 8 characters.
        </Dialog.Description>
        {generalError ? (
          <Callout.Root color="red" mt="3" role="alert">
            <Callout.Text>{generalError}</Callout.Text>
          </Callout.Root>
        ) : null}
        {successMessage ? (
          <Callout.Root color="green" mt="3" role="status">
            <Callout.Text>{successMessage}</Callout.Text>
          </Callout.Root>
        ) : null}
        <form onSubmit={handleSubmit} noValidate>
          <Flex direction="column" gap="3" mt="4">
            <Field label="Current password" htmlFor="password-current" error={errors.old_password}>
              <TextField.Root
                id="password-current"
                type="password"
                autoComplete="current-password"
                value={oldPassword}
                onChange={(event) => setOldPassword(event.target.value)}
                required
              />
            </Field>
            <Field label="New password" htmlFor="password-new" error={errors.new_password1}>
              <TextField.Root
                id="password-new"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
            </Field>
            <Field
              label="Confirm new password"
              htmlFor="password-confirm"
              error={errors.new_password2}
            >
              <TextField.Root
                id="password-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </Field>
            <Flex justify="end" gap="2" mt="2">
              <Dialog.Close>
                <Button type="button" variant="soft" color="gray">Cancel</Button>
              </Dialog.Close>
              <Button type="submit" loading={saving}>Update password</Button>
            </Flex>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
}
