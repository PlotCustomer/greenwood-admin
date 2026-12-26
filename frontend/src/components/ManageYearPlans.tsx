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
import {
  ExclamationTriangleIcon,
  Pencil2Icon,
  PlusIcon,
  TrashIcon,
} from "@radix-ui/react-icons";
import {
  api,
  errorMessage,
  fieldErrors,
  Grade,
  GradeCapacity,
  SchoolClass,
  Teacher,
  TeacherClass,
  YearPlan,
} from "../api";
import { Field } from "../Field";

interface ManageYearPlansProps {
  yearPlans: YearPlan[];
  classes: SchoolClass[];
  grades: Grade[];
  teachers: Teacher[];
  onChanged: () => Promise<void> | void;
}

interface AssignmentFormState {
  class_id: string;
  teacher_id: string;
}

interface CapacityFormState {
  grade_id: string;
  capacity: string;
}

export function ManageYearPlans({
  yearPlans,
  classes,
  grades,
  teachers,
  onChanged,
}: ManageYearPlansProps) {
  const [activePlanId, setActivePlanId] = useState<number | null>(null);

  const [planDialogOpen, setPlanDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<YearPlan | null>(null);
  const [planName, setPlanName] = useState("");
  const [planErrors, setPlanErrors] = useState<Record<string, string>>({});
  const [planGeneralError, setPlanGeneralError] = useState("");

  const [assignmentDialogOpen, setAssignmentDialogOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<TeacherClass | null>(null);
  const [assignmentForm, setAssignmentForm] = useState<AssignmentFormState>({
    class_id: "",
    teacher_id: "",
  });
  const [assignmentErrors, setAssignmentErrors] = useState<Record<string, string>>({});
  const [assignmentGeneralError, setAssignmentGeneralError] = useState("");

  const [capacityDialogOpen, setCapacityDialogOpen] = useState(false);
  const [editingCapacity, setEditingCapacity] = useState<GradeCapacity | null>(null);
  const [capacityForm, setCapacityForm] = useState<CapacityFormState>({
    grade_id: "",
    capacity: "",
  });
  const [capacityErrors, setCapacityErrors] = useState<Record<string, string>>({});
  const [capacityGeneralError, setCapacityGeneralError] = useState("");

  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [deletePlanTarget, setDeletePlanTarget] = useState<YearPlan | null>(null);
  const [deleteAssignmentTarget, setDeleteAssignmentTarget] = useState<TeacherClass | null>(null);
  const [deleteCapacityTarget, setDeleteCapacityTarget] = useState<GradeCapacity | null>(null);

  const activePlan =
    yearPlans.find((plan) => plan.id === activePlanId) || yearPlans[0] || null;

  function openCreatePlan() {
    setEditingPlan(null);
    setPlanName("");
    setPlanErrors({});
    setPlanGeneralError("");
    setPlanDialogOpen(true);
  }

  function openEditPlan(plan: YearPlan) {
    setEditingPlan(plan);
    setPlanName(plan.name);
    setPlanErrors({});
    setPlanGeneralError("");
    setPlanDialogOpen(true);
  }

  async function handlePlanSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setPlanErrors({});
    setPlanGeneralError("");
    try {
      const result = await api<{ year_plan: YearPlan }>(
        editingPlan ? `/api/year-plans/${editingPlan.id}/` : "/api/year-plans/",
        {
          method: editingPlan ? "PUT" : "POST",
          body: JSON.stringify({ name: planName }),
        },
      );
      setActivePlanId(result.year_plan.id);
      setPlanDialogOpen(false);
      await onChanged();
    } catch (error) {
      setPlanGeneralError(errorMessage(error));
      setPlanErrors(fieldErrors(error));
    } finally {
      setSaving(false);
    }
  }

  async function handlePlanDelete() {
    if (!deletePlanTarget) return;
    setActionError("");
    try {
      await api(`/api/year-plans/${deletePlanTarget.id}/`, { method: "DELETE" });
      if (activePlanId === deletePlanTarget.id) setActivePlanId(null);
      setDeletePlanTarget(null);
      await onChanged();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  }

  function openCreateAssignment() {
    setEditingAssignment(null);
    setAssignmentForm({
      class_id: classes[0] ? String(classes[0].id) : "",
      teacher_id: teachers[0] ? String(teachers[0].id) : "",
    });
    setAssignmentErrors({});
    setAssignmentGeneralError("");
    setAssignmentDialogOpen(true);
  }

  function openEditAssignment(assignment: TeacherClass) {
    setEditingAssignment(assignment);
    setAssignmentForm({
      class_id: String(assignment.class_id),
      teacher_id: String(assignment.teacher_id),
    });
    setAssignmentErrors({});
    setAssignmentGeneralError("");
    setAssignmentDialogOpen(true);
  }

  function updateAssignment(field: keyof AssignmentFormState, value: string) {
    setAssignmentForm((current) => ({ ...current, [field]: value }));
    setAssignmentErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleAssignmentSubmit(event: FormEvent) {
    event.preventDefault();
    if (!activePlan) return;
    setSaving(true);
    setAssignmentErrors({});
    setAssignmentGeneralError("");
    try {
      await api(
        editingAssignment
          ? `/api/teacher-classes/${editingAssignment.id}/`
          : `/api/year-plans/${activePlan.id}/teacher-classes/`,
        {
          method: editingAssignment ? "PUT" : "POST",
          body: JSON.stringify(assignmentForm),
        },
      );
      setAssignmentDialogOpen(false);
      await onChanged();
    } catch (error) {
      setAssignmentGeneralError(errorMessage(error));
      setAssignmentErrors(fieldErrors(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleAssignmentDelete() {
    if (!deleteAssignmentTarget) return;
    setActionError("");
    try {
      await api(`/api/teacher-classes/${deleteAssignmentTarget.id}/`, {
        method: "DELETE",
      });
      setDeleteAssignmentTarget(null);
      await onChanged();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  }

  function openCreateCapacity() {
    const firstGrade = grades[0];
    setEditingCapacity(null);
    setCapacityForm({
      grade_id: firstGrade ? String(firstGrade.id) : "",
      capacity: firstGrade ? String(firstGrade.max_capacity) : "",
    });
    setCapacityErrors({});
    setCapacityGeneralError("");
    setCapacityDialogOpen(true);
  }

  function openEditCapacity(gradeCapacity: GradeCapacity) {
    setEditingCapacity(gradeCapacity);
    setCapacityForm({
      grade_id: String(gradeCapacity.grade_id),
      capacity: String(gradeCapacity.capacity),
    });
    setCapacityErrors({});
    setCapacityGeneralError("");
    setCapacityDialogOpen(true);
  }

  function updateCapacity(field: keyof CapacityFormState, value: string) {
    setCapacityForm((current) => {
      const next = { ...current, [field]: value };
      if (field === "grade_id" && !editingCapacity) {
        const grade = grades.find((item) => String(item.id) === value);
        if (grade) next.capacity = String(grade.max_capacity);
      }
      return next;
    });
    setCapacityErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleCapacitySubmit(event: FormEvent) {
    event.preventDefault();
    if (!activePlan) return;
    setSaving(true);
    setCapacityErrors({});
    setCapacityGeneralError("");
    try {
      await api(
        editingCapacity
          ? `/api/grade-capacities/${editingCapacity.id}/`
          : `/api/year-plans/${activePlan.id}/grade-capacities/`,
        {
          method: editingCapacity ? "PUT" : "POST",
          body: JSON.stringify(capacityForm),
        },
      );
      setCapacityDialogOpen(false);
      await onChanged();
    } catch (error) {
      setCapacityGeneralError(errorMessage(error));
      setCapacityErrors(fieldErrors(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleCapacityDelete() {
    if (!deleteCapacityTarget) return;
    setActionError("");
    try {
      await api(`/api/grade-capacities/${deleteCapacityTarget.id}/`, {
        method: "DELETE",
      });
      setDeleteCapacityTarget(null);
      await onChanged();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  }

  return (
    <Flex direction="column" gap="4">
      <Flex justify="between" align="center" gap="3" wrap="wrap">
        <Box>
          <Heading size="6">Manage year plans</Heading>
          <Text color="gray" size="2">
            Plan teacher class assignments and grade capacities for each school year.
          </Text>
        </Box>
        <Button onClick={openCreatePlan}>
          <PlusIcon /> Add year plan
        </Button>
      </Flex>

      {actionError ? (
        <Callout.Root color="red" role="alert">
          <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
          <Callout.Text>{actionError}</Callout.Text>
        </Callout.Root>
      ) : null}

      <Card size="2">
        {yearPlans.length === 0 ? (
          <Box className="empty-state">
            <Text color="gray">No year plans added yet.</Text>
          </Box>
        ) : (
          <div className="table-scroll">
            <Table.Root variant="ghost">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeaderCell>Year plan</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Teacher classes</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Grade capacities</Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {yearPlans.map((plan) => (
                  <Table.Row key={plan.id}>
                    <Table.RowHeaderCell>
                      <Flex direction="column">
                        <Text weight="medium">{plan.name}</Text>
                        {activePlan?.id === plan.id ? (
                          <Text size="1" color="green">Open plan</Text>
                        ) : null}
                      </Flex>
                    </Table.RowHeaderCell>
                    <Table.Cell>{plan.teacher_class_count}</Table.Cell>
                    <Table.Cell>{plan.grade_capacity_count}</Table.Cell>
                    <Table.Cell>
                      <Flex justify="end" gap="2">
                        <Button
                          size="1"
                          variant="soft"
                          onClick={() => setActivePlanId(plan.id)}
                        >
                          {activePlan?.id === plan.id ? "Viewing" : "Open"}
                        </Button>
                        <IconButton
                          variant="soft"
                          aria-label={`Edit ${plan.name}`}
                          onClick={() => openEditPlan(plan)}
                        >
                          <Pencil2Icon />
                        </IconButton>
                        <IconButton
                          variant="soft"
                          color="red"
                          aria-label={`Delete ${plan.name}`}
                          onClick={() => setDeletePlanTarget(plan)}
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

      {activePlan ? (
        <Flex direction="column" gap="3">
          <Box>
            <Heading size="5">{activePlan.name}</Heading>
            <Text color="gray" size="2">
              Teacher classes and grade capacities included in this year plan.
            </Text>
          </Box>

          <Grid columns={{ initial: "1", lg: "2" }} gap="4">
            <Card size="2">
              <Flex direction="column" gap="3">
                <Flex justify="between" align="center" gap="3" wrap="wrap">
                  <Box>
                    <Heading size="4">Teacher classes</Heading>
                    <Text color="gray" size="1">
                      Teachers assigned to classes for this plan.
                    </Text>
                  </Box>
                  <Button
                    size="2"
                    variant="soft"
                    onClick={openCreateAssignment}
                    disabled={classes.length === 0 || teachers.length === 0}
                  >
                    <PlusIcon /> Add assignment
                  </Button>
                </Flex>

                {classes.length === 0 || teachers.length === 0 ? (
                  <Callout.Root color="amber">
                    <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
                    <Callout.Text>
                      Add at least one class and teacher before assigning a teacher to a class.
                    </Callout.Text>
                  </Callout.Root>
                ) : null}

                {activePlan.teacher_classes.length === 0 ? (
                  <Box className="empty-state">
                    <Text color="gray">No teacher class assignments in this plan.</Text>
                  </Box>
                ) : (
                  <div className="table-scroll">
                    <Table.Root variant="ghost">
                      <Table.Header>
                        <Table.Row>
                          <Table.ColumnHeaderCell>Class</Table.ColumnHeaderCell>
                          <Table.ColumnHeaderCell>Grade</Table.ColumnHeaderCell>
                          <Table.ColumnHeaderCell>Teacher</Table.ColumnHeaderCell>
                          <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
                        </Table.Row>
                      </Table.Header>
                      <Table.Body>
                        {activePlan.teacher_classes.map((assignment) => (
                          <Table.Row key={assignment.id}>
                            <Table.RowHeaderCell>{assignment.class_name}</Table.RowHeaderCell>
                            <Table.Cell>{assignment.grade_name}</Table.Cell>
                            <Table.Cell>{assignment.teacher_name}</Table.Cell>
                            <Table.Cell>
                              <Flex justify="end" gap="2">
                                <IconButton
                                  variant="soft"
                                  aria-label={`Edit ${assignment.class_name} assignment`}
                                  onClick={() => openEditAssignment(assignment)}
                                >
                                  <Pencil2Icon />
                                </IconButton>
                                <IconButton
                                  variant="soft"
                                  color="red"
                                  aria-label={`Remove ${assignment.class_name} assignment`}
                                  onClick={() => setDeleteAssignmentTarget(assignment)}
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
              </Flex>
            </Card>

            <Card size="2">
              <Flex direction="column" gap="3">
                <Flex justify="between" align="center" gap="3" wrap="wrap">
                  <Box>
                    <Heading size="4">Grade capacities</Heading>
                    <Text color="gray" size="1">
                      Student capacity planned for each grade.
                    </Text>
                  </Box>
                  <Button
                    size="2"
                    variant="soft"
                    onClick={openCreateCapacity}
                    disabled={grades.length === 0}
                  >
                    <PlusIcon /> Add capacity
                  </Button>
                </Flex>

                {grades.length === 0 ? (
                  <Callout.Root color="amber">
                    <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
                    <Callout.Text>
                      Create a grade before planning a grade capacity.
                    </Callout.Text>
                  </Callout.Root>
                ) : null}

                {activePlan.grade_capacities.length === 0 ? (
                  <Box className="empty-state">
                    <Text color="gray">No grade capacities in this plan.</Text>
                  </Box>
                ) : (
                  <div className="table-scroll">
                    <Table.Root variant="ghost">
                      <Table.Header>
                        <Table.Row>
                          <Table.ColumnHeaderCell>Grade</Table.ColumnHeaderCell>
                          <Table.ColumnHeaderCell>Capacity</Table.ColumnHeaderCell>
                          <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
                        </Table.Row>
                      </Table.Header>
                      <Table.Body>
                        {activePlan.grade_capacities.map((gradeCapacity) => (
                          <Table.Row key={gradeCapacity.id}>
                            <Table.RowHeaderCell>{gradeCapacity.grade_name}</Table.RowHeaderCell>
                            <Table.Cell>{gradeCapacity.capacity}</Table.Cell>
                            <Table.Cell>
                              <Flex justify="end" gap="2">
                                <IconButton
                                  variant="soft"
                                  aria-label={`Edit ${gradeCapacity.grade_name} capacity`}
                                  onClick={() => openEditCapacity(gradeCapacity)}
                                >
                                  <Pencil2Icon />
                                </IconButton>
                                <IconButton
                                  variant="soft"
                                  color="red"
                                  aria-label={`Remove ${gradeCapacity.grade_name} capacity`}
                                  onClick={() => setDeleteCapacityTarget(gradeCapacity)}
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
              </Flex>
            </Card>
          </Grid>
        </Flex>
      ) : null}

      <Dialog.Root open={planDialogOpen} onOpenChange={setPlanDialogOpen}>
        <Dialog.Content maxWidth="440px">
          <Dialog.Title>{editingPlan ? "Edit year plan" : "Add year plan"}</Dialog.Title>
          {planGeneralError ? (
            <Callout.Root color="red" mt="3" role="alert">
              <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
              <Callout.Text>{planGeneralError}</Callout.Text>
            </Callout.Root>
          ) : null}
          <form onSubmit={handlePlanSubmit} noValidate>
            <Flex direction="column" gap="3" mt="4">
              <Field label="Year plan name" htmlFor="year-plan-name" error={planErrors.name}>
                <TextField.Root
                  id="year-plan-name"
                  value={planName}
                  onChange={(event) => {
                    setPlanName(event.target.value);
                    setPlanErrors((current) => {
                      if (!current.name) return current;
                      const next = { ...current };
                      delete next.name;
                      return next;
                    });
                  }}
                  placeholder="e.g. 2026-2027"
                  required
                />
              </Field>
              <Flex justify="end" gap="2" mt="2">
                <Dialog.Close>
                  <Button type="button" variant="soft" color="gray">Cancel</Button>
                </Dialog.Close>
                <Button type="submit" loading={saving}>Save year plan</Button>
              </Flex>
            </Flex>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <Dialog.Root open={assignmentDialogOpen} onOpenChange={setAssignmentDialogOpen}>
        <Dialog.Content maxWidth="480px">
          <Dialog.Title>
            {editingAssignment ? "Edit teacher class" : "Add teacher class"}
          </Dialog.Title>
          <Dialog.Description size="2" color="gray">
            Link a teacher to a class within {activePlan?.name}.
          </Dialog.Description>
          {assignmentGeneralError ? (
            <Callout.Root color="red" mt="3" role="alert">
              <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
              <Callout.Text>{assignmentGeneralError}</Callout.Text>
            </Callout.Root>
          ) : null}
          <form onSubmit={handleAssignmentSubmit} noValidate>
            <Flex direction="column" gap="3" mt="4">
              <Field label="Class" htmlFor="assignment-class" error={assignmentErrors.class_id}>
                <Select.Root
                  value={assignmentForm.class_id}
                  onValueChange={(value) => updateAssignment("class_id", value)}
                >
                  <Select.Trigger id="assignment-class" placeholder="Select a class" />
                  <Select.Content>
                    {classes.map((schoolClass) => (
                      <Select.Item key={schoolClass.id} value={String(schoolClass.id)}>
                        {schoolClass.name} — {schoolClass.grade_name}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </Field>
              <Field label="Teacher" htmlFor="assignment-teacher" error={assignmentErrors.teacher_id}>
                <Select.Root
                  value={assignmentForm.teacher_id}
                  onValueChange={(value) => updateAssignment("teacher_id", value)}
                >
                  <Select.Trigger id="assignment-teacher" placeholder="Select a teacher" />
                  <Select.Content>
                    {teachers.map((teacher) => (
                      <Select.Item key={teacher.id} value={String(teacher.id)}>
                        {teacher.full_name}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </Field>
              <Flex justify="end" gap="2" mt="2">
                <Dialog.Close>
                  <Button type="button" variant="soft" color="gray">Cancel</Button>
                </Dialog.Close>
                <Button type="submit" loading={saving}>Save assignment</Button>
              </Flex>
            </Flex>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <Dialog.Root open={capacityDialogOpen} onOpenChange={setCapacityDialogOpen}>
        <Dialog.Content maxWidth="440px">
          <Dialog.Title>
            {editingCapacity ? "Edit grade capacity" : "Add grade capacity"}
          </Dialog.Title>
          <Dialog.Description size="2" color="gray">
            Set the planned capacity for a grade within {activePlan?.name}.
          </Dialog.Description>
          {capacityGeneralError ? (
            <Callout.Root color="red" mt="3" role="alert">
              <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
              <Callout.Text>{capacityGeneralError}</Callout.Text>
            </Callout.Root>
          ) : null}
          <form onSubmit={handleCapacitySubmit} noValidate>
            <Flex direction="column" gap="3" mt="4">
              <Field label="Grade" htmlFor="capacity-grade" error={capacityErrors.grade_id}>
                <Select.Root
                  value={capacityForm.grade_id}
                  onValueChange={(value) => updateCapacity("grade_id", value)}
                >
                  <Select.Trigger id="capacity-grade" placeholder="Select a grade" />
                  <Select.Content>
                    {grades.map((grade) => (
                      <Select.Item key={grade.id} value={String(grade.id)}>
                        {grade.name}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </Field>
              <Field label="Capacity" htmlFor="capacity-value" error={capacityErrors.capacity}>
                <TextField.Root
                  id="capacity-value"
                  type="number"
                  min="1"
                  value={capacityForm.capacity}
                  onChange={(event) => updateCapacity("capacity", event.target.value)}
                  required
                />
              </Field>
              <Flex justify="end" gap="2" mt="2">
                <Dialog.Close>
                  <Button type="button" variant="soft" color="gray">Cancel</Button>
                </Dialog.Close>
                <Button type="submit" loading={saving}>Save capacity</Button>
              </Flex>
            </Flex>
          </form>
        </Dialog.Content>
      </Dialog.Root>

      <AlertDialog.Root
        open={Boolean(deletePlanTarget)}
        onOpenChange={(open) => !open && setDeletePlanTarget(null)}
      >
        <AlertDialog.Content maxWidth="450px">
          <AlertDialog.Title>Delete year plan</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Remove {deletePlanTarget?.name}? Its teacher class assignments and grade capacities will also be removed.
          </AlertDialog.Description>
          <Flex gap="3" mt="4" justify="end">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray">Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action>
              <Button color="red" onClick={handlePlanDelete}>Delete</Button>
            </AlertDialog.Action>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>

      <AlertDialog.Root
        open={Boolean(deleteAssignmentTarget)}
        onOpenChange={(open) => !open && setDeleteAssignmentTarget(null)}
      >
        <AlertDialog.Content maxWidth="450px">
          <AlertDialog.Title>Remove teacher class</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Remove {deleteAssignmentTarget?.teacher_name} from {deleteAssignmentTarget?.class_name} in this year plan?
          </AlertDialog.Description>
          <Flex gap="3" mt="4" justify="end">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray">Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action>
              <Button color="red" onClick={handleAssignmentDelete}>Remove</Button>
            </AlertDialog.Action>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>

      <AlertDialog.Root
        open={Boolean(deleteCapacityTarget)}
        onOpenChange={(open) => !open && setDeleteCapacityTarget(null)}
      >
        <AlertDialog.Content maxWidth="450px">
          <AlertDialog.Title>Remove grade capacity</AlertDialog.Title>
          <AlertDialog.Description size="2">
            Remove the planned capacity for {deleteCapacityTarget?.grade_name} from this year plan?
          </AlertDialog.Description>
          <Flex gap="3" mt="4" justify="end">
            <AlertDialog.Cancel>
              <Button variant="soft" color="gray">Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action>
              <Button color="red" onClick={handleCapacityDelete}>Remove</Button>
            </AlertDialog.Action>
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </Flex>
  );
}
