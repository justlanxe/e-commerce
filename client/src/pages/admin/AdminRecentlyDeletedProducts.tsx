import { useEffect, useMemo, useState } from "react";
import { ArchiveRestore, Clock3, RotateCcw, Trash2 } from "lucide-react";
import { useToast } from "../../context/ToastContext";
import type { RecentlyDeletedProductEntry } from "../../types/admin";

interface AdminRecentlyDeletedProductsProps {
  recentlyDeletedProducts: RecentlyDeletedProductEntry[];
  onRestoreProduct: (productId: string) => Promise<void>;
  onPermanentlyDeleteProduct: (productId: string) => Promise<void>;
}

const formatMoney = (value: number) =>
  `P${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatCountdown = (purgeAt: string, nowMs: number) => {
  const diffMs = new Date(purgeAt).getTime() - nowMs;

  if (diffMs <= 0) {
    return "Deleting now";
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${days}d ${hours}h ${minutes}m ${seconds}s`;
};

export default function AdminRecentlyDeletedProducts({
  recentlyDeletedProducts,
  onRestoreProduct,
  onPermanentlyDeleteProduct,
}: AdminRecentlyDeletedProductsProps) {
  const [nowMs, setNowMs] = useState(Date.now());
  const [busyAction, setBusyAction] = useState<{
    productId: string;
    type: "restore" | "delete";
  } | null>(null);
  const { addToast } = useToast();

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  const orderedEntries = useMemo(
    () =>
      [...recentlyDeletedProducts].sort(
        (a, b) => new Date(a.purgeAt).getTime() - new Date(b.purgeAt).getTime(),
      ),
    [recentlyDeletedProducts],
  );

  const handleRestore = async (productId: string, name: string) => {
    try {
      setBusyAction({ productId, type: "restore" });
      await onRestoreProduct(productId);
      addToast(`Restored "${name}" successfully.`, "success");
    } catch (error) {
      console.error("Failed to restore product:", error);
      addToast("Failed to restore product. Please try again.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handlePermanentDelete = async (productId: string, name: string) => {
    try {
      setBusyAction({ productId, type: "delete" });
      await onPermanentlyDeleteProduct(productId);
      addToast(`Permanently deleted "${name}".`, "success");
    } catch (error) {
      console.error("Failed to permanently delete product:", error);
      addToast("Failed to permanently delete product. Please try again.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
          <ArchiveRestore className="w-7 h-7 text-primary" />
          Recently Deleted
        </h1>
        <p className="text-muted-foreground mt-1">
          Deleted products are kept for 30 days. You can restore them before auto-delete.
        </p>
      </div>

      <section className="bg-card/95 backdrop-blur-md rounded-2xl border border-border/50 shadow-xl overflow-hidden">
        <div className="p-8 border-b border-border/50 bg-gradient-to-r from-primary/5 to-transparent">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-foreground flex items-center gap-3">
              <ArchiveRestore className="w-6 h-6 text-primary" />
              Recently Deleted Management
            </h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Restore deleted products or permanently remove them before auto-delete.
            </p>
          </div>
        </div>

        {orderedEntries.length === 0 ? (
          <div className="p-10 text-center">
            <ArchiveRestore className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-foreground font-semibold mb-1">No recently deleted products</p>
            <p className="text-sm text-muted-foreground">
              Deleted products will appear here with a 30-day restore window.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted/40 border-b border-border/60">
                <tr>
                  <th className="text-left p-4 text-sm font-semibold text-muted-foreground">
                    Product
                  </th>
                  <th className="text-left p-4 text-sm font-semibold text-muted-foreground">
                    Category
                  </th>
                  <th className="text-left p-4 text-sm font-semibold text-muted-foreground">
                    Price
                  </th>
                  <th className="text-left p-4 text-sm font-semibold text-muted-foreground">
                    Deleted At
                  </th>
                  <th className="text-left p-4 text-sm font-semibold text-muted-foreground">
                    Auto Delete In
                  </th>
                  <th className="text-left p-4 text-sm font-semibold text-muted-foreground">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {orderedEntries.map((entry) => {
                  const product = entry.product;
                  const isRestoring =
                    busyAction?.productId === product.id && busyAction.type === "restore";
                  const isDeleting =
                    busyAction?.productId === product.id && busyAction.type === "delete";

                  return (
                    <tr key={product.id} className="hover:bg-muted/20 transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          <div className="size-10 rounded-lg bg-muted overflow-hidden flex items-center justify-center">
                            {product.image ? (
                              <img
                                src={product.image}
                                alt={product.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-xs text-muted-foreground">No image</span>
                            )}
                          </div>
                          <div>
                            <p className="font-medium text-foreground">{product.name}</p>
                            <p className="text-xs text-muted-foreground">SKU: {product.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-sm text-foreground">{product.category}</td>
                      <td className="p-4 text-sm font-medium text-foreground">
                        {formatMoney(product.price)}
                      </td>
                      <td className="p-4 text-sm text-muted-foreground">
                        {new Date(entry.deletedAt).toLocaleString()}
                      </td>
                      <td className="p-4">
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-100/70 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 px-2.5 py-1 text-xs font-semibold">
                          <Clock3 className="w-3.5 h-3.5" />
                          {formatCountdown(entry.purgeAt, nowMs)}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => void handleRestore(product.id, product.name)}
                            disabled={Boolean(busyAction)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-sm font-medium text-foreground hover:bg-muted transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {isRestoring ? "Restoring..." : "Restore"}
                          </button>
                          <button
                            onClick={() => void handlePermanentDelete(product.id, product.name)}
                            disabled={Boolean(busyAction)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {isDeleting ? "Deleting..." : "Delete now"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        )}
      </section>
    </div>
  );
}
