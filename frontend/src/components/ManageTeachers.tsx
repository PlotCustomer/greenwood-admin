import { FormEvent, useState } from "react";
import {
  AlertDialog,
  Box,
  Button,
  Callout,
  Card,
  Dialog,
  Flex,
  Grid,
  Heading,
  IconButton,
  Table,
  Text,
  TextField,
} from "@radix-ui/themes";
import { Pencil2Icon, PlusIcon, TrashIcon, ExclamationTriangleIcon } from "@radix-ui/react-icons";
import { api, errorMessage, fieldErrors, Teacher } from "../api";
import { Field } from "../Field";

interface ManageTeachersProps {
  teachers: Teacher[];
  onChanged: () => Promise<void> | void;
}

interface TeacherFormState {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
}

const EMPTY: TeacherFormState = { first_name: "", last_name: "", email: "", phone: "" };

export function ManageTeachers({ teachers, onChanged }: ManageTeachersProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [form, setForm] = useState<TeacherFormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null);
  const [actionError, setActionError] = useState("");

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
    setGeneralError("");
    setDialogOpen(true);
  }

  function openEdit(teacher: Teacher) {
    setEditing(teacher);
    setForm({
      first_name: teacher.first_name,
      last_name: teacher.last_name,
      email: teacher.email,
      phone: teacher.phone || "",
    });
    setErrors({});
    setGeneralError("");
    setDialogOpen(true);
  }

  function update(field: keyof TeacherFormState, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    setGeneralError("");
    try {
      await api(editing ? `/api/teachers/${editing.id}/` : "/api/teachers/", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(form),
      });
      setDialogOpen(false);
      await onChanged();
    } catch (error) {
      setGeneralError(errorMessage(error));
      setErrors(fieldErrors(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setActionError("");
    try {
      await api(`/api/teachers/${deleteTarget.id}/`, { method: "DELETE" });
      setDeleteTarget(null);
      await onChanged();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  }

  return (
    <Flex direction="column" gap="4">
      <Flex justify="between" align="center" gap="3" wrap="wrap">
        <Box>
          <Heading size="6">Manage teachers</Heading>
          <Text color="gray" size="2">Maintain the teachers who lead classes.</Text>
        </Box>
        <Button onClick={openCreate}><PlusIcon /> Add teacher</Button>
      </Flex>

      {actionError ? (
        <Callout.Root color="red" role="alert">
          <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
          <Callout.Text>{actionError}</Callout.Text>
        </Callout.Root>
      ) : null}

      <Card size="2">
        {teachers.length === 0 ? (
          <Box className="empty-state"><Text color="gray">No teachers added yet.</Text></Box>
        ) : (
          <div className="table-scroll">
            <Table.Root variant="ghost">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeaderCell>Teacher</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Email</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Phone</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {teachers.map((teacher) => (
                  <Table.Row key={teacher.id}>
                    <Table.RowHeaderCell>{teacher.full_name}</Table.RowHeaderCell>
                    <Table.Cell>{teacher.email}</Table.Cell>
                    <Table.Cell>{teacher.phone || <Text color="gray">—</Text>}</Table.Cell>
                    <Table.Cell>
                      <Flex justify="end" gap="2">
                        <IconButton
                          variant="soft"
                          aria-label={`Edit ${teacher.full_name}`}
                          onClick={() => openEdit(teacher)}
                        >
                          <Pencil2Icon />
                        </IconButton>
                        <IconButton
                          variant="soft"
                          color="red"
                          aria-label={`Delete ${teacher.full_name}`}
                          onClick={() => setDeleteTarget(teacher)}
                        >
                          <TrashIcon />
                        </IconButton>
                      </Flex>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </div>
        )}
      </Card>

      <Dialog.Root open={dialogOpen} onOpenChange={setDialogOpen}>
        <Dialog.Content maxWidth="520px">
          <Dialog.Title>{editing ? "Edit teacher" : "Add teacher"}</Dialog.Title>
          {generalError ? (
            <Callout.Root color="red" mt="3" role="alert">
              <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
              <Callout.Text>{generalError}</Callout.Text>
            </Callout.Root>
          ) : null}
          <form onSubmit={handleSubmit} noValidate>
            <Flex direction="column" gap="3" mt="4">
              <Grid columns={{ initial: "1", sm: "2" }} gap="3">
                <Field label="First name" htmlFor="teacher-first-name" error={errors.first_name}>
                  <TextField.Root
                    id="teacher-first-name"
                    value={form.first_name}
                    onChange={(event) => update("first_name", event.target.value)}
                    required
                  />
                </Field>
                <Field label="Last name" htmlFor="teacher-last-name" error={errors.last_name}>
                  <TextField.Root
                    id="teacher-last-name"
                    value={form.last_name}
                    onChange={(event) => update("last_name", event.target.value)}
                    required
                  />
                </Field>
                <Field label="Email" htmlFor="teacher-email" error={errors.email}>
                  <TextField.Root
                    id="teacher-email"
                    type="email"
                    value={form.email}
                    onChange={(event) => update("email", event.target.value)}
                    required
                  />
                </Field>
                <Field label="Phone" htmlFor="teacher-phone" error={errors.phone}>
                  <TextField.Root
                    id="teacher-phone"
                    type="tel"
                    value={form.phone}
                    onChange={(event) => update("phone", event.target.value)}
                  />
                </Field>
              </Grid>
              <Flex justify="end" gap="2" mt="2">
                <Dialog.Close>
                  <Button type="button" variant="soft" color="gray">Cancel</Button>
                </Dialog.Close>
                <Button type="submit" loading={saving}>Save teacher</Button>
              </Flex>
            </Flex>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <AlertDialog.Root open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialog.Content maxWidth="450px">
          <AlertDialog.Title>Delete teacher</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Remove {deleteTarget?.full_name}? Their classes will remain without a teacher.
          </AlertDialog.Description>
          <Flex gap="3" mt="4" justify="end">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray">Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action>
              <Button color="red" onClick={handleDelete}>Delete</Button>
            </AlertDialog.Action>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </Flex>
  );
}
