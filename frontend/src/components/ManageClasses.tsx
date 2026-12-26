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
  Select,
  Table,
  Text,
  TextField,
} from "@radix-ui/themes";
import { Pencil2Icon, PlusIcon, TrashIcon, ExclamationTriangleIcon } from "@radix-ui/react-icons";
import { api, errorMessage, fieldErrors, Grade, SchoolClass, Teacher } from "../api";
import { Field } from "../Field";

interface ManageClassesProps {
  classes: SchoolClass[];
  grades: Grade[];
  teachers: Teacher[];
  onChanged: () => Promise<void> | void;
}

interface ClassFormState {
  name: string;
  room: string;
  grade_id: string;
  teacher_id: string;
}

const EMPTY: ClassFormState = { name: "", room: "", grade_id: "", teacher_id: "" };

export function ManageClasses({ classes, grades, teachers, onChanged }: ManageClassesProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolClass | null>(null);
  const [form, setForm] = useState<ClassFormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SchoolClass | null>(null);
  const [actionError, setActionError] = useState("");

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, grade_id: grades[0] ? String(grades[0].id) : "" });
    setErrors({});
    setGeneralError("");
    setDialogOpen(true);
  }

  function openEdit(schoolClass: SchoolClass) {
    setEditing(schoolClass);
    setForm({
      name: schoolClass.name,
      room: schoolClass.room || "",
      grade_id: String(schoolClass.grade_id),
      teacher_id: schoolClass.teacher_id ? String(schoolClass.teacher_id) : "",
    });
    setErrors({});
    setGeneralError("");
    setDialogOpen(true);
  }

  function update(field: keyof ClassFormState, value: string) {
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
      await api(editing ? `/api/classes/${editing.id}/` : "/api/classes/", {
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
      await api(`/api/classes/${deleteTarget.id}/`, { method: "DELETE" });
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
          <Heading size="6">Manage classes</Heading>
          <Text color="gray" size="2">Each class belongs to a grade and may have a teacher.</Text>
        </Box>
        <Button onClick={openCreate} disabled={grades.length === 0}>
          <PlusIcon /> Add class
        </Button>
      </Flex>

      {grades.length === 0 ? (
        <Callout.Root color="amber">
          <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
          <Callout.Text>Create a grade before adding a class.</Callout.Text>
        </Callout.Root>
      ) : null}

      {actionError ? (
        <Callout.Root color="red" role="alert">
          <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
          <Callout.Text>{actionError}</Callout.Text>
        </Callout.Root>
      ) : null}

      <Card size="2">
        {classes.length === 0 ? (
          <Box className="empty-state"><Text color="gray">No classes added yet.</Text></Box>
        ) : (
          <div className="table-scroll">
            <Table.Root variant="ghost">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeaderCell>Class</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Grade</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Teacher</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Room</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Students</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {classes.map((schoolClass) => (
                  <Table.Row key={schoolClass.id}>
                    <Table.RowHeaderCell>{schoolClass.name}</Table.RowHeaderCell>
                    <Table.Cell>{schoolClass.grade_name}</Table.Cell>
                    <Table.Cell>
                      {schoolClass.teacher_name || <Text color="gray">Unassigned</Text>}
                    </Table.Cell>
                    <Table.Cell>{schoolClass.room || <Text color="gray">—</Text>}</Table.Cell>
                    <Table.Cell>{schoolClass.student_count}</Table.Cell>
                    <Table.Cell>
                      <Flex justify="end" gap="2">
                        <IconButton
                          variant="soft"
                          aria-label={`Edit ${schoolClass.name}`}
                          onClick={() => openEdit(schoolClass)}
                        >
                          <Pencil2Icon />
                        </IconButton>
                        <IconButton
                          variant="soft"
                          color="red"
                          aria-label={`Delete ${schoolClass.name}`}
                          onClick={() => setDeleteTarget(schoolClass)}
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
          <Dialog.Title>{editing ? "Edit class" : "Add class"}</Dialog.Title>
          {generalError ? (
            <Callout.Root color="red" mt="3" role="alert">
              <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
              <Callout.Text>{generalError}</Callout.Text>
            </Callout.Root>
          ) : null}
          <form onSubmit={handleSubmit} noValidate>
            <Flex direction="column" gap="3" mt="4">
              <Grid columns={{ initial: "1", sm: "2" }} gap="3">
                <Field label="Class name" htmlFor="class-name" error={errors.name}>
                  <TextField.Root
                    id="class-name"
                    value={form.name}
                    onChange={(event) => update("name", event.target.value)}
                    placeholder="e.g. Room 3A"
                    required
                  />
                </Field>
                <Field label="Room" htmlFor="class-room" error={errors.room}>
                  <TextField.Root
                    id="class-room"
                    value={form.room}
                    onChange={(event) => update("room", event.target.value)}
                    placeholder="e.g. 104"
                  />
                </Field>
                <Field label="Grade" htmlFor="class-grade" error={errors.grade_id}>
                  <Select.Root
                    value={form.grade_id}
                    onValueChange={(value) => update("grade_id", value)}
                  >
                    <Select.Trigger id="class-grade" placeholder="Select a grade" />
                    <Select.Content>
                      {grades.map((grade) => (
                        <Select.Item key={grade.id} value={String(grade.id)}>
                          {grade.name}
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Root>
                </Field>
                <Field label="Teacher (optional)" htmlFor="class-teacher" error={errors.teacher_id}>
                  <Select.Root
                    value={form.teacher_id}
                    onValueChange={(value) => update("teacher_id", value)}
                  >
                    <Select.Trigger id="class-teacher" placeholder="Select a teacher" />
                    <Select.Content>
                      {teachers.map((teacher) => (
                        <Select.Item key={teacher.id} value={String(teacher.id)}>
                          {teacher.full_name}
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Root>
                </Field>
              </Grid>
              <Flex justify="end" gap="2" mt="2">
                <Button
                  type="button"
                  variant="soft"
                  color="gray"
                  onClick={() => update("teacher_id", "")}
                >
                  Clear teacher
                </Button>
                <Dialog.Close>
                  <Button type="button" variant="soft" color="gray">Cancel</Button>
                </Dialog.Close>
                <Button type="submit" loading={saving}>Save class</Button>
              </Flex>
            </Flex>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <AlertDialog.Root open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialog.Content maxWidth="450px">
          <AlertDialog.Title>Delete class</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Remove {deleteTarget?.name}? Students assigned to it will become unassigned.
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
