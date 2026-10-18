<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Route-level permission gate, e.g. `permission:roles.view`.
 *
 * Platform users and company admins always pass (consistent with the
 * existing slug-based policies); everyone else needs the explicit
 * granular grant. Policies still enforce row-level scoping, so this
 * middleware is an outer fence, never the only check.
 */
class CheckPermission
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $user = $request->user();

        if ($user === null) {
            abort(403, 'You do not have permission to perform this action.');
        }

        if ($user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission)) {
            return $next($request);
        }

        abort(403, 'You do not have permission to perform this action.');
    }
}
