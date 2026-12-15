<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (!Schema::hasTable('security_check_sessions')) {
            Schema::create('security_check_sessions', function (Blueprint $table) {
                $table->id();
                $table->foreignId('building_id')->nullable()->constrained('buildings')->nullOnDelete();
                $table->string('building_name');
                $table->string('floor')->index();
                $table->foreignId('security_id')->constrained('users');
                $table->string('officer_name');
                $table->string('shift')->index();
                $table->date('checked_date')->index();
                $table->timestamp('started_at')->useCurrent();
                $table->timestamp('completed_at')->nullable();
                $table->string('status')->default('Sedang Berjalan')->index();
                $table->unsignedInteger('total_items')->default(0);
                $table->unsignedInteger('checked_items')->default(0);
                $table->text('notes')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('security_check_items')) {
            Schema::create('security_check_items', function (Blueprint $table) {
                $table->id();
                $table->foreignId('session_id')->constrained('security_check_sessions')->cascadeOnDelete();
                $table->foreignId('area_id')->nullable()->constrained('areas')->nullOnDelete();
                $table->string('location_name');
                $table->unsignedInteger('sort_order')->default(0);
                $table->boolean('is_checked')->default(false);
                $table->text('description')->nullable();
                $table->timestamp('checked_at')->nullable();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('security_check_photos')) {
            Schema::create('security_check_photos', function (Blueprint $table) {
                $table->id();
                $table->foreignId('check_item_id')->constrained('security_check_items')->cascadeOnDelete();
                $table->longText('photo');
                $table->string('caption')->nullable();
                $table->timestamps();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('security_check_photos');
        Schema::dropIfExists('security_check_items');
        Schema::dropIfExists('security_check_sessions');
    }
};
