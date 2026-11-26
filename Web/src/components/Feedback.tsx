import type { ReactNode } from "react";
import { CheckIcon, WarningIcon } from "./Icons";

export function Feedback({
  tone,
  children,
}: {
  tone: "error" | "success" | "info";
  children: ReactNode;
}) {
  return (
    <div
      className={`feedback feedback-${tone}`}
      role={tone === "error" ? "alert" : "status"}
    >
      <span className="feedback-icon">
        {tone === "error" ? <WarningIcon /> : <CheckIcon />}
      </span>
      <div>{children}</div>
    </div>
  );
}
