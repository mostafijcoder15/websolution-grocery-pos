<?php

use App\Models\User;
use Illuminate\Support\Facades\Route;

test('guests are redirected to the login page', function () {
    $response = $this->get(route('dashboard'));
    $response->assertRedirect(route('login'));
});

test('authenticated users can visit the dashboard', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    $response = $this->get(route('dashboard'));
    $response->assertOk();
});

/**
 * The dashboard quick actions are hand written links in a TSX file, so a
 * renamed or moved route silently turns a card into a 404. Wayfinder covers
 * the links that use a generated helper; this covers the ones that do not.
 */
test('every hand written dashboard quick action href matches a registered route', function () {
    $source = file_get_contents(resource_path('js/components/dashboard/quick-actions.tsx'));

    preg_match_all("/href: '([^']+)'/", $source, $matches);

    expect($matches[1])->not->toBeEmpty('No quick action hrefs were found to check.');

    $getUris = collect(Route::getRoutes()->getRoutes())
        ->filter(fn ($route) => in_array('GET', $route->methods(), true))
        ->map(fn ($route) => '/'.ltrim($route->uri(), '/'))
        ->unique()
        ->all();

    foreach ($matches[1] as $href) {
        $this->assertContains(
            $href,
            $getUris,
            "Dashboard quick action [{$href}] does not match any registered route.",
        );
    }
});
