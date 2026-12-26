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
import { api, errorMessage, fieldErrors, Grade } from "../api";
import { Field } from "../Field";

interface ManageGradesProps {
  grades: Grade[];
  onChanged: () => Promise<void> | void;
}

interface GradeFormState {
  name: string;
  max_capacity: string;
}

const EMPTY: GradeFormState = { name: "", max_capacity: "30" };

export function ManageGrades({ grades, onChanged }: ManageGradesProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Grade | null>(null);
  const [form, setForm] = useState<GradeFormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Grade | null>(null);
  const [actionError, setActionError] = useState("");

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
    setGeneralError("");
    setDialogOpen(true);
  }

  function openEdit(grade: Grade) {
    setEditing(grade);
    setForm({ name: grade.name, max_capacity: String(grade.max_capacity) });
    setErrors({});
    setGeneralError("");
    setDialogOpen(true);
  }

  function update(field: keyof GradeFormState, value: string) {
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
      await api(editing ? `/api/grades/${editing.id}/` : "/api/grades/", {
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
      await api(`/api/grades/${deleteTarget.id}/`, { method: "DELETE" });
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
          <Heading size="6">Manage grades</Heading>
          <Text color="gray" size="2">
            Grades group classes and define the maximum student capacity.
          </Text>
        </Box>
        <Button onClick={openCreate}><PlusIcon /> Add grade</Button>
      </Flex>

      {actionError ? (
        <Callout.Root color="red" role="alert">
          <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
          <Callout.Text>{actionError}</Callout.Text>
        </Callout.Root>
      ) : null}

      <Card size="2">
        {grades.length === 0 ? (
          <Box className="empty-state"><Text color="gray">No grades added yet.</Text></Box>
        ) : (
          <div className="table-scroll">
            <Table.Root variant="ghost">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeaderCell>Grade</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Maximum capacity</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Enrolled students</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Classes</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {grades.map((grade) => (
                  <Table.Row key={grade.id}>
                    <Table.RowHeaderCell>{grade.name}</Table.RowHeaderCell>
                    <Table.Cell>{grade.max_capacity}</Table.Cell>
                    <Table.Cell>{grade.student_count}</Table.Cell>
                    <Table.Cell>{grade.class_count}</Table.Cell>
                    <Table.Cell>
                      <Flex justify="end" gap="2">
                        <IconButton
                          variant="soft"
                          aria-label={`Edit ${grade.name}`}
                          onClick={() => openEdit(grade)}
                        >
                          <Pencil2Icon />
                        </IconButton>
                        <IconButton
                          variant="soft"
                          color="red"
                          aria-label={`Delete ${grade.name}`}
                          onClick={() => setDeleteTarget(grade)}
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
        <Dialog.Content maxWidth="440px">
          <Dialog.Title>{editing ? "Edit grade" : "Add grade"}</Dialog.Title>
          {generalError ? (
            <Callout.Root color="red" mt="3" role="alert">
              <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
              <Callout.Text>{generalError}</Callout.Text>
            </Callout.Root>
          ) : null}
          <form onSubmit={handleSubmit} noValidate>
            <Flex direction="column" gap="3" mt="4">
              <Field label="Grade name" htmlFor="grade-name" error={errors.name}>
                <TextField.Root
                  id="grade-name"
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                  placeholder="e.g. Grade 1"
                  required
                />
              </Field>
              <Field label="Maximum capacity" htmlFor="grade-max-capacity" error={errors.max_capacity}>
                <TextField.Root
                  id="grade-max-capacity"
                  type="number"
                  min="1"
                  value={form.max_capacity}
                  onChange={(event) => update("max_capacity", event.target.value)}
                  required
                />
              </Field>
              <Flex justify="end" gap="2" mt="2">
                <Dialog.Close>
                  <Button type="button" variant="soft" color="gray">Cancel</Button>
                </Dialog.Close>
                <Button type="submit" loading={saving}>Save grade</Button>
              </Flex>
            </Flex>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <AlertDialog.Root open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialog.Content maxWidth="450px">
          <AlertDialog.Title>Delete grade</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Remove {deleteTarget?.name}? Its classes will also be removed, and students in those classes become unassigned.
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
