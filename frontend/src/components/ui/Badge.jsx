import { classNames } from "./classNames";

export default function Badge({ children, tone = "slate", className = "" }) {
  const styles = {
    slate: "bg-slate-100 text-slate-700 ring-slate-200",
    blue: "bg-blue-50 text-blue-700 ring-blue-100",
    green: "bg-emerald-50 text-emerald-700 ring-emerald-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
    red: "bg-red-50 text-red-700 ring-red-100",
    dark: "bg-slate-950 text-white ring-slate-800",
    purple: "bg-violet-50 text-violet-700 ring-violet-100",
  };

  return (
    <span
      className={classNames(
        "inline-flex items-center rounded-md px-2 py-0.5 text-[0.7rem] font-bold ring-1",
        styles[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
