<?php

use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

function categoryAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('company administrators can create a root category with an auto-generated slug', function () {
    Storage::fake('public');
    $company = Company::factory()->create();

    $this->actingAs(categoryAdmin($company))->post(route('categories.store'), [
        'name' => 'Rice & Grains',
        'sort_order' => 1,
        'is_active' => 1,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $category = Category::first();
    expect($category->company_id)->toBe($company->id)
        ->and($category->parent_id)->toBeNull()
        ->and($category->level)->toBe(0)
        ->and($category->slug)->toBe('rice-grains')
        ->and($category->is_active)->toBeTrue();
});

test('child categories inherit level and duplicate slugs stay company-scoped', function () {
    $company = Company::factory()->create();
    $other = Company::factory()->create();
    $admin = categoryAdmin($company);

    $parent = Category::factory()->create(['company_id' => $company->id, 'name' => 'Grocery', 'slug' => 'grocery', 'level' => 0]);

    $this->actingAs($admin)->post(route('categories.store'), [
        'name' => 'Rice',
        'parent_id' => $parent->id,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $child = Category::where('name', 'Rice')->first();
    expect($child->parent_id)->toBe($parent->id)->and($child->level)->toBe(1);

    // Same name under a different parent is allowed.
    $this->actingAs($admin)->post(route('categories.store'), [
        'name' => 'Rice',
    ])->assertRedirect()->assertSessionHasNoErrors();

    // Same slug in another company is allowed.
    $this->actingAs(categoryAdmin($other))->post(route('categories.store'), [
        'name' => 'Grocery',
        'slug' => 'grocery',
    ])->assertRedirect()->assertSessionHasNoErrors();

    // Duplicate slug within the same company is rejected.
    $this->actingAs($admin)->post(route('categories.store'), [
        'name' => 'Something Else',
        'slug' => 'grocery',
    ])->assertSessionHasErrors('slug');
});

test('cross-company category access and parent assignment are rejected', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();
    $foreignParent = Category::factory()->create(['company_id' => $otherCompany->id]);
    $foreignCategory = Category::factory()->create(['company_id' => $otherCompany->id]);
    $admin = categoryAdmin($company);

    $this->actingAs($admin)->get(route('categories.show', $foreignCategory))->assertForbidden();
    $this->actingAs($admin)->get(route('categories.edit', $foreignCategory))->assertForbidden();
    $this->actingAs($admin)->post(route('categories.store'), [
        'name' => 'Invalid',
        'parent_id' => $foreignParent->id,
    ])->assertSessionHasErrors('parent_id');
});

test('circular hierarchy is impossible and moving parents recalculates levels', function () {
    $company = Company::factory()->create();
    $admin = categoryAdmin($company);

    $rootA = Category::factory()->create(['company_id' => $company->id, 'name' => 'Alpha', 'slug' => 'alpha', 'level' => 0]);
    $childB = Category::factory()->create(['company_id' => $company->id, 'name' => 'Beta', 'slug' => 'beta', 'parent_id' => $rootA->id, 'level' => 1]);
    $childC = Category::factory()->create(['company_id' => $company->id, 'name' => 'Gamma', 'slug' => 'gamma', 'parent_id' => $childB->id, 'level' => 2]);

    // Itself as parent.
    $this->actingAs($admin)->patch(route('categories.update', $childB), [
        'name' => 'Beta', 'parent_id' => $childB->id,
    ])->assertSessionHasErrors('parent_id');

    // Descendant as parent (would create Alpha → Beta → Gamma → Alpha).
    $this->actingAs($admin)->patch(route('categories.update', $rootA), [
        'name' => 'Alpha', 'parent_id' => $childC->id,
    ])->assertSessionHasErrors('parent_id');

    // Move Beta under Delta: Beta stays level 1, Gamma stays level 2.
    $rootD = Category::factory()->create(['company_id' => $company->id, 'name' => 'Delta', 'slug' => 'delta', 'level' => 0]);
    $this->actingAs($admin)->patch(route('categories.update', $childB), [
        'name' => 'Beta', 'parent_id' => $rootD->id,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($childB->refresh()->level)->toBe(1)
        ->and($childB->parent_id)->toBe($rootD->id)
        ->and($childC->refresh()->level)->toBe(2);
});

test('moving a category to root recalculates descendant levels', function () {
    $company = Company::factory()->create();
    $admin = categoryAdmin($company);

    $root = Category::factory()->create(['company_id' => $company->id, 'name' => 'Root', 'slug' => 'root', 'level' => 0]);
    $child = Category::factory()->create(['company_id' => $company->id, 'name' => 'Child', 'slug' => 'child', 'parent_id' => $root->id, 'level' => 1]);
    $grandchild = Category::factory()->create(['company_id' => $company->id, 'name' => 'Grandchild', 'slug' => 'grandchild', 'parent_id' => $child->id, 'level' => 2]);

    $this->actingAs($admin)->patch(route('categories.update', $child), [
        'name' => 'Child', 'parent_id' => null,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($child->refresh()->level)->toBe(0)
        ->and($grandchild->refresh()->level)->toBe(1);
});

test('categories with children or products cannot be deleted', function () {
    $company = Company::factory()->create();
    $admin = categoryAdmin($company);

    $parent = Category::factory()->create(['company_id' => $company->id]);
    Category::factory()->create(['company_id' => $company->id, 'parent_id' => $parent->id]);

    $this->actingAs($admin)->delete(route('categories.destroy', $parent))
        ->assertSessionHasErrors('category');
    expect(Category::whereKey($parent->id)->exists())->toBeTrue();

    $withProduct = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    Product::factory()->create(['company_id' => $company->id, 'category_id' => $withProduct->id, 'unit_id' => $unit->id]);

    $this->actingAs($admin)->delete(route('categories.destroy', $withProduct))
        ->assertSessionHasErrors('category');
    expect(Category::whereKey($withProduct->id)->exists())->toBeTrue();

    $leaf = Category::factory()->create(['company_id' => $company->id]);
    $this->actingAs($admin)->delete(route('categories.destroy', $leaf))
        ->assertRedirect(route('categories.index'));
    expect(Category::whereKey($leaf->id)->exists())->toBeFalse();
});

test('category images are stored on the public disk and cleaned up', function () {
    Storage::fake('public');
    $company = Company::factory()->create();
    $admin = categoryAdmin($company);

    $this->actingAs($admin)->post(route('categories.store'), [
        'name' => 'Beverages',
        'image' => UploadedFile::fake()->image('drinks.jpg'),
    ])->assertRedirect()->assertSessionHasNoErrors();

    $category = Category::first();
    expect($category->image)->not->toBeNull();
    Storage::disk('public')->assertExists($category->image);
    $oldImage = $category->image;

    $this->actingAs($admin)->patch(route('categories.update', $category), [
        'name' => 'Beverages',
        'image' => UploadedFile::fake()->image('new.png'),
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($category->refresh()->image)->not->toBe($oldImage);
    Storage::disk('public')->assertMissing($oldImage);
    Storage::disk('public')->assertExists($category->refresh()->image);
});

test('category status can be toggled and listing supports search and filters', function () {
    $company = Company::factory()->create();
    $admin = categoryAdmin($company);

    Category::factory()->create(['company_id' => $company->id, 'name' => 'Active Grocery', 'slug' => 'active-grocery', 'require_expiry_entry' => true]);
    $inactive = Category::factory()->inactive()->create(['company_id' => $company->id, 'name' => 'Old Stock', 'slug' => 'old-stock']);
    Category::factory()->create(['company_id' => Company::factory()->create()->id, 'name' => 'Foreign', 'slug' => 'foreign']);

    $this->actingAs($admin)->patch(route('categories.status', $inactive), ['is_active' => true])
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($inactive->refresh()->is_active)->toBeTrue();

    $this->actingAs($admin)->get(route('categories.index', ['search' => 'grocery']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('categories/index')
            ->where('categories.total', 1)
            ->where('summary.total', 2)
            ->where('summary.roots', 2));

    $this->actingAs($admin)->get(route('categories.index', ['status' => 'inactive']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('categories.total', 0));

    $this->actingAs($admin)->get(route('categories.index', ['expiry' => 'required']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('categories.total', 1));
});

test('category details expose hierarchy and scoped management flags', function () {
    $company = Company::factory()->create();
    $admin = categoryAdmin($company);

    $parent = Category::factory()->create(['company_id' => $company->id, 'name' => 'Grocery', 'slug' => 'grocery']);
    $child = Category::factory()->create(['company_id' => $company->id, 'name' => 'Rice', 'slug' => 'rice', 'parent_id' => $parent->id, 'level' => 1]);

    $this->actingAs($admin)->get(route('categories.show', $child))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('categories/show')
            ->where('category.id', $child->id)
            ->where('category.parent.name', 'Grocery')
            ->where('canUpdate', true)
            ->where('canDelete', true));
});
