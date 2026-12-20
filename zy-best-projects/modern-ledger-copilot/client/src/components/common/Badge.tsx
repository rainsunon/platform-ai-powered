import React from 'react';
import { TransactionStatus, AccountCategory, UserRole } from '../../types';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'cleared' | 'pending' | 'disputed' | 'reconciled' | 'admin' | 'accountant' | 'viewer' | 'ai' | 'neutral' | 'category';
  className?: string;
  icon?: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'neutral', className = '', icon }) => {
  let styleClasses = 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]';

  switch (variant) {
    case 'cleared':
    case 'reconciled':
      styleClasses = 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]';
      break;
    case 'pending':
      styleClasses = 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]';
      break;
    case 'disputed':
      styleClasses = 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]';
      break;
    case 'admin':
      styleClasses = 'bg-[#0F172A] text-white border-[#0F172A]';
      break;
    case 'accountant':
      styleClasses = 'bg-[#E2E8F0] text-[#1E293B] border-[#CBD5E1] font-medium';
      break;
    case 'viewer':
      styleClasses = 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]';
      break;
    case 'ai':
      styleClasses = 'bg-[#EEF2FF] text-[#4F46E5] border-[#C7D2FE] font-medium';
      break;
    case 'category':
      styleClasses = 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1]';
      break;
    default:
      styleClasses = 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs border tracking-[0.02em] font-medium select-none ${styleClasses} ${className}`}
    >
      {icon && <span className="flex-shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};

export const StatusBadge: React.FC<{ status: TransactionStatus | string }> = ({ status }) => {
  const norm = status.toUpperCase();
  if (norm === 'CLEARED' || norm === 'PAID') {
    return (
      <Badge variant="cleared">
        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] mr-0.5" />
        {status}
      </Badge>
    );
  }
  if (norm === 'PENDING') {
    return (
      <Badge variant="pending">
        <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] mr-0.5" />
        {status}
      </Badge>
    );
  }
  if (norm === 'DISPUTED' || norm === 'OVERDUE') {
    return (
      <Badge variant="disputed">
        <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444] mr-0.5" />
        {status}
      </Badge>
    );
  }
  if (norm === 'RECONCILED' || norm === 'MATCHED' || norm === 'AUTO_RESOLVED') {
    return (
      <Badge variant="reconciled">
        <span className="w-1.5 h-1.5 rounded-full bg-[#059669] mr-0.5" />
        {status}
      </Badge>
    );
  }
  return <Badge variant="neutral">{status}</Badge>;
};
