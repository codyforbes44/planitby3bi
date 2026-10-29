/** Automated audit entries intentionally have no user actor. */
export function auditActorLabel(actor: string | null, email: string | null, abbreviated = true): string {
  if (email) return email;
  if (!actor) return "System";
  return abbreviated ? actor.slice(0, 8) : actor;
}