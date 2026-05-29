import { useEffect, useRef, useState } from "react";
import { classNames } from "./classNames";

export default function ResizableSplit({
  storageKey,
  defaultLeft = 60,
  minLeft = 35,
  maxLeft = 75,
  left,
  right,
  className = "",
}) {
  const containerRef = useRef(null);
  const [isWide, setIsWide] = useState(() =>
    typeof window === "undefined" ? true : window.matchMedia("(min-width: 1280px)").matches,
  );
  const [leftWidth, setLeftWidth] = useState(() => {
    if (typeof window === "undefined") return defaultLeft;
    const stored = Number(window.localStorage.getItem(storageKey));
    return Number.isFinite(stored)
      ? Math.min(maxLeft, Math.max(minLeft, stored))
      : defaultLeft;
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const media = window.matchMedia("(min-width: 1280px)");
    const update = () => setIsWide(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(storageKey, String(Math.round(leftWidth * 10) / 10));
    }
  }, [leftWidth, storageKey]);

  const updateFromClientX = (clientX) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect?.width) return;
    const next = ((clientX - rect.left) / rect.width) * 100;
    setLeftWidth(Math.min(maxLeft, Math.max(minLeft, next)));
  };

  const startDrag = (event) => {
    if (!isWide) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    const move = (moveEvent) => updateFromClientX(moveEvent.clientX);
    const stop = () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  };

  const adjustWithKeyboard = (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") setLeftWidth(minLeft);
    if (event.key === "End") setLeftWidth(maxLeft);
    if (event.key === "ArrowLeft") setLeftWidth((current) => Math.max(minLeft, current - 2));
    if (event.key === "ArrowRight") setLeftWidth((current) => Math.min(maxLeft, current + 2));
  };

  return (
    <div
      ref={containerRef}
      className={classNames("grid min-w-0 items-stretch gap-5", className)}
      style={{
        gridTemplateColumns: isWide
          ? `minmax(0, ${leftWidth}fr) 14px minmax(0, ${100 - leftWidth}fr)`
          : "minmax(0, 1fr)",
      }}
    >
      <div className="min-w-0">{left}</div>
      {isWide && (
        <button
          type="button"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize panels"
          aria-valuemin={minLeft}
          aria-valuemax={maxLeft}
          aria-valuenow={Math.round(leftWidth)}
          onPointerDown={startDrag}
          onKeyDown={adjustWithKeyboard}
          className="group relative flex cursor-col-resize items-stretch justify-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-blue-100"
          title="Drag to resize panels"
        >
          <span className="my-2 w-1 rounded-full bg-slate-200 transition group-hover:bg-blue-300 group-focus-visible:bg-blue-400" />
          <span className="pointer-events-none absolute top-1/2 grid h-10 w-5 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white shadow-sm">
            <span className="h-5 w-0.5 rounded-full bg-slate-300" />
          </span>
        </button>
      )}
      <div className="min-w-0">{right}</div>
    </div>
  );
}
