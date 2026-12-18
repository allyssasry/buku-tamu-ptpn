<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('floors')) {
            Schema::create('floors', function (Blueprint $table) {
                $table->id();
                $table->foreignId('building_id')->constrained('buildings')->cascadeOnDelete();
                $table->string('name');
                $table->text('description')->nullable();
                $table->boolean('active')->default(true);
                $table->timestamps();

                $table->unique(['building_id', 'name'], 'floors_building_name_unique');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('floors');
    }
};
