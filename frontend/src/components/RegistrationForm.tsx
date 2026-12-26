import { FormEvent, useState } from "react";
import {
  Box,
  Button,
  Callout,
  Card,
  Flex,
  Grid,
  Heading,
  Select,
  Text,
  TextField,
} from "@radix-ui/themes";
import { CheckCircledIcon, ExclamationTriangleIcon } from "@radix-ui/react-icons";
import { api, errorMessage, fieldErrors, SchoolClass, Student } from "../api";
import { Field } from "../Field";
import { DatePicker } from "./DatePicker";

interface RegistrationFormProps {
  classes: SchoolClass[];
  onRegistered: () => Promise<void> | void;
}

const EMPTY_FORM = {
  first_name: "",
  last_name: "",
  date_of_birth: "",
  guardian_name: "",
  guardian_email: "",
  guardian_phone: "",
  address: "",
  class_assigned_id: "",
};

export function RegistrationForm({ classes, onRegistered }: RegistrationFormProps) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function update(field: keyof typeof EMPTY_FORM, value: string) {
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
    setSubmitting(true);
    setErrors({});
    setGeneralError("");
    setSuccess("");
    try {
      const result = await api<{ message: string; student: Student }>("/api/registration/", {
        method: "POST",
        body: JSON.stringify(form),
      });
      setSuccess(
        `${result.student.full_name} is registered and assigned to ${result.student.class_assigned_name}.`,
      );
      setForm(EMPTY_FORM);
      await onRegistered();
    } catch (error) {
      setGeneralError(errorMessage(error));
      setErrors(fieldErrors(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Flex direction="column" gap="4">
      <Box>
        <Heading size="6">Register new student</Heading>
        <Text color="gray" size="2">
          Student Registration validates the student data and assigns the student to a class.
        </Text>
      </Box>

      {success ? (
        <Callout.Root color="green" className="success-banner" role="status">
          <Callout.Icon>
            <CheckCircledIcon />
          </Callout.Icon>
          <Callout.Text>
            <strong>New student registered.</strong> {success}
          </Callout.Text>
        </Callout.Root>
      ) : null}

      {generalError ? (
        <Callout.Root color="red" role="alert">
          <Callout.Icon>
            <ExclamationTriangleIcon />
          </Callout.Icon>
          <Callout.Text>{generalError}</Callout.Text>
        </Callout.Root>
      ) : null}

      {classes.length === 0 ? (
        <Callout.Root color="amber">
          <Callout.Icon>
            <ExclamationTriangleIcon />
          </Callout.Icon>
          <Callout.Text>
            No classes exist yet. Create a grade and a class first so a student can be assigned.
          </Callout.Text>
        </Callout.Root>
      ) : null}

      <Card size="3">
        <form onSubmit={handleSubmit} noValidate>
          <Flex direction="column" gap="4">
            <Grid columns={{ initial: "1", sm: "2" }} gap="3">
              <Field label="First name" htmlFor="reg-first-name" error={errors.first_name}>
                <TextField.Root
                  id="reg-first-name"
                  value={form.first_name}
                  onChange={(event) => update("first_name", event.target.value)}
                  placeholder="e.g. Maya"
                  required
                />
              </Field>
              <Field label="Last name" htmlFor="reg-last-name" error={errors.last_name}>
                <TextField.Root
                  id="reg-last-name"
                  value={form.last_name}
                  onChange={(event) => update("last_name", event.target.value)}
                  placeholder="e.g. Thompson"
                  required
                />
              </Field>
              <Field label="Date of birth" htmlFor="reg-dob" error={errors.date_of_birth}>
                <DatePicker
                  id="reg-dob"
                  value={form.date_of_birth}
                  onChange={(value) => update("date_of_birth", value)}
                  placeholder="Select date of birth"
                />
              </Field>
              <Field label="Class" htmlFor="reg-class" error={errors.class_assigned_id}>
                <Select.Root
                  value={form.class_assigned_id}
                  onValueChange={(value) => update("class_assigned_id", value)}
                  disabled={classes.length === 0}
                >
                  <Select.Trigger id="reg-class" placeholder="Select a class" />
                  <Select.Content>
                    {classes.map((schoolClass) => (
                      <Select.Item key={schoolClass.id} value={String(schoolClass.id)}>
                        {schoolClass.name} — {schoolClass.grade_name}
                      </Select.Item>
                    ))}
                  </Select.Content>
                </Select.Root>
              </Field>
              <Field label="Guardian name" htmlFor="reg-guardian-name" error={errors.guardian_name}>
                <TextField.Root
                  id="reg-guardian-name"
                  value={form.guardian_name}
                  onChange={(event) => update("guardian_name", event.target.value)}
                  placeholder="Parent or caregiver"
                  required
                />
              </Field>
              <Field label="Guardian email" htmlFor="reg-guardian-email" error={errors.guardian_email}>
                <TextField.Root
                  id="reg-guardian-email"
                  type="email"
                  value={form.guardian_email}
                  onChange={(event) => update("guardian_email", event.target.value)}
                  placeholder="name@example.com"
                  required
                />
              </Field>
              <Field label="Guardian phone" htmlFor="reg-guardian-phone" error={errors.guardian_phone}>
                <TextField.Root
                  id="reg-guardian-phone"
                  type="tel"
                  value={form.guardian_phone}
                  onChange={(event) => update("guardian_phone", event.target.value)}
                  placeholder="(555) 010-1000"
                  required
                />
              </Field>
              <Field
                label="Address (optional)"
                htmlFor="reg-address"
                error={errors.address}
              >
                <TextField.Root
                  id="reg-address"
                  value={form.address}
                  onChange={(event) => update("address", event.target.value)}
                  placeholder="Street, city, postal code"
                />
              </Field>
            </Grid>

            <Flex justify="end" gap="2" wrap="wrap">
              <Button
                type="button"
                variant="soft"
                color="gray"
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setErrors({});
                  setGeneralError("");
                }}
                disabled={submitting}
              >
                Clear
              </Button>
              <Button type="submit" loading={submitting} disabled={classes.length === 0}>
                Register student
              </Button>
            </Flex>
          </Flex>
        </form>
      </Card>
    </Flex>
  );
}
