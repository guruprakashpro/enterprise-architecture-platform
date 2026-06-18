import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Capabilities, Role } from '@platform/shared';

export const CAPABILITY_KEY = 'required_capability';
export type Capability = keyof Capabilities;

/** Declare which capability a route requires, e.g. @RequireCapability('create'). */
export const RequireCapability = (cap: Capability) => SetMetadata(CAPABILITY_KEY, cap);

/** What each role is allowed to do, independent of the UI. */
export const ROLE_CAPABILITIES: Record<Role, Capability[]> = {
  admin: ['read', 'create', 'update', 'delete', 'execute'],
  editor: ['read', 'create', 'update', 'execute'],
  viewer: ['read'],
};

/**
 * Coarse role-based guard. The role is taken from the `x-role` header (a real
 * deployment would derive it from a verified JWT). Combined with the Data
 * Gateway's per-source capability checks, this gives defense in depth.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Capability | undefined>(CAPABILITY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;

    const req = context.switchToHttp().getRequest();
    const role = (req.headers['x-role'] as Role) || 'viewer';
    const allowed = ROLE_CAPABILITIES[role] ?? ROLE_CAPABILITIES.viewer;
    if (!allowed.includes(required)) {
      throw new ForbiddenException(`Role '${role}' is not permitted to '${required}'.`);
    }
    req.role = role;
    return true;
  }
}
