import { useMemo, useState } from "react";
import { Button, IconButton, Popover } from "@radix-ui/themes";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "@radix-ui/react-icons";

interface DatePickerProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
    return null;
  }
  return date;
}

function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatDisplayDate(date: Date): string {
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function DatePicker({ id, value, onChange, placeholder = "Select a date", disabled }: DatePickerProps) {
  const selectedDate = parseIsoDate(value);
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState((selectedDate ?? today).getFullYear());
  const [viewMonth, setViewMonth] = useState((selectedDate ?? today).getMonth());

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      const anchor = selectedDate ?? today;
      setViewYear(anchor.getFullYear());
      setViewMonth(anchor.getMonth());
    }
    setOpen(nextOpen);
  }

  const yearOptions = useMemo(() => {
    const currentYear = today.getFullYear();
    const start = Math.min(1900, viewYear);
    const end = Math.max(currentYear + 10, viewYear);
    const years: number[] = [];
    for (let year = end; year >= start; year -= 1) years.push(year);
    return years;
  }, [today, viewYear]);

  const days = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < firstDayOfMonth; i += 1) cells.push(null);
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push(new Date(viewYear, viewMonth, day));
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  function selectDate(date: Date) {
    onChange(toIsoDate(date));
    setOpen(false);
  }

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger>
        <button
          type="button"
          id={id}
          className="date-picker-trigger"
          disabled={disabled}
          aria-label={selectedDate ? `Change date, currently ${formatDisplayDate(selectedDate)}` : placeholder}
        >
          <span className={selectedDate ? "date-picker-value" : "date-picker-placeholder"}>
            {selectedDate ? formatDisplayDate(selectedDate) : placeholder}
          </span>
          <CalendarIcon aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Content align="start" sideOffset={6} className="date-picker-content">
        <div className="date-picker-header">
          <IconButton variant="ghost" color="gray" size="1" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
            <ChevronLeftIcon />
          </IconButton>
          <div className="date-picker-selects">
            <select
              aria-label="Month"
              value={viewMonth}
              onChange={(event) => setViewMonth(Number(event.target.value))}
            >
              {MONTHS.map((month, index) => (
                <option key={month} value={index}>
                  {month}
                </option>
              ))}
            </select>
            <select
              aria-label="Year"
              value={viewYear}
              onChange={(event) => setViewYear(Number(event.target.value))}
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <IconButton variant="ghost" color="gray" size="1" aria-label="Next month" onClick={() => shiftMonth(1)}>
            <ChevronRightIcon />
          </IconButton>
        </div>
        <div className="date-picker-grid" role="grid">
          {WEEKDAYS.map((weekday) => (
            <span key={weekday} className="date-picker-weekday" role="columnheader">
              {weekday}
            </span>
          ))}
          {days.map((date, index) => {
            if (!date) return <span key={`empty-${index}`} aria-hidden="true" />;
            const iso = toIsoDate(date);
            const isSelected = iso === value;
            const isToday = iso === toIsoDate(today);
            const classNames = ["date-picker-day"];
            if (isSelected) classNames.push("is-selected");
            if (isToday) classNames.push("is-today");
            return (
              <button
                key={iso}
                type="button"
                className={classNames.join(" ")}
                aria-pressed={isSelected}
                aria-label={formatDisplayDate(date)}
                onClick={() => selectDate(date)}
              >
                {date.getDate()}
              </button>
            );
          })}
        </div>
        <div className="date-picker-footer">
          <Button
            type="button"
            size="1"
            variant="soft"
            color="gray"
            disabled={!value}
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
          >
            Clear
          </Button>
          <Button type="button" size="1" variant="soft" onClick={() => selectDate(today)}>
            Today
          </Button>
        </div>
      </Popover.Content>
    </Popover.Root>
  );
}
