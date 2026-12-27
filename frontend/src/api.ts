export interface Student {
  id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  date_of_birth: string;
  guardian_name: string;
  guardian_email: string;
  guardian_phone: string;
  address: string;
  class_assigned_id: number | null;
  class_assigned_name: string | null;
  grade_name: string | null;
  registered_at: string;
}

export interface Teacher {
  id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  phone: string;
}

export interface SchoolClass {
  id: number;
  name: string;
  room: string;
  grade_id: number;
  grade_name: string;
  student_count: number;
}

export interface Grade {
  id: number;
  name: string;
  max_capacity: number;
  class_count: number;
  student_count: number;
}

export interface TeacherClass {
  id: number;
  year_plan_id: number;
  class_id: number;
  class_name: string;
  grade_id: number;
  grade_name: string;
  teacher_id: number;
  teacher_name: string;
}

export interface GradeCapacity {
  id: number;
  year_plan_id: number;
  grade_id: number;
  grade_name: string;
  capacity: number;
}

export interface YearPlan {
  id: number;
  name: string;
  teacher_classes: TeacherClass[];
  grade_capacities: GradeCapacity[];
  teacher_class_count: number;
  grade_capacity_count: number;
}

export interface AuthUser {
  id: number;
  username: string;
  full_name: string;
  is_staff: boolean;
  is_superuser: boolean;
  role: "Principal" | "Clerk";
  roles: string[];
  is_principal: boolean;
}

export interface AuditEvent {
  id: number;
  username: string;
  action: string;
  scope: string;
  success: boolean;
  detail: string;
  ip_address: string | null;
  created_at: string;
}

export class ApiError extends Error {
  errors: Record<string, string>;
  status: number;

  constructor(message: string, errors: Record<string, string> = {}, status = 0) {
    super(message);
    this.name = "ApiError";
    this.errors = errors;
    this.status = status;
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

function getCookie(name: string): string {
  const cookie = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.split("=")[1]) : "";
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const token = getCookie("csrftoken");
    if (token) headers.set("X-CSRFToken", token);
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...options,
      method,
      headers,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("Could not reach the Greenwood Admin server.");
  }

  let payload: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const data = (payload || {}) as { error?: string; errors?: Record<string, string> };
    if (response.status === 401 && !path.startsWith("/api/auth/")) {
      unauthorizedHandler?.();
    }
    throw new ApiError(
      data.error || "The request could not be completed.",
      data.errors || {},
      response.status,
    );
  }

  return payload as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

export function fieldErrors(error: unknown): Record<string, string> {
  return error instanceof ApiError ? error.errors : {};
}
