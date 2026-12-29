<?php

namespace App\Http\Controllers;

use App\Models\Area;
use App\Models\AuditLog;
use App\Models\Floor;
use App\Models\SecurityCheckItem;
use App\Models\SecurityLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AreaController extends Controller
{
    public function index(Request $request)
    {
        SecurityChecklistController::ensureChecklistSchema();

        // Auto-heal hanya jika masih ada area tanpa building_id
        if (Area::whereNull('building_id')->exists()) {
            $defaultBuildingId = \App\Models\Building::where('name', 'like', '%Graha Nusa Tiga%')->value('id') 
                ?: (\App\Models\Building::first()?->id ?: 1);
            Area::whereNull('building_id')->update(['building_id' => $defaultBuildingId]);
        }

        $query = Area::with('building');

        if ($request->boolean('active_only', false)) {
            $query->where('active', true);
        }

        if ($request->filled('building_id') && $request->building_id !== 'all') {
            $query->where('building_id', $request->building_id);
        }

        if ($request->filled('floor') && $request->floor !== 'all') {
            $query->where('floor', $request->floor);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $like = \Illuminate\Support\Facades\DB::connection()->getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($q) use ($search, $like) {
                $q->where('name', $like, "%{$search}%")
                  ->orWhere('floor', $like, "%{$search}%")
                  ->orWhere('description', $like, "%{$search}%")
                  ->orWhereHas('building', function ($bq) use ($search, $like) {
                      $bq->where('name', $like, "%{$search}%");
                  });
            });
        }

        $areas = $query->orderBy('floor')->orderBy('name')->get();

        return response()->json($areas);
    }

    public function store(Request $request)
    {
        $request->validate([
            'building_id' => 'nullable|exists:buildings,id',
            'name' => 'required|string|max:255',
            'floor' => 'required|string|max:100',
            'description' => 'nullable|string',
            'active' => 'boolean',
        ]);

        $buildingId = $request->filled('building_id') ? $request->building_id : (
            \App\Models\Building::where('name', 'like', '%Graha Nusa Tiga%')->value('id') 
            ?: (\App\Models\Building::first()?->id ?: 1)
        );

        $area = Area::create([
            'building_id' => $buildingId,
            'name' => $request->name,
            'floor' => trim($request->floor),
            'description' => $request->description,
            'active' => $request->boolean('active', true),
        ]);

        FloorController::ensureFloorSchema();
        $floorExists = Floor::where('building_id', $buildingId)
            ->whereRaw('LOWER(name) = ?', [strtolower(trim($request->floor))])
            ->exists();
        if (!$floorExists) {
            Floor::create([
                'building_id' => $buildingId,
                'name' => trim($request->floor),
                'description' => "Tingkat " . trim($request->floor),
                'active' => true,
            ]);
        }

        $area->load('building');

        AuditLog::log(
            $request->user()?->id,
            'CREATE_AREA',
            'AREA',
            "Penambahan area monitoring baru: {$area->name} ({$area->floor})."
        );

        return response()->json([
            'message' => 'Area monitoring berhasil ditambahkan.',
            'area' => $area,
        ], 201);
    }

    public function update(Request $request, $id)
    {
        $area = Area::findOrFail($id);

        $request->validate([
            'building_id' => 'nullable|exists:buildings,id',
            'name' => 'sometimes|required|string|max:255',
            'floor' => 'sometimes|required|string|max:100',
            'description' => 'nullable|string',
            'active' => 'boolean',
        ]);

        $area->update($request->only(['building_id', 'name', 'floor', 'description', 'active']));
        $area->load('building');

        AuditLog::log(
            $request->user()?->id,
            'UPDATE_AREA',
            'AREA',
            "Pembaruan area monitoring: {$area->name}."
        );

        return response()->json([
            'message' => 'Area monitoring berhasil diperbarui.',
            'area' => $area,
        ]);
    }

    public function destroy(Request $request, $id)
    {
        if ($request->user()?->role !== 'admin') {
            return response()->json([
                'message' => 'Hanya Admin yang berwenang menghapus data Master Area.'
            ], 403);
        }

        $area = Area::findOrFail($id);
        $hasLogs = SecurityLog::where('area_id', $area->id)->exists();
        $hasChecklistItems = SecurityCheckItem::where('area_id', $area->id)->exists();

        if ($hasLogs || $hasChecklistItems) {
            return response()->json([
                'message' => "Area \"{$area->name}\" ({$area->floor}) tidak dapat dihapus permanen karena sudah digunakan dalam riwayat pemeriksaan Security Book. Nonaktifkan area ini jika tidak lagi digunakan.",
            ], 422);
        }

        $name = $area->name;
        $area->delete();

        AuditLog::log(
            $request->user()?->id,
            'DELETE_AREA',
            'AREA',
            "Penghapusan area monitoring: {$name} (ID: {$id})."
        );

        return response()->json(['message' => 'Area monitoring berhasil dihapus.']);
    }

    public function bulkDestroy(Request $request)
    {
        $user = $request->user();
        if ($user?->role !== 'admin') {
            return response()->json([
                'message' => 'Hanya Admin yang berwenang menghapus data Master Area.'
            ], 403);
        }

        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|distinct',
        ]);

        $ids = array_values(array_unique(array_map('intval', $validated['ids'])));
        $areas = Area::whereIn('id', $ids)->get();

        if ($areas->isEmpty()) {
            return response()->json([
                'message' => 'Data area yang dipilih tidak ditemukan atau sudah dihapus sebelumnya.',
            ], 422);
        }

        $foundIds = $areas->pluck('id')->all();

        // Check relation usage in both Daily Checklist & Legacy Security Logs using single queries
        $usedByLogs = SecurityLog::whereIn('area_id', $foundIds)->pluck('area_id')->flip();
        $usedByChecklists = Schema::hasTable('security_check_items')
            ? SecurityCheckItem::whereIn('area_id', $foundIds)->pluck('area_id')->flip()
            : collect();

        $deletableIds = [];
        $deletableLabels = [];
        $blockedAreas = [];

        foreach ($areas as $area) {
            $isUsed = $usedByLogs->has($area->id) || $usedByChecklists->has($area->id);
            if ($isUsed) {
                $blockedAreas[] = [
                    'id' => $area->id,
                    'name' => $area->name,
                    'floor' => $area->floor,
                    'active' => (bool) $area->active,
                ];
            } else {
                $deletableIds[] = $area->id;
                $deletableLabels[] = "{$area->name} ({$area->floor})";
            }
        }

        $deletedCount = 0;
        if (!empty($deletableIds)) {
            $deletedCount = DB::transaction(function () use ($deletableIds, $deletableLabels, $user) {
                $count = Area::whereIn('id', $deletableIds)->delete();
                AuditLog::log(
                    $user->id,
                    'BULK_DELETE_AREA',
                    'AREA',
                    "{$count} area monitoring dihapus sekaligus oleh {$user->name}: " . implode(', ', $deletableLabels) . '.'
                );
                return $count;
            });
        }

        $blockedCount = count($blockedAreas);
        if ($deletedCount === 0 && $blockedCount > 0) {
            $names = implode(', ', array_map(fn ($a) => "{$a['name']} ({$a['floor']})", $blockedAreas));
            return response()->json([
                'message' => "Penghapusan dicegah karena {$blockedCount} area masih digunakan pada riwayat pemeriksaan Security Book: {$names}.",
                'deleted_count' => 0,
                'deleted_ids' => [],
                'blocked_areas' => $blockedAreas,
            ], 422);
        }

        $message = "{$deletedCount} data area / ruangan berhasil dihapus permanen.";
        if ($blockedCount > 0) {
            $names = implode(', ', array_map(fn ($a) => "{$a['name']} ({$a['floor']})", $blockedAreas));
            $message .= " Namun {$blockedCount} area tidak dapat dihapus karena masih memiliki riwayat pemeriksaan Security Book: {$names}.";
        }

        return response()->json([
            'message' => $message,
            'deleted_count' => $deletedCount,
            'deleted_ids' => $deletableIds,
            'blocked_areas' => $blockedAreas,
        ]);
    }

    public function bulkDeactivate(Request $request)
    {
        $user = $request->user();
        if ($user?->role !== 'admin') {
            return response()->json([
                'message' => 'Hanya Admin yang berwenang menonaktifkan data Master Area.'
            ], 403);
        }

        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|distinct',
        ]);

        $ids = array_values(array_unique(array_map('intval', $validated['ids'])));
        $targetAreas = Area::whereIn('id', $ids)->get();
        if ($targetAreas->isEmpty()) {
            return response()->json([
                'message' => 'Data area yang dipilih tidak ditemukan.',
            ], 422);
        }

        $foundIds = $targetAreas->pluck('id')->all();
        $updated = Area::whereIn('id', $foundIds)->update(['active' => false]);

        $areaNames = $targetAreas->map(fn ($a) => "{$a->name} ({$a->floor})")->implode(', ');
        AuditLog::log(
            $user->id,
            'BULK_DEACTIVATE_AREA',
            'AREA',
            "{$updated} area dinonaktifkan (soft delete) oleh {$user->name}: {$areaNames}."
        );

        return response()->json([
            'message' => "{$updated} area berhasil dinonaktifkan (riwayat pemeriksaan Security Book tetap aman).",
            'deactivated_count' => $updated,
        ]);
    }
}
