import { useState } from 'react'
import { AlertCircle, Loader2, Users } from 'lucide-react'
import { useUsers } from '../hooks'
import { USER_ROLES } from '../types'
import type { UserRole } from '../types'
import { UserCard } from './UserCard'

type RoleFilter = UserRole | 'ALL'

const FILTERS: readonly RoleFilter[] = ['ALL', ...USER_ROLES] as const

export function UserList() {
  const [filter, setFilter] = useState<RoleFilter>('ALL')
  const { data: users, isPending, isError } = useUsers()

  if (isPending) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-slate-500">
        <Loader2 className="size-5 animate-spin" aria-hidden="true" />
        Loading users…
      </div>
    )
  }

  if (isError) {
    return (
      <div role="alert" className="flex items-center justify-center gap-2 py-12 text-rose-600">
        <AlertCircle className="size-5 shrink-0" aria-hidden="true" />
        Failed to load users. Please try again later.
      </div>
    )
  }

  const filtered = filter === 'ALL' ? users : users.filter((user) => user.roles.includes(filter))

  return (
    <section aria-label="Users" className="mx-auto w-full max-w-3xl space-y-4 p-4">
      <div role="tablist" aria-label="Filter by role" className="flex flex-wrap gap-2">
        {FILTERS.map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={filter === option}
            onClick={() => setFilter(option)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              filter === option
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {option === 'ALL' ? 'All' : option.charAt(0) + option.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-slate-500">
          <Users className="size-8" aria-hidden="true" />
          <p>No users found{filter === 'ALL' ? '' : ` with role ${filter.toLowerCase()}`}.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((user) => (
            <li key={user.id}>
              <UserCard user={user} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
