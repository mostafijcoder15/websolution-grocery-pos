<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employee_shifts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->restrictOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->restrictOnDelete();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->date('shift_date');
            $table->time('scheduled_start')->nullable();
            $table->time('scheduled_end')->nullable();
            $table->time('actual_start')->nullable();
            $table->time('actual_end')->nullable();
            $table->string('status', 20)->nullable()->default('scheduled');
            $table->integer('break_minutes')->nullable()->default(0);
            $table->text('notes')->nullable();
            $table->timestamp('created_at')->nullable()->useCurrent();
            $table->timestamp('updated_at')->nullable()->useCurrent();

            $table->index(['company_id', 'branch_id', 'employee_id', 'shift_date'], 'idx_employee_shifts_lookup');
        });

        // Source: CHECK (status IN ('scheduled', 'in_progress', 'completed', 'absent', 'late'))
        DB::statement(<<<'SQL'
            ALTER TABLE employee_shifts ADD CONSTRAINT chk_employee_shifts_status CHECK (status IN ('scheduled', 'in_progress', 'completed', 'absent', 'late'))
        SQL);
    }

    public function down(): void
    {
        Schema::table('employee_shifts', function (Blueprint $table) {
            $table->dropIndex('idx_employee_shifts_lookup');
        });
        Schema::dropIfExists('employee_shifts');
    }
};
