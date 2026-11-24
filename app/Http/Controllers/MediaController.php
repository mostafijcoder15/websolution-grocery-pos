<?php

namespace App\Http\Controllers;

use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Serve files from the public storage disk directly, without the
 * public/storage symlink. Shared hosts without shell access (cPanel,
 * no `php artisan storage:link`) can still render uploaded assets.
 */
class MediaController extends Controller
{
    public function __invoke(string $path): BinaryFileResponse
    {
        $normalized = ltrim(str_replace('\\', '/', $path), '/');

        abort_if(
            $normalized === '' || str_contains($normalized, '..'),
            404,
        );

        abort_unless(Storage::disk('public')->exists($normalized), 404);

        return response()->file(Storage::disk('public')->path($normalized), [
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }
}
