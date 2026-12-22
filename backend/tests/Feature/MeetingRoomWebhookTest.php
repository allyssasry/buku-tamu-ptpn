<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Tests\TestCase;

class MeetingRoomWebhookTest extends TestCase
{
    use RefreshDatabase;

    public function test_one_ga_webhook_requires_valid_secret_when_configured(): void
    {
        Config::set('services.one_ga.webhook_secret', 'test-secret-123');

        $response = $this->postJson('/api/webhooks/one-ga/meeting-rooms', [
            'event' => 'booking.created',
            'room_name' => 'Ruang Rapat Harmonis',
            'title' => 'Meeting BPK',
            'booking_date' => '2026-12-22',
        ], [
            'X-Webhook-Secret' => 'wrong-secret',
        ]);

        $response->assertStatus(401);
    }

    public function test_one_ga_webhook_batch_sync_and_security_schedule_read(): void
    {
        Config::set('services.one_ga.webhook_secret', 'test-secret-123');

        $security = User::factory()->create([
            'role' => 'security',
        ]);

        // 1. Batch sync from ONE GA
        $syncResponse = $this->postJson('/api/webhooks/one-ga/meeting-rooms', [
            'event' => 'sync_schedule',
            'date' => '2026-12-22',
            'floor' => 'Lantai 11',
            'company' => 'Holding Perkebunan',
            'replace_date' => true,
            'bookings' => [
                [
                    'external_id' => 'ONEGA-101',
                    'room_name' => 'Ruang Rapat Harmonis',
                    'room_capacity' => 10,
                    'start_time' => '08:00',
                    'end_time' => '17:00',
                    'title' => 'Ruang Meeting BPK RI',
                    'division' => 'DIVISI SATUAN PENGAWASAN INTERN',
                    'meeting_type' => 'Rapat Eksternal',
                    'status' => 'Disetujui',
                    'participants_count' => 15,
                    'pic_name' => 'Heru',
                    'pic_phone' => '089643258478',
                ],
                [
                    'external_id' => 'ONEGA-102',
                    'room_name' => 'Ruang Rapat Amanah',
                    'room_capacity' => 10,
                    'start_time' => '08:00',
                    'end_time' => '20:00',
                    'title' => 'Talent Management',
                    'division' => 'DIVISI STRATEGI DAN SDM',
                    'meeting_type' => 'Rapat Internal',
                    'status' => 'Disetujui',
                    'participants_count' => 5,
                    'pic_name' => 'PIC',
                    'pic_phone' => '085157116389',
                ],
            ],
        ], [
            'X-Webhook-Secret' => 'test-secret-123',
        ]);

        $syncResponse->assertStatus(200)
            ->assertJson([
                'created' => 2,
                'updated' => 0,
                'deleted' => 0,
            ]);

        // 2. Single update event on ONEGA-101
        $updateResponse = $this->postJson('/api/webhooks/one-ga/meeting-rooms', [
            'event' => 'booking.updated',
            'external_id' => 'ONEGA-101',
            'room_name' => 'Ruang Rapat Harmonis',
            'booking_date' => '2026-12-22',
            'start_time' => '09:00',
            'end_time' => '16:00',
            'title' => 'Ruang Meeting BPK RI (Revisi)',
            'division' => 'DIVISI SATUAN PENGAWASAN INTERN',
            'meeting_type' => 'Rapat Eksternal',
            'status' => 'Disetujui',
        ], [
            'X-Webhook-Secret' => 'test-secret-123',
        ]);

        $updateResponse->assertStatus(200)
            ->assertJson([
                'action' => 'updated',
            ]);

        // 3. Security fetches read-only schedule
        $scheduleRes = $this->actingAs($security)->getJson('/api/meeting-rooms/schedule?date=2026-12-22');

        $scheduleRes->assertStatus(200)
            ->assertJsonPath('summary.total_rooms', 2)
            ->assertJsonPath('summary.total_bookings', 2)
            ->assertJsonPath('summary.external_count', 1)
            ->assertJsonPath('summary.internal_count', 1)
            ->assertJsonFragment([
                'room_name' => 'Ruang Rapat Harmonis',
                'title' => 'Ruang Meeting BPK RI (Revisi)',
                'division' => 'DIVISI SATUAN PENGAWASAN INTERN',
            ]);

        // 4. Delete event removes ONEGA-102
        $deleteRes = $this->postJson('/api/webhooks/one-ga/meeting-rooms', [
            'event' => 'booking.deleted',
            'external_id' => 'ONEGA-102',
        ], [
            'X-Webhook-Secret' => 'test-secret-123',
        ]);

        $deleteRes->assertStatus(200)
            ->assertJson(['deleted' => 1]);
    }
}
