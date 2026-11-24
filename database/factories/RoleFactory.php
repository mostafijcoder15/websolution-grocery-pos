<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Permission;
use App\Models\Role;
use App\Rbac\PermissionCatalog;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Role>
 */
class RoleFactory extends Factory
{
    public function configure(): static
    {
        return $this->afterCreating(function (Role $role): void {
            if ($role->slug !== 'admin') {
                return;
            }

            foreach (PermissionCatalog::groups() as $group) {
                foreach ($group['permissions'] as $entry) {
                    Permission::query()->updateOrCreate(
                        ['slug' => $entry['slug']],
                        ['name' => $entry['name'], 'group' => $group['group']],
                    );
                }
            }

            $role->permissions()->syncWithoutDetaching(Permission::query()->pluck('id'));
        });
    }

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $name = fake()->unique()->jobTitle();

        return [
            'company_id' => Company::factory(),
            'name' => $name,
            'slug' => str($name)->slug()->toString(),
            'guard' => 'web',
            'is_system' => false,
        ];
    }

    public function system(): static
    {
        return $this->state(fn (array $attributes) => [
            'is_system' => true,
        ]);
    }
}
