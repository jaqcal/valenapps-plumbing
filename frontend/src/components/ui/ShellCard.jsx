import { classNames } from "./classNames";

export default function ShellCard({ children, className = "" }) {
  return (
    <div
      className={classNames(
        "min-w-0 rounded-xl border border-slate-200/80 bg-white",
        className,
      )}
    >
      {children}
    </div>
  );
}
