import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchUserById, fetchUsers } from './api'
import type { User, UserRole } from './types'

export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: fetchUsers,
  })
}

export function useUser(id: string | undefined) {
  return useQuery({
    queryKey: ['users', id],
    queryFn: () => fetchUserById(id as string),
    enabled: Boolean(id),
  })
}

export function useUsersByRole(role: UserRole) {
  const select = useCallback(
    (users: User[]) => users.filter((user) => user.roles.includes(role)),
    [role],
  )

  return useQuery({
    queryKey: ['users'],
    queryFn: fetchUsers,
    select,
  })
}
