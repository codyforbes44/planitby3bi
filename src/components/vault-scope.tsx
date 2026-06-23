import { createContext, useContext, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

export type VaultScope = "main" | "vault";

const Ctx = createContext<VaultScope>("main");

export function VaultScopeProvider({ scope, children }: { scope: VaultScope; children: ReactNode }) {
  return <Ctx.Provider value={scope}>{children}</Ctx.Provider>;
}

export function useVaultScope(): VaultScope {
  return useContext(Ctx);
}

/** True when items created here should default to private. */
export function useDefaultPrivate(): boolean {
  return useVaultScope() === "vault";
}

/** Inline toggle for entry/edit forms. */
export function VaultToggle({
  value, onChange, idSuffix,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  idSuffix?: string;
}) {
  const id = `vault-toggle-${idSuffix ?? "x"}`;
  return (
    <div className="flex items-center justify-between rounded-md border border-border/60 bg-muted/30 px-3 py-2">
      <Label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm font-normal">
        <Lock className="h-3.5 w-3.5 text-primary" />
        <span>
          Save to Vault
          <span className="ml-1 text-xs text-muted-foreground">(private — hidden from Today, totals, export)</span>
        </span>
      </Label>
      <Switch id={id} checked={value} onCheckedChange={onChange} />
    </div>
  );
}