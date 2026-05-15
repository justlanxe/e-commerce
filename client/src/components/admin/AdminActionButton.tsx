import type { LucideIcon } from "lucide-react";
import {
  Eye,
  Edit,
  Trash2,
  Download,
  RotateCcw,
  Settings2,
  Check,
  X,
  ToggleLeft,
  ToggleRight,
  KeyRound,
} from "lucide-react";

/**
 * Predefined action variants with default icon, color scheme, and title.
 *
 * Covers every action pattern used across admin tables / cards:
 *   view, edit, delete, download, restore, manage, approve, reject,
 *   deactivate, activate
 */
type ActionVariant =
  | "view"
  | "edit"
  | "delete"
  | "download"
  | "restore"
  | "manage"
  | "approve"
  | "reject"
  | "deactivate"
  | "activate"
  | "reset-password";

interface VariantConfig {
  Icon: LucideIcon;
  title: string;
  /** Tailwind color token used for icon, hover-bg, etc. */
  color: string;
  hoverBg: string;
  darkHoverBg: string;
  iconColor: string;
  iconHoverColor: string;
  /** Optional: border/bg classes for labeled-pill mode */
  labeledBorder?: string;
  labeledText?: string;
  labeledHoverBg?: string;
}

const VARIANT_MAP: Record<ActionVariant, VariantConfig> = {
  view: {
    Icon: Eye,
    title: "View",
    color: "blue",
    hoverBg: "hover:bg-blue-50",
    darkHoverBg: "dark:hover:bg-blue-900/20",
    iconColor: "text-blue-600",
    iconHoverColor: "group-hover:text-blue-700",
  },
  edit: {
    Icon: Edit,
    title: "Edit",
    color: "amber",
    hoverBg: "hover:bg-amber-50",
    darkHoverBg: "dark:hover:bg-amber-900/20",
    iconColor: "text-amber-600",
    iconHoverColor: "group-hover:text-amber-700",
  },
  delete: {
    Icon: Trash2,
    title: "Delete",
    color: "red",
    hoverBg: "hover:bg-red-50",
    darkHoverBg: "dark:hover:bg-red-900/20",
    iconColor: "text-red-500",
    iconHoverColor: "group-hover:text-red-600",
    labeledBorder: "border-red-200 dark:border-red-900/40",
    labeledText: "text-red-700 dark:text-red-300",
    labeledHoverBg: "hover:bg-red-50 dark:hover:bg-red-900/20",
  },
  download: {
    Icon: Download,
    title: "Download",
    color: "emerald",
    hoverBg: "hover:bg-emerald-50",
    darkHoverBg: "dark:hover:bg-emerald-900/20",
    iconColor: "text-emerald-600",
    iconHoverColor: "group-hover:text-emerald-700",
  },
  restore: {
    Icon: RotateCcw,
    title: "Restore",
    color: "blue",
    hoverBg: "hover:bg-blue-50",
    darkHoverBg: "dark:hover:bg-blue-900/20",
    iconColor: "text-blue-600",
    iconHoverColor: "group-hover:text-blue-700",
  },
  manage: {
    Icon: Settings2,
    title: "Manage",
    color: "purple",
    hoverBg: "hover:bg-purple-50",
    darkHoverBg: "dark:hover:bg-purple-900/20",
    iconColor: "text-purple-600",
    iconHoverColor: "group-hover:text-purple-700",
  },
  approve: {
    Icon: Check,
    title: "Approve",
    color: "green",
    hoverBg: "hover:bg-green-50",
    darkHoverBg: "dark:hover:bg-green-900/20",
    iconColor: "text-green-600",
    iconHoverColor: "group-hover:text-green-700",
  },
  reject: {
    Icon: X,
    title: "Reject",
    color: "yellow",
    hoverBg: "hover:bg-yellow-50",
    darkHoverBg: "dark:hover:bg-yellow-900/20",
    iconColor: "text-yellow-600",
    iconHoverColor: "group-hover:text-yellow-700",
  },
  deactivate: {
    Icon: ToggleRight,
    title: "Deactivate",
    color: "green",
    hoverBg: "hover:bg-muted",
    darkHoverBg: "",
    iconColor: "text-green-600",
    iconHoverColor: "",
  },
  activate: {
    Icon: ToggleLeft,
    title: "Activate",
    color: "amber",
    hoverBg: "hover:bg-muted",
    darkHoverBg: "",
    iconColor: "text-amber-600",
    iconHoverColor: "",
  },
  "reset-password": {
    Icon: KeyRound,
    title: "Reset Password",
    color: "orange",
    hoverBg: "hover:bg-orange-50",
    darkHoverBg: "dark:hover:bg-orange-900/20",
    iconColor: "text-orange-600",
    iconHoverColor: "group-hover:text-orange-700",
  },
};

interface AdminActionButtonProps {
  /** Predefined variant that controls icon, color & default title. */
  variant: ActionVariant;
  onClick: () => void;
  /** Override the default title / tooltip text. */
  title?: string;
  /** When provided the button renders as a bordered pill with a text label. */
  label?: string;
  disabled?: boolean;
  /** Adds the spin animation to the icon (useful for async delete / restore). */
  loading?: boolean;
  /** Extra classes merged onto the outer <button>. */
  className?: string;
  /** Accessibility label (falls back to title). */
  ariaLabel?: string;
  /** Icon size override — default "w-4 h-4". */
  iconSize?: string;
}

export default function AdminActionButton({
  variant,
  onClick,
  title: titleProp,
  label,
  disabled = false,
  loading = false,
  className = "",
  ariaLabel,
  iconSize = "w-4 h-4",
}: AdminActionButtonProps) {
  const config = VARIANT_MAP[variant];
  const { Icon } = config;
  const resolvedTitle = titleProp ?? config.title;

  // ---------- labeled pill mode ----------
  if (label) {
    const borderCls =
      config.labeledBorder ?? "border-input";
    const textCls =
      config.labeledText ?? "";
    const hoverBgCls =
      config.labeledHoverBg ?? "hover:bg-muted";

    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={resolvedTitle}
        aria-label={ariaLabel ?? resolvedTitle}
        className={[
          "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition",
          borderCls,
          textCls,
          hoverBgCls,
          disabled ? "opacity-50 cursor-not-allowed" : "",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <Icon
          className={[
            "h-3.5 w-3.5",
            config.iconColor,
            loading ? "animate-spin" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        />
        {label}
      </button>
    );
  }

  // ---------- icon-only mode (default) ----------
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={resolvedTitle}
      aria-label={ariaLabel ?? resolvedTitle}
      className={[
        "p-2 rounded-lg transition-all duration-200 hover:scale-105 group",
        config.hoverBg,
        config.darkHoverBg,
        disabled
          ? "opacity-50 cursor-not-allowed !scale-100 hover:!scale-100"
          : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Icon
        className={[
          iconSize,
          config.iconColor,
          config.iconHoverColor,
          loading ? "animate-spin" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      />
    </button>
  );
}

export type { ActionVariant, AdminActionButtonProps };
