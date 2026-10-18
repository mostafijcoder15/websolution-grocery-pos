<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserIsNotAuthenticated
{
    /**
     * Send authenticated visitors to the dashboard. Lets every other response
     * (Inertia, plain HTTP, redirect, etc.) pass through unchanged.
     */
    public function handle(Request $request, Closure $next): mixed
    {
        if ($request->user()) {
            return redirect()->intended(route('dashboard'));
        }

        return $next($request);
    }
}
