<?php

use App\Support\DeadStockClassifier;
use Carbon\Carbon;

test('zero stock is never dead stock', function () {
    $class = DeadStockClassifier::classify([
        'quantity' => 0,
        'has_sale_ever' => false,
        'last_sale' => null,
        'qty_sold_in_window' => 0,
        'visible_since' => '2020-01-01',
        'batch_expired' => false,
        'product_inactive' => false,
    ], 90, 1, Carbon::parse('2026-10-18'));

    expect($class)->toBe('zero_stock')
        ->and(DeadStockClassifier::DEAD_CLASSES)->not->toContain('zero_stock');
});

test('negative stock is excluded rather than valued', function () {
    $class = DeadStockClassifier::classify([
        'quantity' => -5,
        'has_sale_ever' => false,
        'last_sale' => null,
        'qty_sold_in_window' => 0,
        'visible_since' => '2020-01-01',
        'batch_expired' => false,
        'product_inactive' => false,
    ], 90, 1, Carbon::parse('2026-10-18'));

    expect($class)->toBe('zero_stock');
});

test('an expired batch is dead stock whatever else is true', function () {
    $class = DeadStockClassifier::classify([
        'quantity' => 10,
        'has_sale_ever' => true,
        'last_sale' => '2026-10-17',
        'qty_sold_in_window' => 5,
        'visible_since' => '2020-01-01',
        'batch_expired' => true,
        'product_inactive' => false,
    ], 90, 1, Carbon::parse('2026-10-18'));

    expect($class)->toBe('expired');
});

test('a product never sold is only never sold when we have watched it long enough', function () {
    $never = DeadStockClassifier::classify([
        'quantity' => 10,
        'has_sale_ever' => false,
        'last_sale' => null,
        'qty_sold_in_window' => 0,
        'visible_since' => '2026-01-01',
        'batch_expired' => false,
        'product_inactive' => false,
    ], 90, 1, Carbon::parse('2026-10-18'));

    $unknown = DeadStockClassifier::classify([
        'quantity' => 10,
        'has_sale_ever' => false,
        'last_sale' => null,
        'qty_sold_in_window' => 0,
        // Added to the catalogue only 10 days ago.
        'visible_since' => '2026-10-08',
        'batch_expired' => false,
        'product_inactive' => false,
    ], 90, 1, Carbon::parse('2026-10-18'));

    expect($never)->toBe('never_sold')
        ->and($unknown)->toBe('insufficient_history')
        ->and(DeadStockClassifier::DEAD_CLASSES)->toContain('never_sold')
        ->and(DeadStockClassifier::DEAD_CLASSES)->not->toContain('insufficient_history');
});

test('a product with no evidence of its age has insufficient history', function () {
    $class = DeadStockClassifier::classify([
        'quantity' => 10,
        'has_sale_ever' => false,
        'last_sale' => null,
        'qty_sold_in_window' => 0,
        'visible_since' => null,
        'batch_expired' => false,
        'product_inactive' => false,
    ], 90, 1, Carbon::parse('2026-10-18'));

    expect($class)->toBe('insufficient_history');
});

test('the inactivity boundary is exact', function () {
    $context = fn (string $lastSale): array => [
        'quantity' => 10,
        'has_sale_ever' => true,
        'last_sale' => $lastSale,
        'qty_sold_in_window' => 0,
        'visible_since' => '2020-01-01',
        'batch_expired' => false,
        'product_inactive' => false,
    ];

    $today = Carbon::parse('2026-10-18');

    // Exactly 90 days ago is inactive; 89 days ago is not.
    expect(DeadStockClassifier::classify($context('2026-07-20'), 90, 1, $today))->toBe('inactive')
        ->and(DeadStockClassifier::classify($context('2026-07-21'), 90, 1, $today))->toBe('low_turnover');
});

test('a product sold recently but barely at all is low turnover, not active', function () {
    $context = fn (float $sold): array => [
        'quantity' => 50,
        'has_sale_ever' => true,
        'last_sale' => '2026-10-15',
        'qty_sold_in_window' => $sold,
        'visible_since' => '2020-01-01',
        'batch_expired' => false,
        'product_inactive' => false,
    ];

    $today = Carbon::parse('2026-10-18');

    // One unit sold against a threshold of two is below it.
    expect(DeadStockClassifier::classify($context(1), 90, 2, $today))->toBe('low_turnover')
        // Meeting the threshold exactly is not low turnover.
        ->and(DeadStockClassifier::classify($context(2), 90, 2, $today))->toBe('active')
        ->and(DeadStockClassifier::classify($context(0), 90, 1, $today))->toBe('low_turnover');
});

test('the low turnover threshold can be switched off', function () {
    $context = [
        'quantity' => 50,
        'has_sale_ever' => true,
        'last_sale' => '2026-10-15',
        'qty_sold_in_window' => 0,
        'visible_since' => '2020-01-01',
        'batch_expired' => false,
        'product_inactive' => false,
    ];

    expect(DeadStockClassifier::classify($context, 90, 1, Carbon::parse('2026-10-18')))->toBe('low_turnover')
        ->and(DeadStockClassifier::classify($context, 90, 0, Carbon::parse('2026-10-18')))->toBe('active');
});

test('a discontinued product is dead stock even if it sold recently', function () {
    $class = DeadStockClassifier::classify([
        'quantity' => 10,
        'has_sale_ever' => true,
        'last_sale' => '2026-10-17',
        'qty_sold_in_window' => 5,
        'visible_since' => '2020-01-01',
        'batch_expired' => false,
        'product_inactive' => true,
    ], 90, 1, Carbon::parse('2026-10-18'));

    expect($class)->toBe('inactive_product');
});

test('a product selling normally is active', function () {
    $class = DeadStockClassifier::classify([
        'quantity' => 10,
        'has_sale_ever' => true,
        'last_sale' => '2026-10-17',
        'qty_sold_in_window' => 25,
        'visible_since' => '2020-01-01',
        'batch_expired' => false,
        'product_inactive' => false,
    ], 90, 1, Carbon::parse('2026-10-18'));

    expect($class)->toBe('active')
        ->and(DeadStockClassifier::DEAD_CLASSES)->not->toContain('active');
});

test('visibility is measured in whole days and is inclusive of the boundary', function () {
    $today = Carbon::parse('2026-10-18');

    expect(DeadStockClassifier::hasSufficientHistory('2026-07-20', 90, $today))->toBeTrue()
        ->and(DeadStockClassifier::hasSufficientHistory('2026-07-21', 90, $today))->toBeFalse()
        ->and(DeadStockClassifier::hasSufficientHistory(null, 90, $today))->toBeFalse();
});
