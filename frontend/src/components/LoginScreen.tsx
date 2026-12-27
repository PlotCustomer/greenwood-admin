import { FormEvent, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Callout,
  Card,
  Flex,
  Grid,
  Heading,
  IconButton,
  Text,
  TextField,
} from "@radix-ui/themes";
import {
  CheckCircledIcon,
  ExclamationTriangleIcon,
  EyeNoneIcon,
  EyeOpenIcon,
  LockClosedIcon,
  PersonIcon,
} from "@radix-ui/react-icons";
import { api, AuthUser, errorMessage, fieldErrors } from "../api";
import { Field } from "../Field";

interface LoginScreenProps {
  onSignedIn: (user: AuthUser) => void;
  initialNotice?: string;
}

export function LoginScreen({ onSignedIn, initialNotice = "" }: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    setGeneralError("");
    try {
      const result = await api<{ user: AuthUser }>("/api/auth/login/", {
        method: "POST",
        body: JSON.stringify({ username, password }),
      });
      onSignedIn(result.user);
    } catch (error) {
      setGeneralError(errorMessage(error));
      setErrors(fieldErrors(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-hero">
        <Flex direction="column" align="center" gap="2">
          <Badge variant="soft" color="green" size="2">Mobile web app</Badge>
          <Heading size="8" style={{ color: "white" }}>Greenwood Admin</Heading>
          <Text size="3" style={{ color: "rgba(255,255,255,0.9)", textAlign: "center" }}>
            Sign in to Greenwood Elementary's administration workspace
          </Text>
        </Flex>
      </div>

      <Box className="login-content" px="4">
        <Card size="4" style={{ maxWidth: 440, margin: "0 auto" }}>
          <Flex direction="column" gap="4">
            <Box>
              <Heading size="6">Sign in</Heading>
              <Text as="p" size="2" color="gray" mt="1">
                Use your school account to access student registration and administration.
              </Text>
            </Box>

            {initialNotice ? (
              <Callout.Root color="amber" role="status">
                <Callout.Icon><CheckCircledIcon /></Callout.Icon>
                <Callout.Text>{initialNotice}</Callout.Text>
              </Callout.Root>
            ) : null}

            {generalError ? (
              <Callout.Root color="red" role="alert">
                <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
                <Callout.Text>{generalError}</Callout.Text>
              </Callout.Root>
            ) : null}

            <form onSubmit={handleSubmit}>
              <Flex direction="column" gap="4">
                <Field label="Username" htmlFor="login-username" error={errors.username}>
                  <TextField.Root
                    id="login-username"
                    autoComplete="username"
                    autoFocus
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter username"
                  >
                    <TextField.Slot><PersonIcon /></TextField.Slot>
                  </TextField.Root>
                </Field>

                <Field label="Password" htmlFor="login-password" error={errors.password}>
                  <TextField.Root
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                  >
                    <TextField.Slot><LockClosedIcon /></TextField.Slot>
                    <TextField.Slot>
                      <IconButton
                        type="button"
                        variant="ghost"
                        size="1"
                        color="gray"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((v) => !v)}
                      >
                        {showPassword ? <EyeNoneIcon /> : <EyeOpenIcon />}
                      </IconButton>
                    </TextField.Slot>
                  </TextField.Root>
                </Field>

                <Button type="submit" size="3" loading={submitting} style={{ width: "100%" }}>
                  Sign in
                </Button>
              </Flex>
            </form>

            <Box className="demo-accounts-panel">
              <Text size="1" weight="bold" color="gray" style={{ textTransform: "uppercase", letterSpacing: "0.06em" }}>
                School role accounts
              </Text>
              <Grid columns="2" gap="3" mt="2">
                <button
                  type="button"
                  className="demo-account-card"
                  onClick={() => {
                    setUsername("principal");
                    setPassword("principal123");
                  }}
                >
                  <Text as="div" size="2" weight="bold">Principal</Text>
                  <Text as="div" size="1" color="gray">School administration</Text>
                  <Text as="div" size="1" mt="1">principal / principal123</Text>
                </button>
                <button
                  type="button"
                  className="demo-account-card"
                  onClick={() => {
                    setUsername("clerk");
                    setPassword("clerk1234");
                  }}
                >
                  <Text as="div" size="2" weight="bold">Clerk</Text>
                  <Text as="div" size="1" color="gray">Registration &amp; Transfer</Text>
                  <Text as="div" size="1" mt="1">clerk / clerk1234</Text>
                </button>
              </Grid>
            </Box>
          </Flex>
        </Card>
      </Box>
    </div>
  );
}
