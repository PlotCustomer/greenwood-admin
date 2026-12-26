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
import { api, errorMessage, fieldErrors, SchoolClass, Student } from "../api";
import { Field } from "../Field";
import { DatePicker } from "./DatePicker";

interface ManageStudentsProps {
  students: Student[];
  classes: SchoolClass[];
  onChanged: () => Promise<void> | void;
}

interface StudentFormState {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  guardian_name: string;
  guardian_email: string;
  guardian_phone: string;
  address: string;
  class_assigned_id: string;
}

const EMPTY: StudentFormState = {
  first_name: "",
  last_name: "",
  date_of_birth: "",
  guardian_name: "",
  guardian_email: "",
  guardian_phone: "",
  address: "",
  class_assigned_id: "",
};

function fromStudent(student: Student): StudentFormState {
  return {
    first_name: student.first_name,
    last_name: student.last_name,
    date_of_birth: student.date_of_birth,
    guardian_name: student.guardian_name,
    guardian_email: student.guardian_email,
    guardian_phone: student.guardian_phone,
    address: student.address || "",
    class_assigned_id: student.class_assigned_id ? String(student.class_assigned_id) : "",
  };
}

export function ManageStudents({ students, classes, onChanged }: ManageStudentsProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentFormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [actionError, setActionError] = useState("");

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
    setGeneralError("");
    setDialogOpen(true);
  }

  function openEdit(student: Student) {
    setEditing(student);
    setForm(fromStudent(student));
    setErrors({});
    setGeneralError("");
    setDialogOpen(true);
  }

  function update(field: keyof StudentFormState, value: string) {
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
      await api(editing ? `/api/students/${editing.id}/` : "/api/students/", {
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
      await api(`/api/students/${deleteTarget.id}/`, { method: "DELETE" });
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
          <Heading size="6">Manage students</Heading>
          <Text color="gray" size="2">View, update and remove registered students.</Text>
        </Box>
        <Button onClick={openCreate} disabled={classes.length === 0}>
          <PlusIcon /> Add student
        </Button>
      </Flex>

      {actionError ? (
        <Callout.Root color="red" role="alert">
          <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
          <Callout.Text>{actionError}</Callout.Text>
        </Callout.Root>
      ) : null}

      <Card size="2">
        {students.length === 0 ? (
          <Box className="empty-state">
            <Text color="gray">No students have been registered yet.</Text>
          </Box>
        ) : (
          <div className="table-scroll">
            <Table.Root variant="ghost">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeaderCell>Student</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Class</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Guardian</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Contact</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {students.map((student) => (
                  <Table.Row key={student.id}>
                    <Table.RowHeaderCell>
                      <Flex direction="column">
                        <Text weight="medium">{student.full_name}</Text>
                        <Text size="1" color="gray">{student.date_of_birth}</Text>
                      </Flex>
                    </Table.RowHeaderCell>
                    <Table.Cell>
                      {student.class_assigned_name ? (
                        <Flex direction="column">
                          <Text>{student.class_assigned_name}</Text>
                          <Text size="1" color="gray">{student.grade_name}</Text>
                        </Flex>
                      ) : (
                        <Text color="gray">Unassigned</Text>
                      )}
                    </Table.Cell>
                    <Table.Cell>{student.guardian_name}</Table.Cell>
                    <Table.Cell>
                      <Flex direction="column">
                        <Text size="2">{student.guardian_email}</Text>
                        <Text size="1" color="gray">{student.guardian_phone}</Text>
                      </Flex>
                    </Table.Cell>
                    <Table.Cell>
                      <Flex justify="end" gap="2">
                        <IconButton
                          variant="soft"
                          aria-label={`Edit ${student.full_name}`}
                          onClick={() => openEdit(student)}
                        >
                          <Pencil2Icon />
                        </IconButton>
                        <IconButton
                          variant="soft"
                          color="red"
                          aria-label={`Delete ${student.full_name}`}
                          onClick={() => setDeleteTarget(student)}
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
        <Dialog.Content maxWidth="620px">
          <Dialog.Title>{editing ? "Edit student" : "Add student"}</Dialog.Title>
          <Dialog.Description size="2" color="gray">
            Student data is validated before the class assignment is saved.
          </Dialog.Description>
          {generalError ? (
            <Callout.Root color="red" mt="3" role="alert">
              <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
              <Callout.Text>{generalError}</Callout.Text>
            </Callout.Root>
          ) : null}
          <form onSubmit={handleSubmit} noValidate>
            <Flex direction="column" gap="3" mt="4">
              <Grid columns={{ initial: "1", sm: "2" }} gap="3">
                <Field label="First name" htmlFor="student-first-name" error={errors.first_name}>
                  <TextField.Root
                    id="student-first-name"
                    value={form.first_name}
                    onChange={(event) => update("first_name", event.target.value)}
                    required
                  />
                </Field>
                <Field label="Last name" htmlFor="student-last-name" error={errors.last_name}>
                  <TextField.Root
                    id="student-last-name"
                    value={form.last_name}
                    onChange={(event) => update("last_name", event.target.value)}
                    required
                  />
                </Field>
                <Field label="Date of birth" htmlFor="student-dob" error={errors.date_of_birth}>
                  <DatePicker
                    id="student-dob"
                    value={form.date_of_birth}
                    onChange={(value) => update("date_of_birth", value)}
                    placeholder="Select date of birth"
                  />
                </Field>
                <Field label="Class" htmlFor="student-class" error={errors.class_assigned_id}>
                  <Select.Root
                    value={form.class_assigned_id}
                    onValueChange={(value) => update("class_assigned_id", value)}
                  >
                    <Select.Trigger id="student-class" placeholder="Select a class" />
                    <Select.Content>
                      {classes.map((schoolClass) => (
                        <Select.Item key={schoolClass.id} value={String(schoolClass.id)}>
                          {schoolClass.name} — {schoolClass.grade_name}
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Root>
                </Field>
                <Field label="Guardian name" htmlFor="student-guardian-name" error={errors.guardian_name}>
                  <TextField.Root
                    id="student-guardian-name"
                    value={form.guardian_name}
                    onChange={(event) => update("guardian_name", event.target.value)}
                    required
                  />
                </Field>
                <Field label="Guardian email" htmlFor="student-guardian-email" error={errors.guardian_email}>
                  <TextField.Root
                    id="student-guardian-email"
                    type="email"
                    value={form.guardian_email}
                    onChange={(event) => update("guardian_email", event.target.value)}
                    required
                  />
                </Field>
                <Field label="Guardian phone" htmlFor="student-guardian-phone" error={errors.guardian_phone}>
                  <TextField.Root
                    id="student-guardian-phone"
                    type="tel"
                    value={form.guardian_phone}
                    onChange={(event) => update("guardian_phone", event.target.value)}
                    required
                  />
                </Field>
                <Field label="Address (optional)" htmlFor="student-address" error={errors.address}>
                  <TextField.Root
                    id="student-address"
                    value={form.address}
                    onChange={(event) => update("address", event.target.value)}
                  />
                </Field>
              </Grid>
              <Flex justify="end" gap="2" mt="2">
                <Dialog.Close>
                  <Button type="button" variant="soft" color="gray">Cancel</Button>
                </Dialog.Close>
                <Button type="submit" loading={saving}>Save student</Button>
              </Flex>
            </Flex>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <AlertDialog.Root open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialog.Content maxWidth="450px">
          <AlertDialog.Title>Delete student</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Remove {deleteTarget?.full_name}? This cannot be undone.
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
