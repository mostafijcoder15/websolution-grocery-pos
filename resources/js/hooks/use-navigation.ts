import { usePage } from '@inertiajs/react';
import { useMemo } from 'react';
import {
    navigationGroups,
    type RoleSlug,
    type SidebarNavGroup,
    type SidebarNavItem,
} from '@/config/navigation';
import type { Auth } from '@/types';

type RoleLike = string | { slug?: string; name?: string };

function normalizeSlugs(value: unknown): string[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return (value as RoleLike[])
        .map((role) =>
            typeof role === 'string' ? role : (role?.slug ?? role?.name ?? ''),
        )
        .map((slug) => slug.toLowerCase())
        .filter(Boolean);
}

/**
 * Resolve the current user's role slugs from shared Inertia props.
 *
 * Supports `auth.roles` (string[] or { slug, name }[]), `auth.user.roles`
 * and a singular `auth.user.role`. Returns an empty array when the backend
 * does not share roles yet — callers treat that as "show everything" so
 * nothing breaks before roles are wired up.
 */
export function getUserRoleSlugs(auth: Auth | undefined): string[] {
    if (!auth) {
        return [];
    }

    const fromAuth = normalizeSlugs((auth as Record<string, unknown>).roles);
    if (fromAuth.length > 0) {
        return fromAuth;
    }

    const user = auth.user as Record<string, unknown> | undefined;
    if (!user) {
        return [];
    }

    const fromUser = normalizeSlugs(user.roles);
    if (fromUser.length > 0) {
        return fromUser;
    }

    if (typeof user.role === 'string' && user.role.length > 0) {
        return [user.role.toLowerCase()];
    }

    return [];
}

export function getUserRoleLabel(auth: Auth | undefined): string | null {
    const slugs = getUserRoleSlugs(auth);

    if (slugs.length === 0) {
        return null;
    }

    return slugs
        .map((slug) => slug.charAt(0).toUpperCase() + slug.slice(1))
        .join(', ');
}

/**
 * Permission slugs granted to the current user inside their company.
 *
 * An empty list with `hasUserPermissions() === false` means the backend has
 * not shared permissions yet, so callers fall back to role-based filtering.
 */
export function getUserPermissionSlugs(auth: Auth | undefined): string[] {
    if (!auth || !Array.isArray(auth.permissions)) {
        return [];
    }

    return auth.permissions
        .map((permission) => permission.toLowerCase())
        .filter(Boolean);
}

export function hasUserPermissions(auth: Auth | undefined): boolean {
    return Array.isArray(auth?.permissions);
}

function isItemVisible(
    item: SidebarNavItem,
    roleSlugs: string[],
    permissionSlugs: string[],
    permissionsKnown: boolean,
): boolean {
    if (item.permission && permissionsKnown) {
        return permissionSlugs.includes(item.permission.toLowerCase());
    }

    if (roleSlugs.length === 0) {
        return true;
    }

    if (!item.roles || item.roles.length === 0) {
        return true;
    }

    return item.roles.some((role: RoleSlug) => roleSlugs.includes(role));
}

/**
 * Navigation groups filtered by the current user's permissions.
 *
 * A menu entry is hidden when the signed-in user does not hold its
 * permission inside their own company. Roles remain the fallback for
 * entries without a permission grant (for example the planned modules).
 * Groups with no visible items are dropped entirely.
 */
export function useNavigation(): SidebarNavGroup[] {
    const { auth } = usePage().props;

    return useMemo(() => {
        const roleSlugs = getUserRoleSlugs(auth);
        const permissionSlugs = getUserPermissionSlugs(auth);
        const permissionsKnown = hasUserPermissions(auth);

        return navigationGroups
            .map((group) => ({
                ...group,
                items: group.items
                    .map((item) =>
                        item.items && item.items.length > 0
                            ? {
                                  ...item,
                                  items: item.items.filter((child) =>
                                      isItemVisible(
                                          child,
                                          roleSlugs,
                                          permissionSlugs,
                                          permissionsKnown,
                                      ),
                                  ),
                              }
                            : item,
                    )
                    .filter((item) => {
                        if (item.items && item.items.length > 0) {
                            // Parent with children: show only if at least one child is visible
                            return item.items.length > 0;
                        }
                        if (item.items) {
                            // Parent whose children were all filtered out
                            return false;
                        }
                        return isItemVisible(
                            item,
                            roleSlugs,
                            permissionSlugs,
                            permissionsKnown,
                        );
                    }),
            }))
            .filter((group) => group.items.length > 0);
    }, [auth]);
}
