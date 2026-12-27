import { FormEvent, useMemo, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Callout,
  Card,
  Checkbox,
  Flex,
  Grid,
  Heading,
  Select,
  Table,
  Text,
  TextField,
} from "@radix-ui/themes";
import {
  ArrowRightIcon,
  CheckCircledIcon,
  ExclamationTriangleIcon,
  MagnifyingGlassIcon,
} from "@radix-ui/react-icons";
import { api, errorMessage, fieldErrors, Grade, SchoolClass, Student } from "../api";
import { Field } from "../Field";

interface TransferStudentsProps {
  students: Student[];
  classes: SchoolClass[];
  grades: Grade[];
  onChanged: () => Promise<void> | void;
}

const PRE_GRADES = new Set([
  "k",
  "kindergarten",
  "kindergarden",
  "pre-k",
  "prek",
  "prep",
  "reception",
]);

function naturalParts(name: string): Array<[number, number, string]> {
  return name
    .toLowerCase()
    .split(/(\d+)/)
    .filter(Boolean)
    .map((part) =>
      /^\d+$/.test(part) ? [0, Number(part), ""] : [1, 0, part]
    );
}

function compareParts(
  a: Array<[number, number, string]>,
  b: Array<[number, number, string]>,
): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const left = a[i] || [0, -1, ""];
    const right = b[i] || [0, -1, ""];
    if (left[0] !== right[0]) return left[0] - right[0];
    if (left[1] !== right[1]) return left[1] - right[1];
    if (left[2] !== right[2]) return left[2] < right[2] ? -1 : 1;
  }
  return 0;
}

export function orderGrades(grades: Grade[]): Grade[] {
  return [...grades].sort((a, b) => {
    const nameA = a.name.trim().toLowerCase();
    const nameB = b.name.trim().toLowerCase();
    const numA = nameA.match(/\d+/);
    const numB = nameB.match(/\d+/);
    const keyA: [number, number] = PRE_GRADES.has(nameA)
      ? [0, 0]
      : numA
      ? [0, Number(numA[0])]
      : [1, 0];
    const keyB: [number, number] = PRE_GRADES.has(nameB)
      ? [0, 0]
      : numB
      ? [0, Number(numB[0])]
      : [1, 0];
    if (keyA[0] !== keyB[0]) return keyA[0] - keyB[0];
    if (keyA[1] !== keyB[1]) return keyA[1] - keyB[1];
    return compareParts(naturalParts(a.name), naturalParts(b.name));
  });
}

