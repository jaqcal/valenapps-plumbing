import { classNames } from "./classNames";

export function SettingsField({ label, children, span = "" }) {
  return (
    <label className={classNames("min-w-0", span)}>
      <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
        {label}
      </div>
      {children}
    </label>
  );
}

export function SettingsInput({
  value,
  onChange,
  onBlur,
  multiline = false,
  type = "text",
  disabled = false,
  className = "",
  ...props
}) {
  const sharedClass = classNames(
    "min-w-0 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 disabled:cursor-not-allowed disabled:text-slate-500 sm:text-sm",
    className,
  );

  if (multiline) {
    return (
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        disabled={disabled}
        rows={3}
        className={sharedClass}
        {...props}
      />
    );
  }

  return (
    <input
      type={type}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
      disabled={disabled}
      className={classNames(
        sharedClass,
        (type === "date" || type === "month") && "native-date-input",
      )}
      {...props}
    />
  );
}

export function SettingsSelect({ value, onChange, options, disabled = false, className = "" }) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      className={classNames(
        "min-w-0 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base outline-none focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-50 disabled:cursor-not-allowed disabled:text-slate-500 sm:text-sm",
        className,
      )}
    >
      {options.map((option) => {
        const optionValue = typeof option === "string" ? option : option.value;
        const optionLabel = typeof option === "string" ? option : option.label;

        return (
          <option key={optionValue} value={optionValue}>
            {optionLabel}
          </option>
        );
      })}
    </select>
  );
}
