<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\MeetingRoomBooking;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class MeetingRoomController extends Controller
{
    private static bool $schemaChecked = false;

    /**
     * Ensure meeting_room_bookings table exists in TiDB/MySQL/SQLite without requiring manual migrate.
     */
    public static function ensureMeetingRoomSchema(): void
    {
        if (self::$schemaChecked) {
            return;
        }
        self::$schemaChecked = true;

        try {
            if (!Schema::hasTable('meeting_room_bookings')) {
                Schema::create('meeting_room_bookings', function ($table) {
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
        } catch (\Throwable $e) {
            // Allow graceful error handling if DB is momentarily unavailable
        }
    }

    /**
     * Read-only meeting room schedule for Security, Admin, and Pimpinan.
     */
    public function schedule(Request $request)
    {
        self::ensureMeetingRoomSchema();

        $user = $request->user();
        if (!in_array($user->role, ['security', 'admin', 'pimpinan'], true)) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk melihat jadwal ruang rapat.',
            ], 403);
        }

        $nowWib = Carbon::now('Asia/Jakarta');
        $targetDate = $this->normalizeDate($request->input('date')) ?: $nowWib->toDateString();
        $isToday = $targetDate === $nowWib->toDateString();
        $currentTime = $nowWib->format('H:i');

        $baseDateQuery = MeetingRoomBooking::whereDate('booking_date', $targetDate);

        $availableFloors = (clone $baseDateQuery)
            ->whereNotNull('floor')
            ->where('floor', '!=', '')
            ->distinct()
            ->pluck('floor')
            ->filter()
            ->values();

        if ($availableFloors->isEmpty()) {
            $availableFloors = MeetingRoomBooking::whereNotNull('floor')
                ->where('floor', '!=', '')
                ->distinct()
                ->pluck('floor')
                ->filter()
                ->values();
        }

        $sortedFloors = $availableFloors
            ->sort(fn ($a, $b) => strnatcasecmp((string) $a, (string) $b))
            ->values();

        $query = clone $baseDateQuery;

        if ($request->filled('floor') && $request->floor !== 'all') {
            $floorFilter = strtolower(trim((string) $request->floor));
            $query->whereRaw('LOWER(TRIM(floor)) = ?', [$floorFilter]);
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->search);
            $like = DB::connection()->getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($q) use ($search, $like) {
                $q->where('room_name', $like, "%{$search}%")
                  ->orWhere('title', $like, "%{$search}%")
                  ->orWhere('division', $like, "%{$search}%")
                  ->orWhere('pic_name', $like, "%{$search}%")
                  ->orWhere('pic_phone', $like, "%{$search}%");
            });
        }

        $rows = $query->orderBy('start_time')->orderBy('room_name')->get();

        $mappedBookings = $rows->map(function (MeetingRoomBooking $row) use ($isToday, $currentTime) {
            $statusLower = strtolower(trim((string) $row->status));
            $isCancelled = str_contains($statusLower, 'batal') || str_contains($statusLower, 'tolak') || str_contains($statusLower, 'cancel') || str_contains($statusLower, 'reject');

            $start = $this->normalizeTime($row->start_time) ?? '00:00';
            $end = $this->normalizeTime($row->end_time) ?? '23:59';

            $isOngoingNow = $isToday && !$isCancelled && ($currentTime >= $start && $currentTime <= $end);
            $isUpcoming = $isToday && !$isCancelled && ($start > $currentTime);
            $isFinishedToday = $isToday && !$isCancelled && ($end < $currentTime);

            return [
                'id' => $row->id,
                'external_id' => $row->external_id,
                'room_name' => $row->room_name,
                'room_capacity' => $row->room_capacity,
                'floor' => $row->floor ?: 'Lantai 11',
                'company' => $row->company,
                'regional' => $row->regional,
                'booking_date' => $row->booking_date ? $row->booking_date->format('Y-m-d') : null,
                'start_time' => $start,
                'end_time' => $end,
                'time_range' => str_replace(':', '.', $start) . ' - ' . str_replace(':', '.', $end),
                'title' => $row->title,
                'division' => $row->division ?: '-',
                'meeting_type' => $row->meeting_type ?: 'Rapat Internal',
                'status' => $row->status ?: 'Disetujui',
                'participants_count' => $row->participants_count,
                'pic_name' => $row->pic_name,
                'pic_phone' => $row->pic_phone,
                'notes' => $row->notes,
                'source' => $row->source ?: 'one_ga',
                'synced_at' => $row->synced_at?->toIso8601String(),
                'is_ongoing_now' => $isOngoingNow,
                'is_upcoming' => $isUpcoming,
                'is_finished_today' => $isFinishedToday,
                'is_cancelled' => $isCancelled,
            ];
        })->values();

        // Optional status/type filter applied cleanly after computing runtime status flags
        $statusFilter = trim((string) $request->input('status', 'all'));
        $filteredBookings = $mappedBookings;

        if ($statusFilter !== '' && $statusFilter !== 'all') {
            $filteredBookings = $mappedBookings->filter(function ($item) use ($statusFilter) {
                $statusLower = strtolower((string) $item['status']);
                $typeLower = strtolower((string) $item['meeting_type']);

                return match ($statusFilter) {
                    'ongoing' => $item['is_ongoing_now'],
                    'approved' => str_contains($statusLower, 'setuju') || str_contains($statusLower, 'approv'),
                    'pending' => str_contains($statusLower, 'tunggu') || str_contains($statusLower, 'pend'),
                    'external' => str_contains($typeLower, 'eksternal') || str_contains($typeLower, 'external'),
                    'internal' => str_contains($typeLower, 'internal'),
                    default => true,
                };
            })->values();
        }

        // Group into rooms for quick Security monitoring view & matrix timeline
        $roomsMap = [];
        foreach ($filteredBookings as $booking) {
            $roomKey = strtolower(trim($booking['room_name'])) . '|' . strtolower(trim((string) $booking['floor']));
            if (!isset($roomsMap[$roomKey])) {
                $roomsMap[$roomKey] = [
                    'room_name' => $booking['room_name'],
                    'room_capacity' => $booking['room_capacity'],
                    'floor' => $booking['floor'],
                    'bookings' => [],
                    'current_booking' => null,
                    'next_booking' => null,
                    'room_status' => 'tersedia',
                ];
            }

            if (!$roomsMap[$roomKey]['room_capacity'] && $booking['room_capacity']) {
                $roomsMap[$roomKey]['room_capacity'] = $booking['room_capacity'];
            }

            $roomsMap[$roomKey]['bookings'][] = $booking;

            if ($booking['is_ongoing_now'] && !$roomsMap[$roomKey]['current_booking']) {
                $roomsMap[$roomKey]['current_booking'] = $booking;
                $roomsMap[$roomKey]['room_status'] = 'sedang_dipakai';
            } elseif ($booking['is_upcoming'] && !$roomsMap[$roomKey]['next_booking']) {
                $roomsMap[$roomKey]['next_booking'] = $booking;
                if ($roomsMap[$roomKey]['room_status'] === 'tersedia') {
                    $roomsMap[$roomKey]['room_status'] = 'terjadwal';
                }
            } elseif (!$booking['is_cancelled'] && $roomsMap[$roomKey]['room_status'] === 'tersedia') {
                $roomsMap[$roomKey]['room_status'] = 'terjadwal';
            }
        }

        $roomsList = array_values($roomsMap);

        $lastSyncedAt = MeetingRoomBooking::max('synced_at') ?: MeetingRoomBooking::max('updated_at');
        $demoCountOnDate = $filteredBookings->where('source', 'one_ga_demo')->count();
        $demoTotalCount = MeetingRoomBooking::where('source', 'one_ga_demo')->count();

        $summary = [
            'total_rooms' => count($roomsList),
            'occupied_now' => collect($roomsList)->where('room_status', 'sedang_dipakai')->count(),
            'total_bookings' => $filteredBookings->count(),
            'approved_count' => $filteredBookings->filter(fn ($b) => str_contains(strtolower($b['status']), 'setuju') || str_contains(strtolower($b['status']), 'approv'))->count(),
            'pending_count' => $filteredBookings->filter(fn ($b) => str_contains(strtolower($b['status']), 'tunggu') || str_contains(strtolower($b['status']), 'pend'))->count(),
            'external_count' => $filteredBookings->filter(fn ($b) => str_contains(strtolower($b['meeting_type']), 'eksternal') || str_contains(strtolower($b['meeting_type']), 'external'))->count(),
            'internal_count' => $filteredBookings->filter(fn ($b) => str_contains(strtolower($b['meeting_type']), 'internal'))->count(),
            'demo_count' => $demoCountOnDate,
            'demo_total_count' => $demoTotalCount,
            'last_synced_at' => $lastSyncedAt ? Carbon::parse($lastSyncedAt)->toIso8601String() : null,
        ];

        return response()->json([
            'date' => $targetDate,
            'is_today' => $isToday,
            'server_time_wib' => $currentTime,
            'available_floors' => $sortedFloors,
            'summary' => $summary,
            'rooms' => $roomsList,
            'bookings' => $filteredBookings,
            'webhook_secret_configured' => !empty(config('services.one_ga.webhook_secret')),
        ]);
    }

    /**
     * Public Inbound Webhook Receiver from ONE GA.
     * Supports single booking events (created/updated/approved/cancelled/deleted)
     * as well as daily batch sync ("bookings" / "agendas" array).
     */
    public function webhook(Request $request)
    {
        self::ensureMeetingRoomSchema();

        $configuredSecret = config('services.one_ga.webhook_secret');
        if (!empty($configuredSecret)) {
            $providedSecret = $request->header('X-Webhook-Secret')
                ?? $request->header('X-ONEGA-Secret')
                ?? $request->bearerToken()
                ?? $request->input('webhook_secret');

            $signatureHeader = $request->header('X-Webhook-Signature');
            $validSecret = is_string($providedSecret) && hash_equals((string) $configuredSecret, trim($providedSecret));

            $validHmac = false;
            if (is_string($signatureHeader) && $signatureHeader !== '') {
                $expectedHmac = hash_hmac('sha256', $request->getContent(), (string) $configuredSecret);
                $cleanSig = preg_replace('/^sha256=/i', '', trim($signatureHeader));
                $validHmac = hash_equals($expectedHmac, (string) $cleanSig);
            }

            if (!$validSecret && !$validHmac) {
                return response()->json([
                    'message' => 'Webhook secret atau signature tidak valid.',
                ], 401);
            }
        }

        $payload = $request->all();
        $event = strtolower(trim((string) ($payload['event'] ?? $payload['action'] ?? 'upsert')));
        $now = Carbon::now('Asia/Jakarta');

        $batchItems = null;
        if (isset($payload['bookings']) && is_array($payload['bookings'])) {
            $batchItems = $payload['bookings'];
        } elseif (isset($payload['agendas']) && is_array($payload['agendas'])) {
            $batchItems = $payload['agendas'];
        } elseif (isset($payload['schedules']) && is_array($payload['schedules'])) {
            $batchItems = $payload['schedules'];
        } elseif (isset($payload['data']) && is_array($payload['data']) && array_is_list($payload['data'])) {
            $batchItems = $payload['data'];
        }

        $created = 0;
        $updated = 0;
        $deleted = 0;

        if ($batchItems !== null) {
            $defaultDate = $this->normalizeDate($payload['date'] ?? $payload['booking_date'] ?? $payload['tanggal'] ?? null) ?: $now->toDateString();
            $defaultFloor = $payload['floor'] ?? $payload['lantai'] ?? null;
            $defaultCompany = $payload['company'] ?? $payload['perusahaan'] ?? null;
            $defaultRegional = $payload['regional'] ?? null;
            $replaceDate = filter_var($payload['replace_date'] ?? ($event === 'sync_schedule'), FILTER_VALIDATE_BOOLEAN);

            $syncedExternalIds = [];

            DB::transaction(function () use (
                $batchItems,
                $defaultDate,
                $defaultFloor,
                $defaultCompany,
                $defaultRegional,
                $replaceDate,
                $now,
                &$created,
                &$updated,
                &$deleted,
                &$syncedExternalIds
            ) {
                foreach ($batchItems as $rawItem) {
                    if (!is_array($rawItem)) {
                        continue;
                    }

                    $merged = array_merge([
                        'booking_date' => $defaultDate,
                        'floor' => $defaultFloor,
                        'company' => $defaultCompany,
                        'regional' => $defaultRegional,
                    ], $rawItem);

                    $result = $this->upsertSingleBooking($merged, $now);
                    if ($result['action'] === 'created') {
                        $created++;
                    } elseif ($result['action'] === 'updated') {
                        $updated++;
                    }
                    if (!empty($result['external_id'])) {
                        $syncedExternalIds[] = $result['external_id'];
                    }
                }

                if ($replaceDate) {
                    $pruneQuery = MeetingRoomBooking::whereDate('booking_date', $defaultDate)
                        ->where('source', 'one_ga');
                    if (!empty($defaultFloor)) {
                        $pruneQuery->whereRaw('LOWER(TRIM(floor)) = ?', [strtolower(trim((string) $defaultFloor))]);
                    }
                    if (!empty($syncedExternalIds)) {
                        $pruneQuery->where(function ($q) use ($syncedExternalIds) {
                            $q->whereNull('external_id')
                              ->orWhereNotIn('external_id', $syncedExternalIds);
                        });
                    }
                    $deleted += $pruneQuery->delete();
                }
            });

            AuditLog::log(
                null,
                'ONE_GA_WEBHOOK_SYNC',
                'MEETING_ROOM',
                "Sinkronisasi jadwal ruang rapat dari ONE GA ({$defaultDate}): {$created} baru, {$updated} diperbarui, {$deleted} dihapus."
            );

            return response()->json([
                'message' => 'Sinkronisasi jadwal ruang rapat dari ONE GA berhasil diproses.',
                'event' => $event,
                'date' => $defaultDate,
                'created' => $created,
                'updated' => $updated,
                'deleted' => $deleted,
                'synced_at' => $now->toIso8601String(),
            ]);
        }

        // Single booking event payload
        $itemPayload = isset($payload['data']) && is_array($payload['data']) ? $payload['data'] : $payload;

        if (in_array($event, ['booking.deleted', 'deleted', 'delete', 'remove'], true)) {
            $extId = $this->extractExternalId($itemPayload);
            if (!$extId) {
                return response()->json([
                    'message' => 'external_id / id wajib disertakan untuk menghapus jadwal.',
                ], 422);
            }

            $deleted = MeetingRoomBooking::where('external_id', $extId)->delete();

            AuditLog::log(
                null,
                'ONE_GA_WEBHOOK_DELETE',
                'MEETING_ROOM',
                "Penghapusan jadwal ruang rapat ONE GA (external_id: {$extId})."
            );

            return response()->json([
                'message' => 'Jadwal ruang rapat berhasil dihapus melalui webhook.',
                'event' => $event,
                'deleted' => $deleted,
                'synced_at' => $now->toIso8601String(),
            ]);
        }

        $roomName = trim((string) ($itemPayload['room_name'] ?? $itemPayload['room'] ?? $itemPayload['ruangan'] ?? ''));
        $title = trim((string) ($itemPayload['title'] ?? $itemPayload['agenda'] ?? $itemPayload['nama_rapat'] ?? $itemPayload['subject'] ?? ''));
        $bookingDate = $this->normalizeDate($itemPayload['booking_date'] ?? $itemPayload['tanggal'] ?? $itemPayload['date'] ?? null);

        if ($roomName === '' || $title === '' || !$bookingDate) {
            return response()->json([
                'message' => 'Payload webhook wajib menyertakan minimal room_name, title/agenda, dan booking_date.',
            ], 422);
        }

        if (in_array($event, ['booking.cancelled', 'cancelled', 'cancel'], true) && empty($itemPayload['status'])) {
            $itemPayload['status'] = 'Dibatalkan';
        } elseif (in_array($event, ['booking.approved', 'approved'], true) && empty($itemPayload['status'])) {
            $itemPayload['status'] = 'Disetujui';
        }

        $result = $this->upsertSingleBooking($itemPayload, $now, 'one_ga');

        AuditLog::log(
            null,
            'ONE_GA_WEBHOOK_UPSERT',
            'MEETING_ROOM',
            "Webhook ONE GA ({$result['action']}): {$result['record']->room_name} - {$result['record']->title} ({$result['record']->booking_date->format('Y-m-d')})."
        );

        return response()->json([
            'message' => 'Data ruang rapat dari ONE GA berhasil disimpan.',
            'event' => $event,
            'action' => $result['action'],
            'booking' => $result['record'],
            'synced_at' => $now->toIso8601String(),
        ]);
    }

    /**
     * Admin-only simulation endpoint so the team can demo/test the webhook receiver
     * before ONE GA IT connects the live webhook sender.
     */
    public function simulateWebhook(Request $request)
    {
        self::ensureMeetingRoomSchema();

        $user = $request->user();
        if ($user->role !== 'admin') {
            return response()->json([
                'message' => 'Hanya Admin yang dapat menjalankan simulasi webhook.',
            ], 403);
        }

        $now = Carbon::now('Asia/Jakarta');
        $targetDate = $this->normalizeDate($request->input('date')) ?: $now->toDateString();

        $sampleBookings = [
            [
                'external_id' => "DEMO-ONEGA-{$targetDate}-01",
                'room_name' => 'Ruang Rapat Harmonis',
                'room_capacity' => 10,
                'floor' => 'Lantai 11',
                'company' => 'Holding Perkebunan',
                'regional' => 'Holding Perkebunan',
                'booking_date' => $targetDate,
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
                'external_id' => "DEMO-ONEGA-{$targetDate}-02",
                'room_name' => 'Ruang Rapat Tea',
                'room_capacity' => 10,
                'floor' => 'Lantai 11',
                'company' => 'Holding Perkebunan',
                'regional' => 'Holding Perkebunan',
                'booking_date' => $targetDate,
                'start_time' => '08:00',
                'end_time' => '17:00',
                'title' => 'Ruang Kerja Tim Konsultan Enterprise Architecture',
                'division' => 'DIVISI TRANSFORMASI BISNIS',
                'meeting_type' => 'Rapat Eksternal',
                'status' => 'Disetujui',
                'participants_count' => 10,
                'pic_name' => 'Dina',
                'pic_phone' => '081232997551',
            ],
            [
                'external_id' => "DEMO-ONEGA-{$targetDate}-03",
                'room_name' => 'Ruang Rapat Amanah',
                'room_capacity' => 10,
                'floor' => 'Lantai 11',
                'company' => 'Holding Perkebunan',
                'regional' => 'Holding Perkebunan',
                'booking_date' => $targetDate,
                'start_time' => '08:00',
                'end_time' => '20:00',
                'title' => 'Talent Management',
                'division' => 'DIVISI STRATEGI DAN PENGEMBANGAN SDM',
                'meeting_type' => 'Rapat Internal',
                'status' => 'Disetujui',
                'participants_count' => 5,
                'pic_name' => 'PIC',
                'pic_phone' => '085157116389',
            ],
            [
                'external_id' => "DEMO-ONEGA-{$targetDate}-04",
                'room_name' => 'Ruang Rapat Ikhlas',
                'room_capacity' => 10,
                'floor' => 'Lantai 11',
                'company' => 'Holding Perkebunan',
                'regional' => 'Holding Perkebunan',
                'booking_date' => $targetDate,
                'start_time' => '08:00',
                'end_time' => '20:00',
                'title' => 'Pelaksanaan General Audit Laporan Keuangan Tahunan',
                'division' => 'DIVISI AKUNTANSI DAN PERPAJAKAN',
                'meeting_type' => 'Rapat Eksternal',
                'status' => 'Disetujui',
                'participants_count' => 10,
                'pic_name' => 'Khansa',
                'pic_phone' => '085930279453',
            ],
            [
                'external_id' => "DEMO-ONEGA-{$targetDate}-05",
                'room_name' => 'Ruang Rapat Sugar',
                'room_capacity' => 10,
                'floor' => 'Lantai 11',
                'company' => 'Holding Perkebunan',
                'regional' => 'Holding Perkebunan',
                'booking_date' => $targetDate,
                'start_time' => '08:00',
                'end_time' => '17:00',
                'title' => 'Check Point dan Koordinasi dengan Konsultan ITMA',
                'division' => 'DIVISI TRANSFORMASI BISNIS',
                'meeting_type' => 'Rapat Eksternal',
                'status' => 'Disetujui',
                'participants_count' => 10,
                'pic_name' => 'Dina',
                'pic_phone' => '081232997551',
            ],
            [
                'external_id' => "DEMO-ONEGA-{$targetDate}-06",
                'room_name' => 'Ruang Rapat Kompeten',
                'room_capacity' => 10,
                'floor' => 'Lantai 11',
                'company' => 'Holding Perkebunan',
                'regional' => 'Holding Perkebunan',
                'booking_date' => $targetDate,
                'start_time' => '08:00',
                'end_time' => '17:00',
                'title' => 'Rapat Koordinasi Pengamanan Gedung',
                'division' => 'DIVISI UMUM & PENGADAAN',
                'meeting_type' => 'Rapat Eksternal',
                'status' => 'Disetujui',
                'participants_count' => 15,
                'pic_name' => 'Heru',
                'pic_phone' => '089643258478',
            ],
        ];

        $created = 0;
        $updated = 0;

        DB::transaction(function () use ($sampleBookings, $now, &$created, &$updated) {
            foreach ($sampleBookings as $item) {
                $res = $this->upsertSingleBooking($item, $now, 'one_ga_demo');
                if ($res['action'] === 'created') {
                    $created++;
                } elseif ($res['action'] === 'updated') {
                    $updated++;
                }
            }
        });

        AuditLog::log(
            $user->id,
            'SIMULATE_ONE_GA_WEBHOOK',
            'MEETING_ROOM',
            "Admin menjalankan simulasi webhook ONE GA untuk tanggal {$targetDate} ({$created} baru, {$updated} diperbarui)."
        );

        return response()->json([
            'message' => "Simulasi webhook ONE GA berhasil dijalankan ({$created} jadwal dibuat, {$updated} diperbarui).",
            'date' => $targetDate,
            'created' => $created,
            'updated' => $updated,
            'synced_at' => $now->toIso8601String(),
        ]);
    }

    /**
     * Admin-only cleanup endpoint to delete only simulated demo bookings.
     */
    public function clearDemoData(Request $request)
    {
        self::ensureMeetingRoomSchema();

        $user = $request->user();
        if ($user->role !== 'admin') {
            return response()->json([
                'message' => 'Hanya Admin yang dapat membersihkan data simulasi.',
            ], 403);
        }

        $deleted = MeetingRoomBooking::where('source', 'one_ga_demo')
            ->orWhere('external_id', 'like', 'DEMO-ONEGA-%')
            ->delete();

        AuditLog::log(
            $user->id,
            'CLEAR_ONE_GA_DEMO',
            'MEETING_ROOM',
            "Admin menghapus {$deleted} data simulasi ruang rapat ONE GA."
        );

        return response()->json([
            'message' => $deleted > 0
                ? "{$deleted} data simulasi ruang rapat berhasil dihapus."
                : 'Tidak ada data simulasi yang perlu dihapus.',
            'deleted' => $deleted,
        ]);
    }

    private function upsertSingleBooking(array $item, Carbon $syncedAt, string $source = 'one_ga'): array
    {
        $externalId = $this->extractExternalId($item);
        $roomName = trim((string) ($item['room_name'] ?? $item['room'] ?? $item['ruangan'] ?? 'Ruang Rapat'));
        $bookingDate = $this->normalizeDate($item['booking_date'] ?? $item['tanggal'] ?? $item['date'] ?? null) ?: $syncedAt->toDateString();
        $startTime = $this->normalizeTime($item['start_time'] ?? $item['jam_mulai'] ?? null) ?? '08:00';
        $endTime = $this->normalizeTime($item['end_time'] ?? $item['jam_selesai'] ?? null) ?? '17:00';
        $title = trim((string) ($item['title'] ?? $item['agenda'] ?? $item['nama_rapat'] ?? $item['subject'] ?? 'Rapat'));

        $attributes = [
            'external_id' => $externalId,
            'room_name' => $roomName,
            'room_capacity' => $this->toIntOrNull($item['room_capacity'] ?? $item['capacity'] ?? $item['kapasitas'] ?? null),
            'floor' => $this->trimOrNull($item['floor'] ?? $item['lantai'] ?? null) ?? 'Lantai 11',
            'company' => $this->trimOrNull($item['company'] ?? $item['perusahaan'] ?? null),
            'regional' => $this->trimOrNull($item['regional'] ?? null),
            'booking_date' => $bookingDate,
            'start_time' => $startTime,
            'end_time' => $endTime,
            'title' => $title,
            'division' => $this->trimOrNull($item['division'] ?? $item['divisi'] ?? null),
            'meeting_type' => $this->normalizeMeetingType($item['meeting_type'] ?? $item['jenis_rapat'] ?? $item['type'] ?? null),
            'status' => $this->normalizeStatus($item['status'] ?? 'Disetujui'),
            'participants_count' => $this->toIntOrNull($item['participants_count'] ?? $item['peserta'] ?? $item['jumlah_peserta'] ?? null),
            'pic_name' => $this->trimOrNull($item['pic_name'] ?? $item['pic'] ?? null),
            'pic_phone' => $this->trimOrNull($item['pic_phone'] ?? $item['no_hp'] ?? $item['phone'] ?? null),
            'notes' => $this->trimOrNull($item['notes'] ?? $item['catatan'] ?? null),
            'source' => $source,
            'raw_payload' => $item,
            'synced_at' => $syncedAt,
        ];

        $existing = null;
        if ($externalId) {
            $existing = MeetingRoomBooking::where('external_id', $externalId)->first();
        }
        if (!$existing) {
            $existing = MeetingRoomBooking::whereDate('booking_date', $bookingDate)
                ->whereRaw('LOWER(TRIM(room_name)) = ?', [strtolower($roomName)])
                ->where('start_time', $startTime)
                ->whereRaw('LOWER(TRIM(title)) = ?', [strtolower($title)])
                ->first();
        }

        if ($existing) {
            $existing->update($attributes);
            return [
                'action' => 'updated',
                'external_id' => $externalId,
                'record' => $existing->fresh(),
            ];
        }

        $record = MeetingRoomBooking::create($attributes);
        return [
            'action' => 'created',
            'external_id' => $externalId,
            'record' => $record,
        ];
    }

    private function extractExternalId(array $item): ?string
    {
        $val = $item['external_id'] ?? $item['booking_id'] ?? $item['id'] ?? null;
        if ($val === null || trim((string) $val) === '') {
            return null;
        }
        return substr(trim((string) $val), 0, 120);
    }

    private function normalizeDate($value): ?string
    {
        if (!$value) {
            return null;
        }
        $str = trim((string) $value);
        if (preg_match('/^(\d{2})\/(\d{2})\/(\d{4})$/', $str, $m)) {
            return "{$m[3]}-{$m[2]}-{$m[1]}";
        }
        try {
            return Carbon::parse($str)->format('Y-m-d');
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function normalizeTime($value): ?string
    {
        if (!$value) {
            return null;
        }
        $str = str_replace('.', ':', trim((string) $value));
        if (preg_match('/^(\d{1,2}):(\d{2})/', $str, $m)) {
            return str_pad($m[1], 2, '0', STR_PAD_LEFT) . ':' . $m[2];
        }
        return null;
    }

    private function normalizeMeetingType($value): string
    {
        $clean = trim((string) ($value ?? ''));
        if ($clean === '') {
            return 'Rapat Internal';
        }
        $lower = strtolower($clean);
        if (str_contains($lower, 'eksternal') || str_contains($lower, 'external')) {
            return 'Rapat Eksternal';
        }
        if (str_contains($lower, 'internal')) {
            return 'Rapat Internal';
        }
        return $clean;
    }

    private function normalizeStatus($value): string
    {
        $clean = trim((string) ($value ?? ''));
        if ($clean === '') {
            return 'Disetujui';
        }
        $lower = strtolower($clean);
        return match ($lower) {
            'approved', 'disetujui' => 'Disetujui',
            'pending', 'waiting', 'menunggu' => 'Menunggu',
            'cancelled', 'canceled', 'dibatalkan', 'batal' => 'Dibatalkan',
            'rejected', 'ditolak' => 'Ditolak',
            default => $clean,
        };
    }

    private function trimOrNull($value): ?string
    {
        if ($value === null) {
            return null;
        }
        $clean = trim((string) $value);
        return $clean === '' ? null : $clean;
    }

    private function toIntOrNull($value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }
        return max(0, (int) $value);
    }
}
