import { UserEntity } from './user.entity';
import { ClientProfileEntity } from './client-profile.entity';
import { MemberProfileEntity } from './member-profile.entity';
import { LedgerEntryEntity } from './ledger-entry.entity';
import { BankFeedEntity } from './bank-feed.entity';
import { InvoiceEntity } from './invoice.entity';
import { AiInsightEntity } from './ai-insight.entity';
import { AlertRuleEntity } from './alert-rule.entity';
import { WaitingListEntity } from './waiting-list.entity';
import { PortfolioItemEntity } from './portfolio-item.entity';

export * from './user.entity';
export * from './client-profile.entity';
export * from './member-profile.entity';
export * from './ledger-entry.entity';
export * from './bank-feed.entity';
export * from './invoice.entity';
export * from './ai-insight.entity';
export * from './alert-rule.entity';
export * from './waiting-list.entity';
export * from './portfolio-item.entity';

export const ALL_ENTITIES = [
  UserEntity,
  ClientProfileEntity,
  MemberProfileEntity,
  LedgerEntryEntity,
  BankFeedEntity,
  InvoiceEntity,
  AiInsightEntity,
  AlertRuleEntity,
  WaitingListEntity,
  PortfolioItemEntity,
];