export function TransferStudents({
  students,
  classes,
  grades,
  onChanged,
}: TransferStudentsProps) {
  const ordered = useMemo(() => orderGrades(grades), [grades]);
  const nextGradeById = useMemo(() => {
    const map = new Map<number, Grade | null>();
    ordered.forEach((grade, index) => {
      map.set(grade.id, index + 1 < ordered.length ? ordered[index + 1] : null);
    });
    return map;
  }, [ordered]);

  const assignedStudents = useMemo(
    () => students.filter((s) => s.class_assigned_id !== null),
    [students]
  );

  const studentGradeId = (student: Student): number | null => {
    if (!student.class_assigned_id) return null;
    const cls = classes.find((c) => c.id === student.class_assigned_id);
    if (cls) return cls.grade_id;
    const found = grades.find((g) => g.name === student.grade_name);
    return found ? found.id : null;
  };

  // Transfer promoted state
  const [promoteGradeFilter, setPromoteGradeFilter] = useState("all");
  const [promoteClassFilter, setPromoteClassFilter] = useState("all");
  const [selectedPromoted, setSelectedPromoted] = useState<number[]>([]);
  const [targetClassId, setTargetClassId] = useState("auto");
  const [promoteSubmitting, setPromoteSubmitting] = useState(false);
  const [promoteErrors, setPromoteErrors] = useState<Record<string, string>>({});
  const [promoteError, setPromoteError] = useState("");
  const [promoteSuccess, setPromoteSuccess] = useState("");

  // Transfer leaving state
  const [leavingSearch, setLeavingSearch] = useState("");
  const [leavingGradeFilter, setLeavingGradeFilter] = useState("all");
  const [selectedLeaving, setSelectedLeaving] = useState<number[]>([]);
  const [leavingSubmitting, setLeavingSubmitting] = useState(false);
  const [leavingErrors, setLeavingErrors] = useState<Record<string, string>>({});
  const [leavingError, setLeavingError] = useState("");
  const [leavingSuccess, setLeavingSuccess] = useState("");

  const promoteCandidates = useMemo(() => {
    return assignedStudents.filter((student) => {
      const gid = studentGradeId(student);
      if (promoteGradeFilter !== "all" && gid !== Number(promoteGradeFilter)) {
        return false;
      }
      if (
        promoteClassFilter !== "all" &&
        student.class_assigned_id !== Number(promoteClassFilter)
      ) {
        return false;
      }
      return true;
    });
  }, [assignedStudents, promoteGradeFilter, promoteClassFilter, classes, grades]);

  const selectedPromotedStudents = useMemo(
    () => assignedStudents.filter((s) => selectedPromoted.includes(s.id)),
    [assignedStudents, selectedPromoted]
  );

  const nonFinalSelected = selectedPromotedStudents.filter((s) => {
    const gid = studentGradeId(s);
    return gid !== null && nextGradeById.get(gid) !== null;
  });
  const finalSelected = selectedPromotedStudents.filter((s) => {
    const gid = studentGradeId(s);
    return gid !== null && nextGradeById.get(gid) === null;
  });

  const commonNextGradeId = useMemo(() => {
    if (nonFinalSelected.length === 0) return null;
    const nextIds = new Set(
      nonFinalSelected.map((s) => {
        const gid = studentGradeId(s);
        return gid !== null ? nextGradeById.get(gid)?.id ?? null : null;
      })
    );
    return nextIds.size === 1 ? (Array.from(nextIds)[0] ?? null) : null;
  }, [nonFinalSelected, nextGradeById, classes, grades]);

  const targetClassOptions = useMemo(() => {
    if (commonNextGradeId === null) return [];
    return classes.filter((c) => c.grade_id === commonNextGradeId);
  }, [classes, commonNextGradeId]);

  const visiblePromotedIds = promoteCandidates.map((s) => s.id);
  const allVisiblePromotedSelected =
    visiblePromotedIds.length > 0 &&
    visiblePromotedIds.every((id) => selectedPromoted.includes(id));

  function togglePromoted(studentId: number) {
    setSelectedPromoted((current) =>
      current.includes(studentId)
        ? current.filter((id) => id !== studentId)
        : [...current, studentId]
    );
  }

  function toggleAllVisiblePromoted() {
    if (allVisiblePromotedSelected) {
      setSelectedPromoted((current) =>
        current.filter((id) => !visiblePromotedIds.includes(id))
      );
    } else {
      setSelectedPromoted((current) =>
        Array.from(new Set([...current, ...visiblePromotedIds]))
      );
    }
  }

  async function handlePromote(event: FormEvent) {
    event.preventDefault();
    setPromoteSubmitting(true);
    setPromoteErrors({});
    setPromoteError("");
    setPromoteSuccess("");
    try {
      const payload: { student_ids: number[]; target_class_id?: number } = {
        student_ids: selectedPromoted,
      };
      if (targetClassId !== "auto" && commonNextGradeId !== null) {
        payload.target_class_id = Number(targetClassId);
      }
      const result = await api<{ message: string }>("/api/transfer/promoted/", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setPromoteSuccess(result.message);
      setSelectedPromoted([]);
      setTargetClassId("auto");
      await onChanged();
    } catch (error) {
      setPromoteError(errorMessage(error));
      setPromoteErrors(fieldErrors(error));
    } finally {
      setPromoteSubmitting(false);
    }
  }

  const leavingCandidates = useMemo(() => {
    const query = leavingSearch.trim().toLowerCase();
    return assignedStudents.filter((student) => {
      if (
        leavingGradeFilter !== "all" &&
        studentGradeId(student) !== Number(leavingGradeFilter)
      ) {
        return false;
      }
      if (!query) return true;
      return (
        student.full_name.toLowerCase().includes(query) ||
        (student.class_assigned_name || "").toLowerCase().includes(query) ||
        (student.grade_name || "").toLowerCase().includes(query)
      );
    });
  }, [assignedStudents, leavingSearch, leavingGradeFilter, classes, grades]);

  function toggleLeaving(studentId: number) {
    setSelectedLeaving((current) =>
      current.includes(studentId)
        ? current.filter((id) => id !== studentId)
        : [...current, studentId]
    );
  }

  async function handleLeaving(event: FormEvent) {
    event.preventDefault();
    setLeavingSubmitting(true);
    setLeavingErrors({});
    setLeavingError("");
    setLeavingSuccess("");
    try {
      const result = await api<{ message: string }>("/api/transfer/leaving/", {
        method: "POST",
        body: JSON.stringify({ student_ids: selectedLeaving }),
      });
      setLeavingSuccess(result.message);
      setSelectedLeaving([]);
      await onChanged();
    } catch (error) {
      setLeavingError(errorMessage(error));
      setLeavingErrors(fieldErrors(error));
    } finally {
      setLeavingSubmitting(false);
    }
  }

  return (
    <Flex direction="column" gap="5">
      <Box>
        <Heading size="6">Transfer</Heading>
        <Text color="gray" size="2">
          Promote students to the next grade (graduating final-year students) or
          remove class assignments for students who are leaving.
        </Text>
      </Box>

      <Card size="3">
        <form onSubmit={handlePromote} noValidate>
          <Flex direction="column" gap="3">
            <Box>
              <Heading size="4">Transfer promoted</Heading>
              <Text size="2" color="gray">
                Students with a next grade are assigned a class in the next grade.
                Students in the final year graduate and have their class assignment removed.
              </Text>
            </Box>

            {promoteSuccess ? (
              <Callout.Root color="green" className="success-banner" role="status">
                <Callout.Icon><CheckCircledIcon /></Callout.Icon>
                <Callout.Text>{promoteSuccess}</Callout.Text>
              </Callout.Root>
            ) : null}

            {promoteError ? (
              <Callout.Root color="red" role="alert">
                <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
                <Callout.Text>{promoteError}</Callout.Text>
              </Callout.Root>
            ) : null}

            <Grid columns={{ initial: "1", sm: "2" }} gap="3">
              <Field
                label="Filter by current grade"
                htmlFor="promote-grade-filter"
                error={promoteErrors.grade_id}
              >
                <Select.Root
                  value={promoteGradeFilter}
                  onValueChange={(value) => {
                    setPromoteGradeFilter(value);
                    setPromoteClassFilter("all");
                  }}
                >
                  <Select.Trigger id="promote-grade-filter" />
                  <Select.Content>
                    <Select.Item value="all">All grades</Select.Item>
                    {ordered.map((grade) => (
                      <Select.Item key={grade.id} value={String(grade.id)}>
                        {grade.name}
                        {nextGradeById.get(grade.id) === null
                          ? " (final year)"
                          : ` → ${nextGradeById.get(grade.id)?.name}`}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </Field>

              <Field
                label="Filter by current class"
                htmlFor="promote-class-filter"
                error={promoteErrors.class_id}
              >
                <Select.Root
                  value={promoteClassFilter}
                  onValueChange={setPromoteClassFilter}
                >
                  <Select.Trigger id="promote-class-filter" />
                  <Select.Content>
                    <Select.Item value="all">All classes</Select.Item>
                    {classes
                      .filter(
                        (c) =>
                          promoteGradeFilter === "all" ||
                          c.grade_id === Number(promoteGradeFilter)
                      )
                      .map((c) => (
                        <Select.Item key={c.id} value={String(c.id)}>
                          {c.name} — {c.grade_name}
                        </Select.Item>
                      ))}
                  </Select.Content>
                </Select.Root>
              </Field>
            </Grid>

            <Field
              label="Select promoted students"
              htmlFor="promote-select-all"
              error={promoteErrors.student_ids}
            >
              {promoteCandidates.length === 0 ? (
                <Box className="empty-state">
                  <Text color="gray" size="2">
                    {assignedStudents.length === 0
                      ? "No students are currently assigned to a class."
                      : "No assigned students match the selected filter."}
                  </Text>
                </Box>
              ) : (
                <Card variant="surface" size="1" mt="1">
                  <Flex justify="between" align="center" px="2" py="2" wrap="wrap" gap="2">
                    <Text as="label" size="2" weight="medium" style={{ cursor: "pointer" }}>
                      <Flex align="center" gap="2">
                        <Checkbox
                          id="promote-select-all"
                          checked={allVisiblePromotedSelected}
                          onCheckedChange={toggleAllVisiblePromoted}
                        />
                        Select all listed ({visiblePromotedIds.length})
                      </Flex>
                    </Text>
                    <Text size="1" color="gray">
                      {selectedPromoted.length} selected
                    </Text>
                  </Flex>
                  <div className="table-scroll">
                    <Table.Root variant="ghost">
                      <Table.Header>
                        <Table.Row>
                          <Table.ColumnHeaderCell>Student</Table.ColumnHeaderCell>
                          <Table.ColumnHeaderCell>Current class</Table.ColumnHeaderCell>
                          <Table.ColumnHeaderCell>Transfer outcome</Table.ColumnHeaderCell>
                        </Table.Row>
                      </Table.Header>
                      <Table.Body>
                        {promoteCandidates.map((student) => {
                          const gid = studentGradeId(student);
                          const nextGrade = gid !== null ? nextGradeById.get(gid) : null;
                          const checked = selectedPromoted.includes(student.id);
                          return (
                            <Table.Row key={student.id}>
                              <Table.RowHeaderCell>
                                <Flex align="center" gap="2">
                                  <Checkbox
                                    aria-label={`Select ${student.full_name} for promotion`}
                                    checked={checked}
                                    onCheckedChange={() => togglePromoted(student.id)}
                                  />
                                  <Text weight="medium">{student.full_name}</Text>
                                </Flex>
                              </Table.RowHeaderCell>
                              <Table.Cell>
                                <Text size="2">
                                  {student.class_assigned_name} ({student.grade_name})
                                </Text>
                              </Table.Cell>
                              <Table.Cell>
                                {nextGrade ? (
                                  <Badge color="blue" variant="soft">
                                    Next: {nextGrade.name}
                                  </Badge>
                                ) : (
                                  <Badge color="amber" variant="soft">
                                    Final year → Graduate (unassign)
                                  </Badge>
                                )}
                              </Table.Cell>
                            </Table.Row>
                          );
                        })}
                      </Table.Body>
                    </Table.Root>
                  </div>
                </Card>
              )}
            </Field>

            {commonNextGradeId !== null ? (
              <Field
                label="Target class (optional)"
                htmlFor="promote-target-class"
                error={promoteErrors.target_class_id}
              >
                <Select.Root
                  value={targetClassId}
                  onValueChange={setTargetClassId}
                >
                  <Select.Trigger id="promote-target-class" />
                  <Select.Content>
                    <Select.Item value="auto">
                      Distribute automatically across classes in{" "}
                      {ordered.find((g) => g.id === commonNextGradeId)?.name}
                    </Select.Item>
                    {targetClassOptions.map((c) => (
                      <Select.Item key={c.id} value={String(c.id)}>
                        {c.name} ({c.student_count} students)
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </Field>
            ) : null}

            {selectedPromotedStudents.length > 0 ? (
              <Flex align="center" gap="2" wrap="wrap">
                <Badge color="blue" variant="soft">
                  {nonFinalSelected.length} to next grade
                </Badge>
                {finalSelected.length > 0 ? (
                  <Badge color="amber" variant="soft">
                    {finalSelected.length} final year (graduate)
                  </Badge>
                ) : null}
              </Flex>
            ) : null}

            <Flex justify="end" gap="2" wrap="wrap">
              <Button
                type="button"
                variant="soft"
                color="gray"
                onClick={() => setSelectedPromoted([])}
                disabled={selectedPromoted.length === 0 || promoteSubmitting}
              >
                Clear selection
              </Button>
              <Button
                type="submit"
                loading={promoteSubmitting}
                disabled={selectedPromoted.length === 0}
              >
                Transfer promoted <ArrowRightIcon />
              </Button>
            </Flex>
          </Flex>
        </form>
      </Card>

      <Card size="3">
        <form onSubmit={handleLeaving} noValidate>
          <Flex direction="column" gap="3">
            <Box>
              <Heading size="4">Transfer leaving</Heading>
              <Text size="2" color="gray">
                Select students who are leaving the school. Their class assignment
                is removed while their student record is kept.
              </Text>
            </Box>

            {leavingSuccess ? (
              <Callout.Root color="green" className="success-banner" role="status">
                <Callout.Icon><CheckCircledIcon /></Callout.Icon>
                <Callout.Text>{leavingSuccess}</Callout.Text>
              </Callout.Root>
            ) : null}

            {leavingError ? (
              <Callout.Root color="red" role="alert">
                <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
                <Callout.Text>{leavingError}</Callout.Text>
              </Callout.Root>
            ) : null}

            <Grid columns={{ initial: "1", sm: "2" }} gap="3">
              <Field
                label="Search students"
                htmlFor="leaving-search"
              >
                <TextField.Root
                  id="leaving-search"
                  value={leavingSearch}
                  onChange={(event) => setLeavingSearch(event.target.value)}
                  placeholder="Name or class"
                >
                  <TextField.Slot>
                    <MagnifyingGlassIcon />
                  </TextField.Slot>
                </TextField.Root>
              </Field>
              <Field label="Filter by grade" htmlFor="leaving-grade-filter">
                <Select.Root
                  value={leavingGradeFilter}
                  onValueChange={setLeavingGradeFilter}
                >
                  <Select.Trigger id="leaving-grade-filter" />
                  <Select.Content>
                    <Select.Item value="all">All grades</Select.Item>
                    {ordered.map((grade) => (
                      <Select.Item key={grade.id} value={String(grade.id)}>
                        {grade.name}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </Field>
            </Grid>

            <Field
              label="Select leaving student(s)"
              htmlFor="leaving-select-all"
              error={leavingErrors.student_ids}
            >
              {leavingCandidates.length === 0 ? (
                <Box className="empty-state">
                  <Text color="gray" size="2">
                    No class-assigned students match your selection.
                  </Text>
                </Box>
              ) : (
                <Card variant="surface" size="1" mt="1">
                  <Flex justify="between" align="center" px="2" py="2" wrap="wrap" gap="2">
                    <Text as="label" size="2" weight="medium" style={{ cursor: "pointer" }}>
                      <Flex align="center" gap="2">
                        <Checkbox
                          id="leaving-select-all"
                          checked={
                            leavingCandidates.length > 0 &&
                            leavingCandidates.every((s) => selectedLeaving.includes(s.id))
                          }
                          onCheckedChange={(checked) => {
                            const ids = leavingCandidates.map((s) => s.id);
                            setSelectedLeaving((current) =>
                              checked
                                ? Array.from(new Set([...current, ...ids]))
                                : current.filter((id) => !ids.includes(id))
                            );
                          }}
                        />
                        Select all listed
                      </Flex>
                    </Text>
                    <Text size="1" color="gray">
                      {selectedLeaving.length} selected
                    </Text>
                  </Flex>
                  <div className="table-scroll">
                    <Table.Root variant="ghost">
                      <Table.Body>
                        {leavingCandidates.map((student) => (
                          <Table.Row key={student.id}>
                            <Table.RowHeaderCell>
                              <Flex align="center" gap="2">
                                <Checkbox
                                  aria-label={`Select ${student.full_name} as leaving`}
                                  checked={selectedLeaving.includes(student.id)}
                                  onCheckedChange={() => toggleLeaving(student.id)}
                                />
                                <Text weight="medium">{student.full_name}</Text>
                              </Flex>
                            </Table.RowHeaderCell>
                            <Table.Cell>
                              <Text size="2">
                                {student.class_assigned_name} ({student.grade_name})
                              </Text>
                            </Table.Cell>
                          </Table.Row>
                        ))}
                      </Table.Body>
                    </Table.Root>
                  </div>
                </Card>
              )}
            </Field>

            <Flex justify="end" gap="2" wrap="wrap">
              <Button
                type="button"
                variant="soft"
                color="gray"
                onClick={() => setSelectedLeaving([])}
                disabled={selectedLeaving.length === 0 || leavingSubmitting}
              >
                Clear selection
              </Button>
              <Button
                type="submit"
                color="red"
                variant="soft"
                loading={leavingSubmitting}
                disabled={selectedLeaving.length === 0}
              >
                Remove class assignment
              </Button>
            </Flex>
          </Flex>
        </form>
      </Card>
    </Flex>
  );
}
