<?php

use Illuminate\Support\Facades\Storage;

test('media route streams public disk files without the storage symlink', function () {
    Storage::fake('public');
    Storage::disk('public')->put('company-logos/test.png', 'fake-png-bytes');

    $response = $this->get('/media/company-logos/test.png');

    $response->assertOk();
    expect($response->headers->get('Content-Type'))->toStartWith('image/');
});

test('media route returns 404 for missing files and rejects traversal', function () {
    Storage::fake('public');

    $this->get('/media/company-logos/does-not-exist.png')->assertNotFound();
    $this->get('/media/..%2F..%2F.env')->assertNotFound();
    $this->get('/media/../../.env')->assertNotFound();
});
