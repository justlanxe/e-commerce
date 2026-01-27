import { useState } from "react";
import {
  LayoutDashboard,
  Package,
  Users,
  Settings,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Warehouse,
  Package2,
} from "lucide-react";
import { cn } from "../../lib/utils";

interface SidebarProps {
  activeSection: string;
  onSectionChange: (section: string) => void;
}

const menuItems = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "products", label: "Products", icon: Package },
  { id: "users", label: "Users", icon: Users },
  { id: "warehouses", label: "Warehouses", icon: Warehouse },
  { id: "settings", label: "Settings", icon: Settings },
];

export function AdminSidebar({ activeSection, onSectionChange }: SidebarProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  return (
    <>
      {/* Mobile Menu Button */}
      <button
        onClick={() => setIsMobileOpen(true)}
        className="lg:hidden fixed top-4 left-4 z-40 p-2.5 bg-card/95 backdrop-blur-md border border-border rounded-lg shadow-lg hover:shadow-xl transition-all duration-200 hover:scale-105"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 backdrop-blur-sm z-40 transition-opacity"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed top-0 left-0 h-full bg-card/95 backdrop-blur-md border-r border-border/50 shadow-xl transition-all duration-300",
          "lg:relative lg:shadow-none",
          isCollapsed ? "w-20" : "w-64",
          isMobileOpen
            ? "translate-x-0 z-50"
            : "-translate-x-full lg:translate-x-0 lg:z-auto",
        )}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
            {!isCollapsed && (
              <div className="flex items-center gap-4">
                <div className="size-10 bg-gradient-to-br from-primary to-primary/70 rounded-xl flex items-center justify-center shadow-lg">
                  <span className="text-primary-foreground font-bold text-lg">
                    K
                  </span>
                </div>
                <div>
                  <h2 className="font-bold text-foreground text-lg">
                    KST Admin
                  </h2>
                  <p className="text-xs text-muted-foreground font-medium">
                    Management Portal
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2">
              {/* Mobile Close Button */}
              <button
                onClick={() => setIsMobileOpen(false)}
                className="lg:hidden p-2 hover:bg-muted/80 rounded-xl transition-all duration-200 hover:scale-105"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Desktop Collapse Button */}
              <button
                onClick={() => setIsCollapsed(!isCollapsed)}
                className="hidden lg:block p-2 hover:bg-muted/80 rounded-xl transition-all duration-200 hover:scale-105"
              >
                {isCollapsed ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 p-4">
            <ul className="space-y-2">
              {menuItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;

                return (
                  <li key={item.id}>
                    <button
                      onClick={() => {
                        onSectionChange(item.id);
                        setIsMobileOpen(false);
                      }}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        isCollapsed && "justify-center px-2",
                      )}
                    >
                      <Icon
                        className={cn(
                          "flex-shrink-0",
                          isCollapsed ? "w-5 h-5" : "w-4 h-4",
                        )}
                      />
                      {!isCollapsed && (
                        <span className="font-medium">{item.label}</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </aside>
    </>
  );
}
