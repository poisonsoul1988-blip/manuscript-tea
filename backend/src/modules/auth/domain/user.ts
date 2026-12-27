import type { UserDto, UserRole } from '@manuscript/contracts'

export type AuthUserRecord = {
  id: string
  email: string
  nickname: string | null
  telegram: string | null
  passwordHash: string | null
  displayName: string | null
  role: UserRole
  createdAt: Date
}

export type AuthenticatedPrincipal = UserDto & {
  sessionId: string
}

export function toBaseUserDto(user: AuthUserRecord): UserDto {
  return {
    id: user.id,
    email: user.email,
    nickname: user.nickname,
    telegram: user.telegram,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  }
}

export function userDtoFromPrincipal(principal: AuthenticatedPrincipal): UserDto {
  const { sessionId: _sessionId, ...user } = principal
  return user
}
