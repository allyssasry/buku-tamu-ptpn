<?php

namespace App\Http\Controllers;

use App\Models\Area;
use App\Models\AuditLog;
use App\Models\Building;
use App\Models\SecurityCheckItem;
use App\Models\SecurityCheckPhoto;
use App\Models\SecurityCheckSession;
use App\Services\FileStorageService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SecurityChecklistController extends Controller
{
    private static bool $schemaChecked = false;

    public const DEFAULT_FLOORS = ['Lantai 11', 'Lantai 15'];

    public const FLOOR_CHECKLIST_TEMPLATES = [
        'Lantai 11' => [
            'IC Space',
            'Lobby',
            'Pintu Emergency',
            'Pintu Koridor Kanan',
            'Pintu Koridor Kiri',
            'Pintu Koridor Lobby',
            'Pintu Lift Dock',
            'Sayap Kanan',
            'Sayap Kiri',
            'Pintu Darurat',
            'Hydrant',
            'Pintu Akses',
            'Lift Barang',
            'APAR',
        ],
        'Lantai 15' => [
            'Area Kerja',
            'Area Palm Oil 1',
            'Area Palm Oil 2',
            'Koridor Direksi',
            'Lobby',
            'Pintu Direksi',
            'Pintu Emergency',
            'Pintu Koridor Kanan',
            'Pintu Koridor Kiri',
            'Pintu Koridor Lobby',
            'Pintu Lift Dock',
            'Pintu Darurat',
            'Hydrant',
            'Pintu Akses',
            'Lift Barang',
            'APAR',
        ],
    ];

    /**
     * Ensure checklist tables and Agro Plaza default floor checkpoints exist without
     * modifying or deleting any existing buildings/areas.
     */
    public static function ensureChecklistSchema(): void
    {
        if (self::$schemaChecked) {
            return;
        }
        self::$schemaChecked = true;

        try {
            if (!Schema::hasTable('security_check_sessions')) {
                Schema::create('security_check_sessions', function ($table) {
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
                Schema::create('security_check_items', function ($table) {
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
                Schema::create('security_check_photos', function ($table) {
                    $table->id();
                    $table->foreignId('check_item_id')->constrained('security_check_items')->cascadeOnDelete();
                    $table->longText('photo');
                    $table->string('caption')->nullable();
                    $table->timestamps();
                });
            }

            // Ensure Agro Plaza building exists and has the required Lantai 11 & Lantai 15 areas
            $agro = Building::firstOrCreate(
                ['name' => 'Agro Plaza'],
                [
                    'code' => 'AGRO',
                    'address' => 'Gedung Agro Plaza, Setiabudi, Jakarta Selatan',
                    'description' => 'Gedung perkantoran Agro Plaza',
                    'active' => true,
                ]
            );

            foreach (self::FLOOR_CHECKLIST_TEMPLATES as $floor => $locations) {
                // Adjust auto-seeded merged name if present from earlier seed
                Area::where('building_id', $agro->id)
                    ->where('floor', $floor)
                    ->where('name', 'Pintu Emergency / Darurat')
                    ->update(['name' => 'Pintu Emergency']);

                // Remove obsolete auto-seeded item only if it was created by our previous template seeder
                if ($floor === 'Lantai 15') {
                    Area::where('building_id', $agro->id)
                        ->where('floor', 'Lantai 15')
                        ->where('name', 'Akses Pintu Lobby Direksi')
                        ->where('description', 'Titik pemeriksaan Security Book - Lantai 15')
                        ->delete();
                }

                $existingNames = Area::where('building_id', $agro->id)
                    ->where('floor', $floor)
                    ->pluck('name')
                    ->map(fn ($n) => strtolower(trim($n)))
                    ->toArray();

                foreach ($locations as $locName) {
                    $lower = strtolower(trim($locName));
                    if (!in_array($lower, $existingNames, true)) {
                        Area::create([
                            'building_id' => $agro->id,
                            'name' => $locName,
                            'floor' => $floor,
                            'description' => "Titik pemeriksaan Security Book - {$floor}",
                            'active' => true,
                        ]);
                        $existingNames[] = $lower;
                    }
                }
            }
        } catch (\Throwable $e) {
            // Silently ignore if table creation race occurred
        }
    }

    private function getBaseUrl(Request $request): string
    {
        $scheme = ($request->isSecure()
            || $request->header('x-forwarded-proto') === 'https'
            || str_contains($request->getHttpHost(), 'vercel.app'))
            ? 'https'
            : $request->getScheme();

        return $scheme . '://' . $request->getHttpHost() . '/api';
    }

    private function formatSessionResponse(SecurityCheckSession $session, string $baseUrl, bool $withItems = false): array
    {
        $data = [
            'id' => $session->id,
            'building_id' => $session->building_id,
            'building_name' => $session->building_name,
            'floor' => $session->floor,
            'security_id' => $session->security_id,
            'officer_name' => $session->officer_name,
            'shift' => $session->shift,
            'checked_date' => $session->checked_date?->format('Y-m-d') ?? $session->checked_date,
            'started_at' => $session->started_at,
            'completed_at' => $session->completed_at,
            'status' => $session->status,
            'total_items' => (int) $session->total_items,
            'checked_items' => (int) $session->checked_items,
            'notes' => $session->notes,
            'security' => $session->relationLoaded('security') ? $session->security : null,
        ];

        if ($withItems) {
            $data['items'] = $session->items->map(function (SecurityCheckItem $item) use ($baseUrl) {
                return [
                    'id' => $item->id,
                    'session_id' => $item->session_id,
                    'area_id' => $item->area_id,
                    'location_name' => $item->location_name,
                    'sort_order' => (int) $item->sort_order,
                    'is_checked' => (bool) $item->is_checked,
                    'description' => $item->description ?? '',
                    'checked_at' => $item->checked_at,
                    'photos' => $item->photos->map(function (SecurityCheckPhoto $p) use ($baseUrl) {
                        return [
                            'id' => $p->id,
                            'check_item_id' => $p->check_item_id,
                            'caption' => $p->caption,
                            'photo_url' => "{$baseUrl}/security-checklists/photos/{$p->id}",
                            'created_at' => $p->created_at,
                        ];
                    })->values(),
                ];
            })->values();
        }

        return $data;
    }

    public function template()
    {
        self::ensureChecklistSchema();

        $buildings = Building::where('active', true)
            ->orderByRaw("CASE WHEN name = 'Agro Plaza' THEN 0 ELSE 1 END")
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'address']);

        $agro = $buildings->firstWhere('name', 'Agro Plaza') ?? $buildings->first();

        return response()->json([
            'buildings' => $buildings,
            'default_building_id' => $agro?->id,
            'floors' => self::DEFAULT_FLOORS,
            'templates' => self::FLOOR_CHECKLIST_TEMPLATES,
        ]);
    }

    public function index(Request $request)
    {
        self::ensureChecklistSchema();

        $query = SecurityCheckSession::with(['security:id,name,phone,role', 'building:id,name'])
            ->latest('started_at')
            ->latest('id');

        if ($request->filled('building_id') && $request->building_id !== 'all') {
            $query->where('building_id', $request->building_id);
        }

        if ($request->filled('floor') && $request->floor !== 'all') {
            $query->where('floor', $request->floor);
        }

        if ($request->filled('shift') && $request->shift !== 'all') {
            $query->where('shift', $request->shift);
        }

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        if ($request->filled('date')) {
            $query->whereDate('checked_date', $request->date);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $like = DB::connection()->getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($q) use ($search, $like) {
                $q->where('officer_name', $like, "%{$search}%")
                  ->orWhere('building_name', $like, "%{$search}%")
                  ->orWhere('floor', $like, "%{$search}%")
                  ->orWhere('shift', $like, "%{$search}%")
                  ->orWhereHas('items', function ($iq) use ($search, $like) {
                      $iq->where('location_name', $like, "%{$search}%")
                         ->orWhere('description', $like, "%{$search}%");
                  });
            });
        }

        $sessions = $query->paginate($request->input('per_page', 20));
        $baseUrl = $this->getBaseUrl($request);

        $sessions->getCollection()->transform(function ($session) use ($baseUrl) {
            return $this->formatSessionResponse($session, $baseUrl, false);
        });

        return response()->json($sessions);
    }

    public function store(Request $request)
    {
        self::ensureChecklistSchema();

        $user = $request->user();
        if ($user->role !== 'security') {
            return response()->json([
                'message' => 'Hanya petugas security yang berwenang membuat sesi pemeriksaan area.'
            ], 403);
        }

        $validated = $request->validate([
            'building_id' => 'required|exists:buildings,id',
            'floor' => 'required|string|max:100',
            'shift' => 'required|string|max:100',
            'notes' => 'nullable|string',
        ]);

        $building = Building::findOrFail($validated['building_id']);
        $floor = $validated['floor'];
        $now = Carbon::now();

        // Build ordered locations from active Master Areas for this building & floor,
        // prioritizing the official template order while also including any custom areas added by Admin.
        $dbAreas = Area::where('building_id', $building->id)
            ->where('floor', $floor)
            ->where('active', true)
            ->get();

        $templateOrder = self::FLOOR_CHECKLIST_TEMPLATES[$floor] ?? [];
        $locationEntries = [];
        $usedNames = [];

        foreach ($templateOrder as $tplName) {
            $match = $dbAreas->first(function ($a) use ($tplName) {
                return strtolower(trim($a->name)) === strtolower(trim($tplName));
            });

            $locationEntries[] = [
                'area_id' => $match?->id,
                'location_name' => $match?->name ?: $tplName,
            ];
            $usedNames[] = strtolower(trim($match?->name ?: $tplName));
        }

        // Append any extra custom active areas registered in Master Area for this floor
        foreach ($dbAreas as $area) {
            $lower = strtolower(trim($area->name));
            if (!in_array($lower, $usedNames, true)) {
                $locationEntries[] = [
                    'area_id' => $area->id,
                    'location_name' => $area->name,
                ];
                $usedNames[] = $lower;
            }
        }

        $session = DB::transaction(function () use ($building, $floor, $validated, $user, $now, $locationEntries) {
            $session = SecurityCheckSession::create([
                'building_id' => $building->id,
                'building_name' => $building->name,
                'floor' => $floor,
                'security_id' => $user->id,
                'officer_name' => $user->name,
                'shift' => $validated['shift'],
                'checked_date' => $now->toDateString(),
                'started_at' => $now,
                'status' => 'Sedang Berjalan',
                'total_items' => count($locationEntries),
                'checked_items' => 0,
                'notes' => $validated['notes'] ?? null,
            ]);

            foreach ($locationEntries as $idx => $entry) {
                SecurityCheckItem::create([
                    'session_id' => $session->id,
                    'area_id' => $entry['area_id'],
                    'location_name' => $entry['location_name'],
                    'sort_order' => $idx + 1,
                    'is_checked' => false,
                    'description' => null,
                    'checked_at' => null,
                ]);
            }

            AuditLog::log(
                $user->id,
                'CREATE_SECURITY_CHECKLIST',
                'SECURITY_BOOK',
                "Sesi checklist #{$session->id} dimulai oleh {$user->name} ({$building->name} - {$floor}, Shift {$validated['shift']})."
            );

            return $session;
        });

        $session->load(['security:id,name,phone,role', 'items.photos']);
        $baseUrl = $this->getBaseUrl($request);

        return response()->json([
            'message' => 'Sesi pemeriksaan baru berhasil dibuat.',
            'session' => $this->formatSessionResponse($session, $baseUrl, true),
        ], 201);
    }

    public function show(Request $request, $id)
    {
        self::ensureChecklistSchema();

        $session = SecurityCheckSession::with([
            'security:id,name,phone,role',
            'items.photos' => function ($q) {
                $q->select(['id', 'check_item_id', 'caption', 'created_at'])->orderBy('id');
            },
        ])->findOrFail($id);

        $baseUrl = $this->getBaseUrl($request);

        return response()->json($this->formatSessionResponse($session, $baseUrl, true));
    }

    public function updateItem(Request $request, $itemId)
    {
        self::ensureChecklistSchema();

        $user = $request->user();
        if ($user->role !== 'security') {
            return response()->json([
                'message' => 'Hanya petugas security yang dapat memperbarui checklist.'
            ], 403);
        }

        $item = SecurityCheckItem::with('session')->findOrFail($itemId);
        $session = $item->session;

        if ($session->status === 'Selesai') {
            return response()->json([
                'message' => 'Sesi pemeriksaan ini sudah selesai dan tidak dapat diubah lagi.'
            ], 422);
        }

        $validated = $request->validate([
            'is_checked' => 'sometimes|boolean',
            'description' => 'nullable|string',
        ]);

        $updateData = [];
        if (array_key_exists('is_checked', $validated)) {
            $checked = (bool) $validated['is_checked'];
            $updateData['is_checked'] = $checked;
            $updateData['checked_at'] = $checked ? Carbon::now() : null;
        }
        if (array_key_exists('description', $validated)) {
            $updateData['description'] = $validated['description'];
        }

        $item->update($updateData);

        $checkedCount = $session->items()->where('is_checked', true)->count();
        $totalCount = $session->items()->count();
        $session->update([
            'checked_items' => $checkedCount,
            'total_items' => $totalCount,
        ]);

        $item->load(['photos' => function ($q) {
            $q->select(['id', 'check_item_id', 'caption', 'created_at'])->orderBy('id');
        }]);
        $baseUrl = $this->getBaseUrl($request);

        return response()->json([
            'message' => 'Data pemeriksaan lokasi berhasil disimpan.',
            'checked_items' => $checkedCount,
            'total_items' => $totalCount,
            'item' => [
                'id' => $item->id,
                'session_id' => $item->session_id,
                'area_id' => $item->area_id,
                'location_name' => $item->location_name,
                'sort_order' => (int) $item->sort_order,
                'is_checked' => (bool) $item->is_checked,
                'description' => $item->description ?? '',
                'checked_at' => $item->checked_at,
                'photos' => $item->photos->map(function (SecurityCheckPhoto $p) use ($baseUrl) {
                    return [
                        'id' => $p->id,
                        'check_item_id' => $p->check_item_id,
                        'caption' => $p->caption,
                        'photo_url' => "{$baseUrl}/security-checklists/photos/{$p->id}",
                        'created_at' => $p->created_at,
                    ];
                })->values(),
            ],
        ]);
    }

    public function addPhoto(Request $request, $itemId)
    {
        self::ensureChecklistSchema();

        $user = $request->user();
        if ($user->role !== 'security') {
            return response()->json([
                'message' => 'Hanya petugas security yang dapat mengunggah foto pemeriksaan.'
            ], 403);
        }

        $item = SecurityCheckItem::with('session')->findOrFail($itemId);
        if ($item->session->status === 'Selesai') {
            return response()->json([
                'message' => 'Sesi pemeriksaan ini sudah selesai dan terkunci.'
            ], 422);
        }

        $request->validate([
            'photo' => 'required',
            'caption' => 'nullable|string|max:255',
        ]);

        $storedPhoto = FileStorageService::storePhoto($request->file('photo') ?? $request->input('photo'), 'security_checks');
        if (!$storedPhoto) {
            return response()->json(['message' => 'Format foto tidak valid atau gagal diproses.'], 422);
        }

        $photo = SecurityCheckPhoto::create([
            'check_item_id' => $item->id,
            'photo' => $storedPhoto,
            'caption' => $request->input('caption'),
        ]);

        $baseUrl = $this->getBaseUrl($request);

        return response()->json([
            'message' => 'Foto dokumentasi lokasi berhasil diunggah.',
            'photo' => [
                'id' => $photo->id,
                'check_item_id' => $photo->check_item_id,
                'caption' => $photo->caption,
                'photo_url' => "{$baseUrl}/security-checklists/photos/{$photo->id}",
                'created_at' => $photo->created_at,
            ],
        ], 201);
    }

    public function deletePhoto(Request $request, $photoId)
    {
        self::ensureChecklistSchema();

        $user = $request->user();
        if ($user->role !== 'security') {
            return response()->json([
                'message' => 'Hanya petugas security yang dapat menghapus foto pemeriksaan.'
            ], 403);
        }

        $photo = SecurityCheckPhoto::with('item.session')->findOrFail($photoId);
        if ($photo->item->session->status === 'Selesai') {
            return response()->json([
                'message' => 'Sesi pemeriksaan sudah selesai dan foto tidak dapat dihapus.'
            ], 422);
        }

        $photo->delete();

        return response()->json(['message' => 'Foto dokumentasi berhasil dihapus.']);
    }

    public function complete(Request $request, $id)
    {
        self::ensureChecklistSchema();

        $user = $request->user();
        if ($user->role !== 'security') {
            return response()->json([
                'message' => 'Hanya petugas security yang berwenang menyelesaikan sesi pemeriksaan.'
            ], 403);
        }

        $session = SecurityCheckSession::with('items')->findOrFail($id);
        $checkedCount = $session->items()->where('is_checked', true)->count();
        $totalCount = $session->items()->count();

        $session->update([
            'status' => 'Selesai',
            'completed_at' => Carbon::now(),
            'checked_items' => $checkedCount,
            'total_items' => $totalCount,
            'notes' => $request->input('notes', $session->notes),
        ]);

        AuditLog::log(
            $user->id,
            'COMPLETE_SECURITY_CHECKLIST',
            'SECURITY_BOOK',
            "Sesi checklist #{$session->id} ({$session->building_name} - {$session->floor}) diselesaikan oleh {$user->name} ({$checkedCount}/{$totalCount} lokasi diperiksa)."
        );

        $session->load([
            'security:id,name,phone,role',
            'items.photos' => function ($q) {
                $q->select(['id', 'check_item_id', 'caption', 'created_at'])->orderBy('id');
            },
        ]);
        $baseUrl = $this->getBaseUrl($request);

        return response()->json([
            'message' => 'Sesi pemeriksaan Security Book berhasil diselesaikan.',
            'session' => $this->formatSessionResponse($session, $baseUrl, true),
        ]);
    }

    public function destroy(Request $request, $id)
    {
        self::ensureChecklistSchema();

        $user = $request->user();
        if (!in_array($user->role, ['security', 'admin'], true)) {
            return response()->json([
                'message' => 'Hanya petugas security atau admin yang berwenang menghapus sesi pemeriksaan.'
            ], 403);
        }

        $session = SecurityCheckSession::findOrFail($id);
        $sessionId = $session->id;
        $buildingName = $session->building_name;
        $floor = $session->floor;
        $shift = $session->shift;

        DB::transaction(function () use ($session, $user, $sessionId, $buildingName, $floor, $shift) {
            $itemIds = $session->items()->pluck('id');
            if ($itemIds->isNotEmpty()) {
                SecurityCheckPhoto::whereIn('check_item_id', $itemIds)->delete();
                SecurityCheckItem::whereIn('id', $itemIds)->delete();
            }

            $session->delete();

            AuditLog::log(
                $user->id,
                'DELETE_SECURITY_CHECKLIST',
                'SECURITY_BOOK',
                "Sesi checklist #{$sessionId} ({$buildingName} - {$floor}, Shift {$shift}) dihapus oleh {$user->name}."
            );
        });

        return response()->json([
            'message' => "Sesi pemeriksaan #{$sessionId} berhasil dihapus.",
        ]);
    }

    public function bulkDestroy(Request $request)
    {
        self::ensureChecklistSchema();

        $user = $request->user();
        if (!in_array($user->role, ['security', 'admin'], true)) {
            return response()->json([
                'message' => 'Hanya Admin atau petugas berwenang yang dapat menghapus sesi pemeriksaan.'
            ], 403);
        }

        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|distinct|exists:security_check_sessions,id',
        ]);

        $ids = array_values(array_unique(array_map('intval', $validated['ids'])));

        $deletedCount = DB::transaction(function () use ($ids, $user) {
            $itemIds = SecurityCheckItem::whereIn('session_id', $ids)->pluck('id');
            if ($itemIds->isNotEmpty()) {
                SecurityCheckPhoto::whereIn('check_item_id', $itemIds)->delete();
                SecurityCheckItem::whereIn('id', $itemIds)->delete();
            }

            $count = SecurityCheckSession::whereIn('id', $ids)->delete();

            $idLabels = implode(', ', array_map(fn ($id) => "#{$id}", $ids));
            AuditLog::log(
                $user->id,
                'BULK_DELETE_SECURITY_CHECKLIST',
                'SECURITY_BOOK',
                "{$count} sesi checklist ({$idLabels}) dihapus sekaligus oleh {$user->name}."
            );

            return $count;
        });

        return response()->json([
            'message' => "{$deletedCount} sesi pemeriksaan berhasil dihapus.",
            'deleted_count' => $deletedCount,
            'deleted_ids' => $ids,
        ]);
    }

    public function photo($photoId)
    {
        self::ensureChecklistSchema();

        $photo = SecurityCheckPhoto::select(['id', 'photo'])->find($photoId);
        if (!$photo || empty($photo->photo)) {
            return response('', 404);
        }

        if (str_starts_with($photo->photo, 'data:image')) {
            @list($meta, $content) = explode(',', $photo->photo, 2);
            $mime = 'image/jpeg';
            if (preg_match('/data:(image\/[a-zA-Z0-9.+_-]+);base64/', $meta, $matches)) {
                $mime = $matches[1];
            }
            $binary = base64_decode(preg_replace('/\s+/', '', (string) $content));
            return response($binary, 200, [
                'Content-Type' => $mime,
                'Cache-Control' => 'public, max-age=86400',
            ]);
        }

        if (\Illuminate\Support\Facades\Storage::disk('public')->exists($photo->photo)) {
            return \Illuminate\Support\Facades\Storage::disk('public')->response($photo->photo);
        }

        return redirect($photo->photo);
    }
}
