import { memo } from 'react'
import { format } from 'date-fns'
import { Mail, MapPin, Phone } from 'lucide-react'
import { formatAddress, getDisplayName } from '../types'
import type { User } from '../types'
import { RoleBadge } from './RoleBadge'

function getInitials(user: Pick<User, 'username' | 'displayName'>): string {
  const name = getDisplayName(user)
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0]?.toUpperCase() ?? '')
    .join('')
}

interface UserCardProps {
  user: User
}

export const UserCard = memo(function UserCard({ user }: UserCardProps) {
  const address = formatAddress(user.address)

  return (
    <article className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <span
        className="flex size-12 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600"
        aria-hidden="true"
      >
        {getInitials(user)}
      </span>

      <div className="min-w-0 flex-1">
        <h3 className="truncate font-semibold text-slate-900">{getDisplayName(user)}</h3>
        <p className="truncate text-sm text-slate-500">@{user.username}</p>
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-500">
          {user.email && (
            <li className="flex min-w-0 items-center gap-1">
              <Mail className="size-3 shrink-0" aria-hidden="true" />
              <a href={`mailto:${user.email}`} className="truncate hover:text-slate-700 hover:underline">
                {user.email}
              </a>
            </li>
          )}
          {user.mobileNumber && (
            <li className="flex min-w-0 items-center gap-1">
              <Phone className="size-3 shrink-0" aria-hidden="true" />
              <a href={`tel:${user.mobileNumber}`} className="truncate hover:text-slate-700 hover:underline">
                {user.mobileNumber}
              </a>
            </li>
          )}
          {address && (
            <li className="flex min-w-0 items-center gap-1">
              <MapPin className="size-3 shrink-0" aria-hidden="true" />
              <span className="truncate">{address}</span>
            </li>
          )}
        </ul>
      </div>

      <div className="flex flex-col items-end gap-1.5">
        <ul className="flex flex-wrap justify-end gap-1.5" aria-label="Roles">
          {user.roles.map((role) => (
            <li key={role}>
              <RoleBadge role={role} />
            </li>
          ))}
        </ul>
        <p className="text-xs text-slate-400">Joined {format(new Date(user.createdAt), 'MMM d, yyyy')}</p>
      </div>
    </article>
  )
})
