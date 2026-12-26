import { ReactNode } from "react";
import { Text } from "@radix-ui/themes";

interface FieldProps {
  label: string;
  htmlFor: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

export function Field({ label, htmlFor, error, children, className }: FieldProps) {
  return (
    <div className={className}>
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <Text as="span" color="red" size="1" className="field-error" role="alert">
          {error}
        </Text>
      ) : null}
    </div>
  );
}
