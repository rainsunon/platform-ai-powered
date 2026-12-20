/** Keys of the members.rights JSONB document (parity with the Java POJO). */
export const RIGHT_KEYS = [
  'canEditPortfolio',
  'canAddPortfolioItems',
  'canDeletePortfolioItems',
  'canRebalancePortfolio',
  'canManageAssetStatus',
  'canInspectJsonbMetadata',
  'canManageInvoices',
  'canReconcileFeeds',
  'canViewPostgresLab',
] as const;

export type RightKey = (typeof RIGHT_KEYS)[number];
export type RightsMap = Record<string, boolean>;

export function allGrantedRights(): RightsMap {
  return Object.fromEntries(RIGHT_KEYS.map((k) => [k, true]));
}

export function rightsWith(...granted: RightKey[]): RightsMap {
  return Object.fromEntries(RIGHT_KEYS.map((k) => [k, granted.includes(k)]));
}

export const RIGHT_CHECKS: Record<string, RightsMap> = {
  PORTFOLIO_MANAGER: rightsWith(
    'canEditPortfolio',
    'canAddPortfolioItems',
    'canDeletePortfolioItems',
    'canRebalancePortfolio',
    'canManageAssetStatus',
  ),
  TRADING_SPECIALIST: rightsWith(
    'canEditPortfolio',
    'canAddPortfolioItems',
    'canRebalancePortfolio',
    'canManageAssetStatus',
  ),
  OPERATIONS_ANALYST: rightsWith(
    'canInspectJsonbMetadata',
    'canManageInvoices',
    'canReconcileFeeds',
    'canViewPostgresLab',
  ),
  RESTRICTED: {},
};
