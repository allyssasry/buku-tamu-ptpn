<?php

namespace App\Http\Controllers;

use App\Models\Area;
use App\Models\AuditLog;
use App\Models\Building;
use App\Models\Floor;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class FloorController extends Controller
{
    private static bool $schemaChecked = false;

    /**
     * Ensure the floors table exists and is seeded from existing areas/buildings once.
     */
    public static function ensureFloorSchema(): void
    {
        if (self::$schemaChecked) {
            return;
        }
        self::$schemaChecked = true;

        try {
            if (!Schema::hasTable('floors')) {
                Schema::create('floors', function ($table) {
                    $table->id();
                    $table->foreignId('building_id')->constrained('buildings')->cascadeOnDelete();
                    $table->string('name');
                    $table->text('description')->nullable();
                    $table->boolean('active')->default(true);
                    $table->timestamps();
                });
            }

            if (Floor::count() === 0) {
                SecurityChecklistController::ensureChecklistSchema();

                $distinctFloors = Area::whereNotNull('building_id')
                    ->whereNotNull('floor')
                    ->where('floor', '!=', '')
                    ->select('building_id', 'floor')
                    ->distinct()
                    ->get();

                $seen = [];
                foreach ($distinctFloors as $row) {
                    $name = trim($row->floor);
                    $key = $row->building_id . '|' . strtolower($name);
                    if ($name === '' || isset($seen[$key])) {
                        continue;
                    }
                    $seen[$key] = true;
                    Floor::create([
                        'building_id' => $row->building_id,
                        'name' => $name,
                        'description' => "Tingkat {$name}",
                        'active' => true,
                    ]);
                }

                // Ensure Agro Plaza defaults exist even on fresh install
                $agro = Building::where('name', 'Agro Plaza')->first();
                if ($agro) {
                    foreach (['Lantai 11', 'Lantai 15', 'Lantai 16'] as $defaultFloor) {
                        $key = $agro->id . '|' . strtolower($defaultFloor);
                        if (!isset($seen[$key])) {
                            $seen[$key] = true;
                            Floor::create([
                                'building_id' => $agro->id,
                                'name' => $defaultFloor,
                                'description' => "Tingkat {$defaultFloor} - {$agro->name}",
                                'active' => true,
                            ]);
                        }
                    }
                }
            }
        } catch (\Throwable $e) {
            // Silently ignore schema creation races
        }
    }

    public function index(Request $request)
    {
        self::ensureFloorSchema();

        $query = Floor::with('building');

        if ($request->boolean('active_only', false)) {
            $query->where('active', true);
        }

        if ($request->filled('building_id') && $request->building_id !== 'all') {
            $query->where('building_id', $request->building_id);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $like = DB::connection()->getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($q) use ($search, $like) {
                $q->where('name', $like, "%{$search}%")
                  ->orWhere('description', $like, "%{$search}%")
                  ->orWhereHas('building', function ($bq) use ($search, $like) {
                      $bq->where('name', $like, "%{$search}%");
                  });
            });
        }

        $floors = $query->get();

        // Count linked areas in a single query
        $areaCounts = Area::select('building_id', 'floor', DB::raw('COUNT(*) as total'))
            ->groupBy('building_id', 'floor')
            ->get()
            ->mapWithKeys(fn ($r) => [($r->building_id . '|' . strtolower(trim($r->floor))) => (int) $r->total]);

        $floors->transform(function (Floor $floor) use ($areaCounts) {
            $key = $floor->building_id . '|' . strtolower(trim($floor->name));
            $floor->areas_count = $areaCounts->get($key, 0);
            return $floor;
        });

        // Sort by building name then natural floor order (e.g., Lantai G, Lantai 2, Lantai 11, Lantai 15)
        $sorted = $floors->sort(function (Floor $a, Floor $b) {
            $bCmp = strcasecmp($a->building?->name ?? '', $b->building?->name ?? '');
            if ($bCmp !== 0) {
                return $bCmp;
            }
            return strnatcasecmp($a->name, $b->name);
        })->values();

        return response()->json($sorted);
    }

    public function store(Request $request)
    {
        self::ensureFloorSchema();

        if ($request->user()?->role !== 'admin') {
            return response()->json(['message' => 'Hanya Admin yang berwenang menambah data Master Lantai.'], 403);
        }

        $validated = $request->validate([
            'building_id' => 'required|exists:buildings,id',
            'name' => 'required|string|max:100',
            'description' => 'nullable|string',
            'active' => 'boolean',
        ]);

        $name = trim($validated['name']);
        $exists = Floor::where('building_id', $validated['building_id'])
            ->whereRaw('LOWER(name) = ?', [strtolower($name)])
            ->exists();

        if ($exists) {
            return response()->json([
                'message' => "Lantai \"{$name}\" sudah terdaftar pada gedung yang dipilih."
            ], 422);
        }

        $floor = Floor::create([
            'building_id' => $validated['building_id'],
            'name' => $name,
            'description' => $request->description,
            'active' => $request->boolean('active', true),
        ]);

        $floor->load('building');
        $floor->areas_count = Area::where('building_id', $floor->building_id)
            ->whereRaw('LOWER(floor) = ?', [strtolower($floor->name)])
            ->count();

        AuditLog::log(
            $request->user()?->id,
            'CREATE_FLOOR',
            'FLOOR',
            "Penambahan master lantai baru: {$floor->name} pada gedung {$floor->building?->name}."
        );

        return response()->json([
            'message' => 'Data lantai berhasil ditambahkan.',
            'floor' => $floor,
        ], 201);
    }

    public function update(Request $request, $id)
    {
        self::ensureFloorSchema();

        if ($request->user()?->role !== 'admin') {
            return response()->json(['message' => 'Hanya Admin yang berwenang mengubah data Master Lantai.'], 403);
        }

        $floor = Floor::findOrFail($id);

        $validated = $request->validate([
            'building_id' => 'sometimes|required|exists:buildings,id',
            'name' => 'sometimes|required|string|max:100',
            'description' => 'nullable|string',
            'active' => 'boolean',
        ]);

        $newBuildingId = (int) ($validated['building_id'] ?? $floor->building_id);
        $newName = trim($validated['name'] ?? $floor->name);

        $duplicate = Floor::where('building_id', $newBuildingId)
            ->whereRaw('LOWER(name) = ?', [strtolower($newName)])
            ->where('id', '!=', $id)
            ->exists();

        if ($duplicate) {
            return response()->json([
                'message' => "Lantai \"{$newName}\" sudah terdaftar pada gedung yang dipilih."
            ], 422);
        }

        $oldBuildingId = (int) $floor->building_id;
        $oldName = $floor->name;

        DB::transaction(function () use ($floor, $newBuildingId, $newName, $request, $oldBuildingId, $oldName) {
            $floor->update([
                'building_id' => $newBuildingId,
                'name' => $newName,
                'description' => $request->has('description') ? $request->description : $floor->description,
                'active' => $request->has('active') ? $request->boolean('active') : $floor->active,
            ]);

            // Keep linked Master Areas synchronized when floor name or building changes
            if ($oldBuildingId !== $newBuildingId || strcasecmp($oldName, $newName) !== 0) {
                Area::where('building_id', $oldBuildingId)
                    ->where('floor', $oldName)
                    ->update([
                        'building_id' => $newBuildingId,
                        'floor' => $newName,
                    ]);
            }
        });

        $floor->load('building');
        $floor->areas_count = Area::where('building_id', $floor->building_id)
            ->whereRaw('LOWER(floor) = ?', [strtolower($floor->name)])
            ->count();

        AuditLog::log(
            $request->user()?->id,
            'UPDATE_FLOOR',
            'FLOOR',
            "Pembaruan master lantai: {$floor->name} ({$floor->building?->name})."
        );

        return response()->json([
            'message' => 'Data lantai berhasil diperbarui.',
            'floor' => $floor,
        ]);
    }

    public function destroy(Request $request, $id)
    {
        self::ensureFloorSchema();

        if ($request->user()?->role !== 'admin') {
            return response()->json(['message' => 'Hanya Admin yang berwenang menghapus data Master Lantai.'], 403);
        }

        $floor = Floor::with('building')->findOrFail($id);
        $areaCount = Area::where('building_id', $floor->building_id)
            ->whereRaw('LOWER(floor) = ?', [strtolower($floor->name)])
            ->count();

        if ($areaCount > 0) {
            return response()->json([
                'message' => "Lantai \"{$floor->name}\" ({$floor->building?->name}) masih digunakan oleh {$areaCount} data Master Area. Nonaktifkan lantai jika tidak ingin ditampilkan lagi.",
            ], 422);
        }

        $label = "{$floor->name} ({$floor->building?->name})";
        $floor->delete();

        AuditLog::log(
            $request->user()?->id,
            'DELETE_FLOOR',
            'FLOOR',
            "Penghapusan master lantai: {$label} (ID: {$id})."
        );

        return response()->json(['message' => 'Data lantai berhasil dihapus.']);
    }

    public function bulkDestroy(Request $request)
    {
        self::ensureFloorSchema();

        $user = $request->user();
        if ($user?->role !== 'admin') {
            return response()->json(['message' => 'Hanya Admin yang berwenang menghapus data Master Lantai.'], 403);
        }

        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|distinct',
        ]);

        $ids = array_values(array_unique(array_map('intval', $validated['ids'])));
        $floors = Floor::with('building')->whereIn('id', $ids)->get();

        if ($floors->isEmpty()) {
            return response()->json(['message' => 'Data lantai yang dipilih tidak ditemukan.'], 422);
        }

        $areaCounts = Area::select('building_id', 'floor', DB::raw('COUNT(*) as total'))
            ->groupBy('building_id', 'floor')
            ->get()
            ->mapWithKeys(fn ($r) => [($r->building_id . '|' . strtolower(trim($r->floor))) => (int) $r->total]);

        $deletableIds = [];
        $deletableLabels = [];
        $blockedFloors = [];

        foreach ($floors as $fl) {
            $key = $fl->building_id . '|' . strtolower(trim($fl->name));
            $usedCount = $areaCounts->get($key, 0);
            if ($usedCount > 0) {
                $blockedFloors[] = [
                    'id' => $fl->id,
                    'name' => $fl->name,
                    'building_name' => $fl->building?->name ?? '-',
                    'areas_count' => $usedCount,
                    'active' => (bool) $fl->active,
                ];
            } else {
                $deletableIds[] = $fl->id;
                $deletableLabels[] = "{$fl->name} (" . ($fl->building?->name ?? '-') . ")";
            }
        }

        $deletedCount = 0;
        if (!empty($deletableIds)) {
            $deletedCount = DB::transaction(function () use ($deletableIds, $deletableLabels, $user) {
                $count = Floor::whereIn('id', $deletableIds)->delete();
                AuditLog::log(
                    $user->id,
                    'BULK_DELETE_FLOOR',
                    'FLOOR',
                    "{$count} master lantai dihapus sekaligus oleh {$user->name}: " . implode(', ', $deletableLabels) . '.'
                );
                return $count;
            });
        }

        $blockedCount = count($blockedFloors);
        if ($deletedCount === 0 && $blockedCount > 0) {
            $names = implode(', ', array_map(fn ($f) => "{$f['name']} ({$f['building_name']})", $blockedFloors));
            return response()->json([
                'message' => "Penghapusan dicegah karena {$blockedCount} lantai masih digunakan oleh data Master Area: {$names}.",
                'deleted_count' => 0,
                'deleted_ids' => [],
                'blocked_floors' => $blockedFloors,
            ], 422);
        }

        $message = "{$deletedCount} data lantai berhasil dihapus permanen.";
        if ($blockedCount > 0) {
            $names = implode(', ', array_map(fn ($f) => "{$f['name']} ({$f['building_name']})", $blockedFloors));
            $message .= " Namun {$blockedCount} lantai tidak dapat dihapus karena masih memiliki data area terkait: {$names}.";
        }

        return response()->json([
            'message' => $message,
            'deleted_count' => $deletedCount,
            'deleted_ids' => $deletableIds,
            'blocked_floors' => $blockedFloors,
        ]);
    }

    public function bulkDeactivate(Request $request)
    {
        self::ensureFloorSchema();

        $user = $request->user();
        if ($user?->role !== 'admin') {
            return response()->json(['message' => 'Hanya Admin yang berwenang menonaktifkan data Master Lantai.'], 403);
        }

        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|distinct',
        ]);

        $ids = array_values(array_unique(array_map('intval', $validated['ids'])));
        $targets = Floor::with('building')->whereIn('id', $ids)->get();
        if ($targets->isEmpty()) {
            return response()->json(['message' => 'Data lantai yang dipilih tidak ditemukan.'], 422);
        }

        $foundIds = $targets->pluck('id')->all();
        $updated = Floor::whereIn('id', $foundIds)->update(['active' => false]);

        $labels = $targets->map(fn ($f) => "{$f->name} (" . ($f->building?->name ?? '-') . ")")->implode(', ');
        AuditLog::log(
            $user->id,
            'BULK_DEACTIVATE_FLOOR',
            'FLOOR',
            "{$updated} master lantai dinonaktifkan oleh {$user->name}: {$labels}."
        );

        return response()->json([
            'message' => "{$updated} data lantai berhasil dinonaktifkan.",
            'deactivated_count' => $updated,
        ]);
    }
}
