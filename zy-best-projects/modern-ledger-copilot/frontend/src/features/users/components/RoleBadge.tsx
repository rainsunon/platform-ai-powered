import { Briefcase, ShieldCheck, UserRound } from 'lucide-react'
import type { UserRole } from '../types'

const ROLE_META: Record<UserRole, { label: string; className: string; Icon: typeof ShieldCheck }> = {
  ADMIN: {
    label: 'Admin',
    className: 'bg-rose-50 text-rose-700 ring-rose-200',
    Icon: ShieldCheck,
  },
  MEMBER: {
    label: 'Member',
    className: 'bg-sky-50 text-sky-700 ring-sky-200',
    Icon: UserRound,
  },
  CLIENT: {
    label: 'Client',
    className: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    Icon: Briefcase,
  },
}

interface RoleBadgeProps {
  role: UserRole
}

export function RoleBadge({ role }: RoleBadgeProps) {
  const { label, className, Icon } = ROLE_META[role]

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${className}`}
    >
      <Icon className="size-3" aria-hidden="true" />
      {label}
    </span>
  )
}
