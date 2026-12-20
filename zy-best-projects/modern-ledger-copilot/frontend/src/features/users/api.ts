import { apiClient } from '../../api/client'
import { parseRoles } from './types'
import type { User } from './types'

interface UserAddressDto {
  street: string | null
  city: string | null
  state: string | null
  postalCode: string | null
  country: string | null
}

interface UserDto {
  id: string
  username: string
  displayName: string | null
  email: string | null
  mobileNumber: string | null
  address: UserAddressDto | null
  /** Comma separated: ADMIN,MEMBER,CLIENT */
  roles: string
  clientId: string | null
  createdAt: string
}

function toUser(dto: UserDto): User {
  return {
    id: dto.id,
    username: dto.username,
    displayName: dto.displayName,
    email: dto.email,
    mobileNumber: dto.mobileNumber,
    address: dto.address
      ? {
          street: dto.address.street,
          city: dto.address.city,
          state: dto.address.state,
          postalCode: dto.address.postalCode,
          country: dto.address.country,
        }
      : null,
    roles: parseRoles(dto.roles),
    clientId: dto.clientId,
    createdAt: dto.createdAt,
  }
}

export async function fetchUsers(): Promise<User[]> {
  const { data } = await apiClient.get<UserDto[]>('/users')
  return data.map(toUser)
}

export async function fetchUserById(id: string): Promise<User> {
  const { data } = await apiClient.get<UserDto>(`/users/${id}`)
  return toUser(data)
}
