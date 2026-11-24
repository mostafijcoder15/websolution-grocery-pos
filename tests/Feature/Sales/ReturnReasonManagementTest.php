<?php

use App\Models\Branch;
use App\Models\Company;
use App\Models\ReturnReason;
use App\Models\Role;
use App\Models\SalesReturn;
use App\Models\User;

function returnReasonAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->system()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('return reasons page renders with summary and options', function () {
    $company = Company::factory()->create();
    $admin = returnReasonAdmin($company);

    ReturnReason::query()->create([
        'company_id' => $company->id,
        'name' => 'Spoiled / not fresh',
        'category' => 'quality',
        'is_active' => true,
    ]);

    $this->actingAs($admin)->get(route('return-reasons.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('return-reasons/index')
            ->where('summary.total', 1)
            ->where('summary.active', 1)
            ->where('reasons.0.name', 'Spoiled / not fresh')
            ->where('categories.0.value', 'quality'));
});

test('administrator can create update toggle and delete a reason', function () {
    $company = Company::factory()->create();
    $admin = returnReasonAdmin($company);

    $this->actingAs($admin)->post(route('return-reasons.store'), [
        'name' => 'Wrong item invoice',
        'category' => 'wrong_item',
    ])->assertRedirect();

    $reason = ReturnReason::query()->where('company_id', $company->id)->firstOrFail();

    expect($reason->name)->toBe('Wrong item invoice')
        ->and($reason->category)->toBe('wrong_item')
        ->and($reason->is_active)->toBeTrue();

    $this->actingAs($admin)->patch(route('return-reasons.update', $reason), [
        'name' => 'Wrong item',
        'category' => 'wrong_item',
    ])->assertRedirect();

    expect($reason->refresh()->name)->toBe('Wrong item');

    $this->actingAs($admin)->patch(route('return-reasons.status', $reason), ['is_active' => false])->assertRedirect();

    expect($reason->refresh()->is_active)->toBeFalse();

    $this->actingAs($admin)->delete(route('return-reasons.destroy', $reason))->assertRedirect();

    expect(ReturnReason::query()->whereKey($reason->id)->exists())->toBeFalse();
});

test('duplicate names are rejected within a company but allowed across companies', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();
    $admin = returnReasonAdmin($company);
    $otherAdmin = returnReasonAdmin($otherCompany);

    $this->actingAs($admin)->post(route('return-reasons.store'), [
        'name' => 'Expired product',
        'category' => 'expiry',
    ])->assertRedirect();

    $this->actingAs($admin)->post(route('return-reasons.store'), [
        'name' => 'Expired product',
        'category' => 'expiry',
    ])->assertSessionHasErrors('name');

    $this->actingAs($otherAdmin)->post(route('return-reasons.store'), [
        'name' => 'Expired product',
        'category' => 'expiry',
    ])->assertRedirect();

    expect(ReturnReason::query()->where('name', 'Expired product')->count())->toBe(2);
});

test('invalid categories are rejected', function () {
    $company = Company::factory()->create();
    $admin = returnReasonAdmin($company);

    $this->actingAs($admin)->post(route('return-reasons.store'), [
        'name' => 'Whatever',
        'category' => 'not-a-real-category',
    ])->assertSessionHasErrors('category');
});

test('a reason used by a sales return cannot be deleted', function () {
    $company = Company::factory()->create();
    $admin = returnReasonAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $reason = ReturnReason::query()->create([
        'company_id' => $company->id,
        'name' => 'Damaged packaging',
        'category' => 'damaged',
        'is_active' => true,
    ]);

    SalesReturn::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'return_no' => 'SR-TEST-000001',
        'return_date' => today()->toDateString(),
        'return_reason_id' => $reason->id,
        'refund_method' => 'cash',
        'status' => 'completed',
    ]);

    $this->actingAs($admin)->delete(route('return-reasons.destroy', $reason))
        ->assertSessionHasErrors('reason');

    expect(ReturnReason::query()->whereKey($reason->id)->exists())->toBeTrue();
});

test('users without the permission cannot manage reasons', function () {
    $company = Company::factory()->create();
    $cashier = User::factory()->create(['company_id' => $company->id]);

    $this->actingAs($cashier)->get(route('return-reasons.index'))->assertForbidden();
    $this->actingAs($cashier)->post(route('return-reasons.store'), [
        'name' => 'Nope',
    ])->assertForbidden();
});
