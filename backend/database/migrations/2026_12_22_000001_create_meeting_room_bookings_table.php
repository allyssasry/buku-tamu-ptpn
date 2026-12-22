<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('meeting_room_bookings')) {
            Schema::create('meeting_room_bookings', function (Blueprint $table) {
                $table->id();
                $table->string('external_id', 120)->nullable()->index();
                $table->string('room_name', 150);
                $table->unsignedInteger('room_capacity')->nullable();
                $table->string('floor', 80)->nullable();
                $table->string('company', 150)->nullable();
                $table->string('regional', 150)->nullable();
                $table->date('booking_date')->index();
                $table->string('start_time', 10);
                $table->string('end_time', 10);
                $table->string('title', 255);
                $table->string('division', 255)->nullable();
                $table->string('meeting_type', 80)->nullable();
                $table->string('status', 60)->default('Disetujui');
                $table->unsignedInteger('participants_count')->nullable();
                $table->string('pic_name', 150)->nullable();
                $table->string('pic_phone', 60)->nullable();
                $table->text('notes')->nullable();
                $table->string('source', 60)->default('one_ga');
                $table->longText('raw_payload')->nullable();
                $table->timestamp('synced_at')->nullable();
                $table->timestamps();

                $table->index(['booking_date', 'floor'], 'mrb_date_floor_idx');
                $table->index(['booking_date', 'room_name'], 'mrb_date_room_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('meeting_room_bookings');
    }
};
