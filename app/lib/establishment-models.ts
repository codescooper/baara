// Activity is persisted in existing snapshots and backup files.
export const electronicsActivity = "Vente et réparation électronique";

export function isElectronicsWorkshop(activity: unknown) {
  return activity === electronicsActivity;
}

export const existingActivities = ["Commerce", "Restauration", "Services", "Artisanat", "Agriculture", "Éducation"] as const;
