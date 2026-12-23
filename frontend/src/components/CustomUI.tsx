import React, { useEffect, useRef, useState } from "react";
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, AlertCircle, Upload } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

export function CustomSelect({
  label,
  value,
  options,
  onChange,
  error,
}: {
  label?: string;
  value: string;
  options: SelectOption[];
  onChange: (val: string) => void;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selected = options.find((o) => o.value === value) || options[0];

  return (
    <div className="field-group" ref={ref}>
      {label && <span className="field-label">{label}</span>}
      <div className="custom-select-wrap">
        <button
          type="button"
          className={`custom-select-trigger ${open ? "is-open" : ""} ${error ? "has-error" : ""}`}
          onClick={() => setOpen((prev) => !prev)}
        >
          <span>{selected ? selected.label : ""}</span>
          <ChevronDown size={15} className={`select-chevron ${open ? "rotated" : ""}`} />
        </button>
        {open && (
          <div className="custom-popover custom-select-menu">
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`custom-select-option ${opt.value === value ? "is-selected" : ""}`}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span>{opt.label}</span>
                {opt.value === value && <Check size={14} />}
              </button>
            ))}
          </div>
        )}
      </div>
      {error && (
        <span className="field-error">
          <AlertCircle size={12} /> {error}
        </span>
      )}
    </div>
  );
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function CustomDatePicker({
  label,
  value,
  onChange,
  error,
}: {
  label?: string;
  value: string; // YYYY-MM-DD
  onChange: (val: string) => void;
  error?: string;
}) {
  const initialDate = value ? new Date(`${value}T00:00:00`) : new Date();
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectDay = (day: number) => {
    const mm = String(viewMonth + 1).padStart(2, "0");
    const dd = String(day).padStart(2, "0");
    onChange(`${viewYear}-${mm}-${dd}`);
    setOpen(false);
  };

  const slots: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="field-group" ref={ref}>
      {label && <span className="field-label">{label}</span>}
      <div className="custom-select-wrap">
        <button
          type="button"
          className={`custom-select-trigger ${open ? "is-open" : ""} ${error ? "has-error" : ""}`}
          onClick={() => setOpen((prev) => !prev)}
        >
          <span>{value || "Select date"}</span>
          <Calendar size={15} />
        </button>
        {open && (
          <div className="custom-popover custom-calendar">
            <div className="cal-header">
              <button type="button" className="cal-nav-btn" onClick={prevMonth}>
                <ChevronLeft size={15} />
              </button>
              <span className="cal-title">
                {MONTHS[viewMonth]} {viewYear}
              </span>
              <button type="button" className="cal-nav-btn" onClick={nextMonth}>
                <ChevronRight size={15} />
              </button>
            </div>
            <div className="cal-grid">
              {WEEKDAYS.map((w) => (
                <div key={w} className="cal-weekday">
                  {w}
                </div>
              ))}
              {slots.map((day, idx) => {
                if (day === null) {
                  return <div key={`empty-${viewYear}-${viewMonth}-${idx}`} />;
                }
                const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                const isSelected = iso === value;
                return (
                  <button
                    key={iso}
                    type="button"
                    className={`cal-day ${isSelected ? "is-selected" : ""}`}
                    onClick={() => selectDay(day)}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
      {error && (
        <span className="field-error">
          <AlertCircle size={12} /> {error}
        </span>
      )}
    </div>
  );
}

export function FormField({
  label,
  error,
  children,
}: {
  label?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="field-group">
      {label && <span className="field-label">{label}</span>}
      {children}
      {error && (
        <span className="field-error">
          <AlertCircle size={12} /> {error}
        </span>
      )}
    </div>
  );
}

export function CustomCheckbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      className={`custom-checkbox ${checked ? "is-checked" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span className="custom-checkbox-box">{checked && <Check size={12} />}</span>
      <span>{label}</span>
    </button>
  );
}

export function ImageUploader({
  label,
  value,
  onUpload,
}: {
  label: string;
  value: string;
  onUpload: (file: File) => Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState("");

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr("");
    setUploading(true);
    try {
      await onUpload(file);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="field-group">
      <span className="field-label">{label}</span>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          padding: "0.55rem 0.75rem",
          border: "1px dashed var(--sage)",
          borderRadius: "10px",
          background: "var(--canvas)",
        }}
      >
        <img
          src={value || "/products/default.svg"}
          alt="Product preview"
          style={{ width: 46, height: 42, objectFit: "contain", borderRadius: 8, background: "var(--surface)" }}
        />
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          style={{ display: "none" }}
          onChange={handleFile}
        />
        <button
          type="button"
          className="btn btn-secondary"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          style={{ padding: "0.4rem 0.75rem", fontSize: "0.8rem" }}
        >
          <Upload size={14} /> {uploading ? "Uploading..." : "Upload Image"}
        </button>
      </div>
      {err && (
        <span className="field-error">
          <AlertCircle size={12} /> {err}
        </span>
      )}
    </div>
  );
}
