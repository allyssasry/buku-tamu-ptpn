<?php

namespace App\Http\Controllers;

use App\Models\Area;
use App\Models\AuditLog;
use App\Models\Building;
use App\Models\Floor;
use App\Models\SecurityCheckItem;
use App\Models\SecurityCheckPhoto;
use App\Models\SecurityCheckSession;
use App\Models\SecurityOfficer;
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
            // Fast path: if latest schema columns exist, tables and seed data are already present.
            $itemColumns = Schema::getColumnListing('security_check_items');
            if (
                !empty($itemColumns) &&
                in_array('condition_status', $itemColumns, true) &&
                in_array('checked_by_name', $itemColumns, true) &&
                Schema::hasTable('security_check_sessions') &&
                Schema::hasTable('security_check_photos')
            ) {
                return;
            }

            $sessionsTableExisted = Schema::hasTable('security_check_sessions');
            if (!$sessionsTableExisted) {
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
                    $table->string('condition_status', 40)->nullable();
                    $table->text('description')->nullable();
                    $table->timestamp('checked_at')->nullable();
                    $table->string('checked_by_name', 150)->nullable();
                    $table->timestamps();
                });
            } else {
                if (!Schema::hasColumn('security_check_items', 'condition_status')) {
                    Schema::table('security_check_items', function ($table) {
                        $table->string('condition_status', 40)->nullable()->after('is_checked');
                    });
                }
                if (!Schema::hasColumn('security_check_items', 'checked_by_name')) {
                    Schema::table('security_check_items', function ($table) {
                        $table->string('checked_by_name', 150)->nullable()->after('checked_at');
                    });
                }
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

            if (!$sessionsTableExisted) {
                // Ensure Agro Plaza building exists and has initial floor checkpoints only on fresh install
                $agro = Building::where('name', 'Agro Plaza')->first();
                if (!$agro) {
                    $agro = Building::create([
                        'name' => 'Agro Plaza',
                        'code' => 'AGRO',
                        'address' => 'Gedung Agro Plaza, Setiabudi, Jakarta Selatan',
                        'description' => 'Gedung perkantoran Agro Plaza',
                        'active' => true,
                    ]);
                }

                $existingAgroFloorCount = Area::where('building_id', $agro->id)
                    ->whereIn('floor', array_keys(self::FLOOR_CHECKLIST_TEMPLATES))
                    ->count();

                if ($existingAgroFloorCount === 0) {
                    foreach (self::FLOOR_CHECKLIST_TEMPLATES as $floor => $locations) {
                        foreach ($locations as $locName) {
                            Area::create([
                                'building_id' => $agro->id,
                                'name' => $locName,
                                'floor' => $floor,
                                'description' => "Titik pemeriksaan Security Book - {$floor}",
                                'active' => true,
                            ]);
                        }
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
            $defaultOfficerName = $session->officer_name;
            $data['items'] = $session->items->map(function (SecurityCheckItem $item) use ($baseUrl, $defaultOfficerName) {
                return [
                    'id' => $item->id,
                    'session_id' => $item->session_id,
                    'area_id' => $item->area_id,
                    'location_name' => $item->location_name,
                    'sort_order' => (int) $item->sort_order,
                    'is_checked' => (bool) $item->is_checked,
                    'condition_status' => $item->condition_status ?: null,
                    'description' => $item->description ?? '',
                    'checked_at' => $item->checked_at,
                    'checked_by_name' => $item->checked_by_name ?: ($item->is_checked ? $defaultOfficerName : null),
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

        $activeFloors = collect();
        try {
            if (!Schema::hasTable('floors')) {
                FloorController::ensureFloorSchema();
            }
            $activeFloors = Floor::where('active', true)
                ->get(['id', 'building_id', 'name']);
        } catch (\Throwable $e) {
            $activeFloors = collect();
        }

        $activeAreasFloors = Area::where('active', true)
            ->whereNotNull('building_id')
            ->whereNotNull('floor')
            ->where('floor', '!=', '')
            ->get(['building_id', 'floor']);

        $floorsByBuilding = [];
        $allFloors = [];
        $allFloorsSeen = [];

        foreach ($buildings as $building) {
            $bId = (string) $building->id;
            $isAgro = stripos((string) $building->name, 'agro plaza') !== false;
            $collected = [];
            $seen = [];

            $pushFloor = function ($floorName) use (&$collected, &$seen, &$allFloors, &$allFloorsSeen) {
                $clean = trim((string) $floorName);
                if ($clean === '') {
                    return;
                }
                $key = strtolower($clean);
                if (!isset($seen[$key])) {
                    $seen[$key] = true;
                    $collected[] = $clean;
                }
                if (!isset($allFloorsSeen[$key])) {
                    $allFloorsSeen[$key] = true;
                    $allFloors[] = $clean;
                }
            };

            if ($isAgro) {
                foreach (self::DEFAULT_FLOORS as $defFloor) {
                    $pushFloor($defFloor);
                }
            }

            $buildingMasterFloors = $activeFloors
                ->where('building_id', $building->id)
                ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE);
            foreach ($buildingMasterFloors as $fl) {
                $pushFloor($fl->name);
            }

            $buildingAreaFloors = $activeAreasFloors
                ->where('building_id', $building->id)
                ->sortBy('floor', SORT_NATURAL | SORT_FLAG_CASE);
            foreach ($buildingAreaFloors as $ar) {
                $pushFloor($ar->floor);
            }

            $floorsByBuilding[$bId] = $collected;
        }

        foreach (self::DEFAULT_FLOORS as $defFloor) {
            $key = strtolower($defFloor);
            if (!isset($allFloorsSeen[$key])) {
                $allFloorsSeen[$key] = true;
                $allFloors[] = $defFloor;
            }
        }

        $defaultBuildingFloors = $agro
            ? ($floorsByBuilding[(string) $agro->id] ?? self::DEFAULT_FLOORS)
            : self::DEFAULT_FLOORS;

        $activeOfficers = collect();
        try {
            SecurityOfficerController::ensureOfficerSchema();
            $activeOfficers = SecurityOfficer::where('active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'badge_number', 'position']);
        } catch (\Throwable $e) {
            $activeOfficers = collect();
        }

        return response()->json([
            'buildings' => $buildings,
            'default_building_id' => $agro?->id,
            'floors' => !empty($defaultBuildingFloors) ? $defaultBuildingFloors : self::DEFAULT_FLOORS,
            'floors_by_building' => $floorsByBuilding,
            'all_floors' => $allFloors,
            'officers' => $activeOfficers,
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
            'officer_name' => 'required|string|max:150',
            'shift' => 'nullable|string|max:100',
            'notes' => 'nullable|string',
        ], [
            'officer_name.required' => 'Nama petugas jaga wajib diisi.',
        ]);

        $building = Building::findOrFail($validated['building_id']);
        $floor = trim($validated['floor']);
        $officerName = trim($validated['officer_name']);
        $now = Carbon::now();
        $autoTimestampLabel = $now->format('d/m/Y H:i') . ' WIB';

        // Build ordered locations from active Master Areas for this building & floor,
        // prioritizing the official Agro Plaza template order while also including any custom areas added by Admin.
        $dbAreas = Area::where('building_id', $building->id)
            ->whereRaw('LOWER(TRIM(floor)) = ?', [strtolower($floor)])
            ->where('active', true)
            ->orderBy('name')
            ->get();

        $isAgroPlaza = stripos((string) $building->name, 'agro plaza') !== false;
        $templateOrder = $isAgroPlaza ? (self::FLOOR_CHECKLIST_TEMPLATES[$floor] ?? []) : [];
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

        if (empty($locationEntries)) {
            return response()->json([
                'message' => "Belum ada area aktif pada {$floor} di gedung {$building->name}. Silakan tambahkan area terlebih dahulu pada menu Master Area Gedung."
            ], 422);
        }

        $session = DB::transaction(function () use ($building, $floor, $officerName, $autoTimestampLabel, $validated, $user, $now, $locationEntries) {
            $session = SecurityCheckSession::create([
                'building_id' => $building->id,
                'building_name' => $building->name,
                'floor' => $floor,
                'security_id' => $user->id,
                'officer_name' => $officerName,
                'shift' => !empty($validated['shift']) ? trim($validated['shift']) : $autoTimestampLabel,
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
                    'condition_status' => null,
                    'description' => null,
                    'checked_at' => null,
                    'checked_by_name' => null,
                ]);
            }

            AuditLog::log(
                $user->id,
                'CREATE_SECURITY_CHECKLIST',
                'SECURITY_BOOK',
                "Sesi checklist #{$session->id} dimulai oleh {$officerName} ({$building->name} - {$floor}, {$autoTimestampLabel})."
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
            'save_inspection' => 'sometimes|boolean',
            'condition_status' => 'nullable|string|in:Aman,Perlu Perhatian,Insiden',
            'description' => 'nullable|string',
        ]);

        $saveInspection = $request->boolean('save_inspection', false);

        $nextCondition = array_key_exists('condition_status', $validated)
            ? (!empty($validated['condition_status']) ? $validated['condition_status'] : null)
            : ($item->condition_status ?: null);

        $nextDescription = array_key_exists('description', $validated)
            ? $validated['description']
            : $item->description;

        $updateData = [];
        if (array_key_exists('condition_status', $validated)) {
            $updateData['condition_status'] = $nextCondition;
        }
        if (array_key_exists('description', $validated)) {
            $updateData['description'] = $nextDescription;
        }

        if ($saveInspection || $request->boolean('is_checked', false)) {
            if (empty($nextCondition)) {
                return response()->json([
                    'message' => 'Pilih kondisi pemeriksaan (Aman, Perlu Perhatian, atau Insiden) terlebih dahulu.',
                ], 422);
            }

            if (in_array($nextCondition, ['Perlu Perhatian', 'Insiden'], true) && trim((string) $nextDescription) === '') {
                return response()->json([
                    'message' => "Untuk kondisi {$nextCondition}, uraian pemeriksaan wajib diisi.",
                ], 422);
            }

            $updateData['condition_status'] = $nextCondition;
            $updateData['is_checked'] = true;
            $updateData['checked_at'] = Carbon::now();
            $updateData['checked_by_name'] = $session->officer_name ?: $user->name;
        } elseif (array_key_exists('is_checked', $validated) && !$validated['is_checked']) {
            $updateData['is_checked'] = false;
            $updateData['checked_at'] = null;
            $updateData['checked_by_name'] = null;
        } elseif (
            $item->is_checked &&
            in_array($nextCondition, ['Perlu Perhatian', 'Insiden'], true) &&
            trim((string) $nextDescription) === ''
        ) {
            return response()->json([
                'message' => "Untuk kondisi {$nextCondition}, uraian pemeriksaan wajib diisi.",
            ], 422);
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
            'message' => $item->is_checked
                ? 'Hasil pemeriksaan lokasi tersimpan dan ditandai Sudah Diperiksa.'
                : 'Draf pemeriksaan lokasi tersimpan.',
            'checked_items' => $checkedCount,
            'total_items' => $totalCount,
            'item' => [
                'id' => $item->id,
                'session_id' => $item->session_id,
                'area_id' => $item->area_id,
                'location_name' => $item->location_name,
                'sort_order' => (int) $item->sort_order,
                'is_checked' => (bool) $item->is_checked,
                'condition_status' => $item->condition_status ?: null,
                'description' => $item->description ?? '',
                'checked_at' => $item->checked_at,
                'checked_by_name' => $item->checked_by_name ?: $session->officer_name,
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
        $incompleteCount = $session->items()
            ->where(function ($q) {
                $q->where('is_checked', false)
                  ->orWhereNull('condition_status')
                  ->orWhere('condition_status', '');
            })
            ->count();

        if ($incompleteCount > 0) {
            return response()->json([
                'message' => "Masih terdapat {$incompleteCount} lokasi yang belum diperiksa. Silakan selesaikan seluruh checklist sebelum mengakhiri pemeriksaan.",
            ], 422);
        }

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
        $user = $request->user();
        if (!in_array($user->role, ['security', 'admin'], true)) {
            return response()->json([
                'message' => 'Hanya Admin atau petugas berwenang yang dapat menghapus sesi pemeriksaan.'
            ], 403);
        }

        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|distinct',
        ]);

        $ids = array_values(array_unique(array_map('intval', $validated['ids'])));
        $existingIds = SecurityCheckSession::whereIn('id', $ids)->pluck('id')->all();
        if (empty($existingIds)) {
            return response()->json([
                'message' => 'Sesi pemeriksaan yang dipilih tidak ditemukan.',
            ], 422);
        }

        $deletedCount = DB::transaction(function () use ($existingIds, $user) {
            $itemIds = SecurityCheckItem::whereIn('session_id', $existingIds)->pluck('id');
            if ($itemIds->isNotEmpty()) {
                SecurityCheckPhoto::whereIn('check_item_id', $itemIds)->delete();
                SecurityCheckItem::whereIn('id', $itemIds)->delete();
            }

            $count = SecurityCheckSession::whereIn('id', $existingIds)->delete();

            $idLabels = implode(', ', array_map(fn ($id) => "#{$id}", $existingIds));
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
            'deleted_ids' => $existingIds,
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
