import type { ReactNode } from "react";
import AppearanceToggle from "./AppearanceToggle";

export default function WorkspaceSidebar({
  children,
}: {
  children?: ReactNode;
}) {
  return (
    <aside className="role-sidebar" aria-label="侧边栏">
      <div className="role-sidebar-heading">
        <span>外观</span>
        <AppearanceToggle />
      </div>
      {children}
    </aside>
  );
}
