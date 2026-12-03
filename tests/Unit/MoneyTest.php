<?php

use App\Support\Money;

test('money round uses half away from zero to two decimals', function () {
    expect(Money::round('4.9995'))->toBe('5.00')
        ->and(Money::round('1.664'))->toBe('1.66')
        ->and(Money::round('1.665'))->toBe('1.67')
        ->and(Money::round('-1.665'))->toBe('-1.67');
});

test('money allocate splits a total into whole cents that add up exactly', function () {
    $shares = Money::allocate('100.00', ['a' => '1', 'b' => '1', 'c' => '1']);

    expect($shares)->toBe(['a' => '33.34', 'b' => '33.33', 'c' => '33.33'])
        ->and(array_sum($shares))->toBe(100.0);
});

test('money allocate gives zero to zero-weight keys', function () {
    expect(Money::allocate('10.00', ['a' => '0', 'b' => '5']))->toBe(['a' => '0.00', 'b' => '10.00']);
});
