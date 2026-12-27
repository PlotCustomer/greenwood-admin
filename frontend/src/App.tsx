import { useCallback, useEffect, useState } from "react";
import {
  Box,
  Callout,
  Container,
  Flex,
  Grid,
  Heading,
  Text,
  Tabs,
} from "@radix-ui/themes";
import { ExclamationTriangleIcon, UpdateIcon } from "@radix-ui/react-icons";
import {
  api,
  AuthUser,
  errorMessage,
  Grade,
  SchoolClass,
  setUnauthorizedHandler,
  Student,
  Teacher,
  YearPlan,
} from "./api";
import { AccountMenu } from "./components/AccountMenu";
import { LoginScreen } from "./components/LoginScreen";
import { RegistrationForm } from "./components/RegistrationForm";
import { ManageStudents } from "./components/ManageStudents";
import { ManageClasses } from "./components/ManageClasses";
import { ManageTeachers } from "./components/ManageTeachers";
import { ManageGrades } from "./components/ManageGrades";
import { ManageYearPlans } from "./components/ManageYearPlans";
import { TransferStudents } from "./components/TransferStudents";

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [authNotice, setAuthNotice] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [yearPlans, setYearPlans] = useState<YearPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!user) return;
    setError("");
    try {
      const [studentData, classData, teacherData, gradeData, yearPlanData] = await Promise.all([
        api<{ students: Student[] }>("/api/students/"),
        api<{ classes: SchoolClass[] }>("/api/classes/"),
        user.is_principal
          ? api<{ teachers: Teacher[] }>("/api/teachers/")
          : Promise.resolve(null),
        api<{ grades: Grade[] }>("/api/grades/"),
        user.is_principal
          ? api<{ year_plans: YearPlan[] }>("/api/year-plans/")
          : Promise.resolve(null),
      ]);
      setStudents(studentData.students);
      setClasses(classData.classes);
      setTeachers(teacherData?.teachers ?? []);
      setGrades(gradeData.grades);
      setYearPlans(yearPlanData?.year_plans ?? []);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    setUnauthorizedHandler(() => {
      if (!active) return;
      setUser(null);
      setAuthNotice("Your session has expired. Please sign in again.");
    });

    api<{ authenticated: boolean; user: AuthUser | null }>("/api/auth/me/")
      .then((result) => {
        if (!active) return;
        setUser(result.authenticated ? result.user : null);
      })
      .catch((err) => {
        if (!active) return;
        setAuthNotice(errorMessage(err));
        setUser(null);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });

    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  useEffect(() => {
    if (user) {
      void refresh();
    }
  }, [user, refresh]);

  function handleSignedIn(signedInUser: AuthUser) {
    setAuthNotice("");
    setError("");
    setLoading(true);
    setUser(signedInUser);
  }

  function handleSignedOut(message: string) {
    setUser(null);
    setAuthNotice(message);
    setStudents([]);
    setClasses([]);
    setTeachers([]);
    setGrades([]);
    setYearPlans([]);
    setError("");
    setLoading(true);
  }

  if (checkingSession) {
    return (
      <div className="session-check">
        <Text color="gray">Checking your session…</Text>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen onSignedIn={handleSignedIn} initialNotice={authNotice} />;
  }

  const isPrincipal = user.is_principal;
  const stats = isPrincipal
    ? [
        { label: "Students", value: students.length },
        { label: "Classes", value: classes.length },
        { label: "Teachers", value: teachers.length },
        { label: "Grades", value: grades.length },
        { label: "Year plans", value: yearPlans.length },
      ]
    : [
        { label: "Students", value: students.length },
        { label: "Classes", value: classes.length },
        { label: "Grades", value: grades.length },
      ];

  return (
    <div className="app-shell">
      <header className="app-header">
        <Container size="3" px="4">
          <Flex direction="column" gap="2">
            <Flex justify="between" align="start" gap="3" wrap="wrap">
              <Box>
                <Heading size="7">Greenwood Admin</Heading>
                <Text size="2" style={{ opacity: 0.9 }}>
                  Student registration and school administration
                </Text>
              </Box>
              <AccountMenu user={user} onSignedOut={handleSignedOut} />
            </Flex>
            <Grid columns={{ initial: "2", sm: isPrincipal ? "5" : "3" }} gap="2" mt="2">
              {stats.map((stat) => (
                <Box
                  key={stat.label}
                  className="stat-card"
                  style={{
                    background: "rgba(255, 255, 255, 0.14)",
                    borderRadius: 12,
                    padding: "10px 12px",
                  }}
                >
                  <Text as="div" size="1" style={{ opacity: 0.85 }}>
                    {stat.label}
                  </Text>
                  <Text as="div" size="5" weight="bold">
                    {loading ? "…" : stat.value}
                  </Text>
                </Box>
              ))}
            </Grid>
          </Flex>
        </Container>
      </header>

      <main className="app-content">
        <Container size="3" px="4">
          <Tabs.Root defaultValue={isPrincipal ? "students" : "register"}>
            <Flex direction="column" gap="4">
              <div className="tab-scroller">
                <Tabs.List className="nav-tabs-list">
                  {isPrincipal ? (
                    <>
                      <Tabs.Trigger value="students">Manage students</Tabs.Trigger>
                      <Tabs.Trigger value="classes">Manage classes</Tabs.Trigger>
                      <Tabs.Trigger value="teachers">Manage teachers</Tabs.Trigger>
                      <Tabs.Trigger value="grades">Manage grades</Tabs.Trigger>
                      <Tabs.Trigger value="year-plans">Manage year plans</Tabs.Trigger>
                    </>
                  ) : null}
                  <Tabs.Trigger value="register">Register new student</Tabs.Trigger>
                  <Tabs.Trigger value="transfer">Transfer</Tabs.Trigger>
                </Tabs.List>
              </div>

              {error ? (
                <Callout.Root color="red" role="alert">
                  <Callout.Icon><ExclamationTriangleIcon /></Callout.Icon>
                  <Callout.Text>
                    {error}{" "}
                    <button
                      type="button"
                      onClick={() => void refresh()}
                      style={{ textDecoration: "underline", background: "none", border: 0, cursor: "pointer", padding: 0, font: "inherit", color: "inherit" }}
                    >
                      <UpdateIcon style={{ verticalAlign: "middle" }} /> Retry
                    </button>
                  </Callout.Text>
                </Callout.Root>
              ) : null}

              <Tabs.Content value="register">
                <RegistrationForm classes={classes} onRegistered={refresh} />
              </Tabs.Content>
              {isPrincipal ? (
                <>
                  <Tabs.Content value="students">
                    <ManageStudents students={students} classes={classes} onChanged={refresh} />
                  </Tabs.Content>
                  <Tabs.Content value="classes">
                    <ManageClasses
                      classes={classes}
                      grades={grades}
                      onChanged={refresh}
                    />
                  </Tabs.Content>
                  <Tabs.Content value="teachers">
                    <ManageTeachers teachers={teachers} onChanged={refresh} />
                  </Tabs.Content>
                  <Tabs.Content value="grades">
                    <ManageGrades grades={grades} onChanged={refresh} />
                  </Tabs.Content>
                  <Tabs.Content value="year-plans">
                    <ManageYearPlans
                      yearPlans={yearPlans}
                      classes={classes}
                      grades={grades}
                      teachers={teachers}
                      onChanged={refresh}
                    />
                  </Tabs.Content>
                </>
              ) : null}
              <Tabs.Content value="transfer">
                <TransferStudents
                  students={students}
                  classes={classes}
                  grades={grades}
                  onChanged={refresh}
                />
              </Tabs.Content>
            </Flex>
          </Tabs.Root>
        </Container>
      </main>
    </div>
  );
}
