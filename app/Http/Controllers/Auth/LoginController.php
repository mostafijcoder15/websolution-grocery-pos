<?php

namespace App\Http\Controllers\Auth;

use App\Http\Middleware\EnsureUserIsNotAuthenticated as Guard;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Inertia\Inertia;
use Inertia\Response;

class LoginController extends Controller
{
    /**
     * Mirror of Laravel\Fortify\Http\Controllers\AuthenticatedSessionController@create,
     * but with a guest-only guard: authenticated visitors get bounced to
     * the dashboard before the Inertia view is rendered.
     */
    public function create(Request $request): Response
    {
        return app(Guard::class)->handle($request, function () use ($request) {
            return Inertia::render('auth/login', [
                'canResetPassword' => true,
                'status' => $request->session()->get('status'),
            ]);
        });
    }
}
