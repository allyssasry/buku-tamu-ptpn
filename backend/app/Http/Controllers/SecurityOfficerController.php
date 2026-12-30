<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\SecurityCheckSession;
use App\Models\SecurityOfficer;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SecurityOfficerController extends Controller
{
    private static bool $schemaChecked = false;

    /**
     * Ensure security_officers table exists and is seeded once if empty.
     */
    public static function ensureOfficerSchema(): void
    {
        if (self::$schemaChecked) {
            return;
        }
        self::$schemaChecked = true;

        try {
            if (!Schema::hasTable('security_officers')) {
                Schema::create('security_officers', function ($table) {
                    $table->id();
                    $table->string('name', 150);
                    $table->string('badge_number', 60)->nullable();
                    $table->string('position', 100)->nullable();
                    $table->string('phone', 50)->nullable();
                    $table->text('notes')->nullable();
                    $table->boolean('active')->default(true);
                    $table->timestamps();
                });
            }

            if (SecurityOfficer::count() === 0) {
                $seen = [];

                // Seed distinct officer names already recorded in checklist history
                if (Schema::hasTable('security_check_sessions')) {
                    $existingNames = SecurityCheckSession::whereNotNull('officer_name')
                        ->where('officer_name', '!=', '')
                        ->distinct()
                        ->pluck('officer_name');

                    foreach ($existingNames as $rawName) {
                        $clean = trim((string) $rawName);
                        $key = strtolower($clean);
                        if ($clean === '' || isset($seen[$key])) {
                            continue;
                        }
                        $seen[$key] = true;
                        SecurityOfficer::create([
                            'name' => $clean,
                            'position' => 'Petugas Security',
                            'active' => true,
                        ]);
                    }
                }

                // Fallback: seed from active security user accounts if still empty
                if (empty($seen)) {
                    $secUsers = User::where('role', 'security')->get(['name', 'phone']);
                    foreach ($secUsers as $su) {
                        $clean = trim((string) $su->name);
                        $key = strtolower($clean);
                        if ($clean === '' || isset($seen[$key])) {
                            continue;
                        }
                        $seen[$key] = true;
                        SecurityOfficer::create([
                            'name' => $clean,
                            'position' => 'Petugas Security',
                            'phone' => $su->phone,
                            'active' => true,
                        ]);
                    }
                }
            }
        } catch (\Throwable $e) {
            // Silently ignore concurrent table creation race
        }
    }

    public function index(Request $request)
    {
        self::ensureOfficerSchema();

        $query = SecurityOfficer::query();

        if ($request->boolean('active_only', false)) {
            $query->where('active', true);
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->search);
            $like = DB::connection()->getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($q) use ($search, $like) {
                $q->where('name', $like, "%{$search}%")
                  ->orWhere('badge_number', $like, "%{$search}%")
                  ->orWhere('position', $like, "%{$search}%")
                  ->orWhere('phone', $like, "%{$search}%")
                  ->orWhere('notes', $like, "%{$search}%");
            });
        }

        $officers = $query
            ->orderByDesc('active')
            ->orderBy('name')
            ->get();

        $sessionCounts = [];
        try {
            if (Schema::hasTable('security_check_sessions')) {
                $rows = DB::table('security_check_sessions')
                    ->whereNotNull('officer_name')
                    ->select(DB::raw('LOWER(TRIM(officer_name)) as officer_key'), DB::raw('COUNT(*) as total'))
                    ->groupBy(DB::raw('LOWER(TRIM(officer_name))'))
                    ->get();
                foreach ($rows as $row) {
                    $sessionCounts[$row->officer_key] = (int) $row->total;
                }
            }
        } catch (\Throwable $e) {
            $sessionCounts = [];
        }

        $officers->transform(function (SecurityOfficer $officer) use ($sessionCounts) {
            $key = strtolower(trim($officer->name));
            $officer->sessions_count = $sessionCounts[$key] ?? 0;
            return $officer;
        });

        return response()->json($officers);
    }

    public function store(Request $request)
    {
        self::ensureOfficerSchema();

        if ($request->user()?->role !== 'admin') {
            return response()->json(['message' => 'Hanya Super Admin yang berwenang menambah Master Security.'], 403);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:150',
            'badge_number' => 'nullable|string|max:60',
            'position' => 'nullable|string|max:100',
            'phone' => 'nullable|string|max:50',
            'notes' => 'nullable|string',
            'active' => 'boolean',
        ], [
            'name.required' => 'Nama petugas security wajib diisi.',
        ]);

        $name = trim($validated['name']);
        $exists = SecurityOfficer::whereRaw('LOWER(TRIM(name)) = ?', [strtolower($name)])->exists();
        if ($exists) {
            return response()->json([
                'message' => "Petugas security bernama \"{$name}\" sudah terdaftar di Master Security.",
            ], 422);
        }

        $officer = SecurityOfficer::create([
            'name' => $name,
            'badge_number' => $request->filled('badge_number') ? trim($request->badge_number) : null,
            'position' => $request->filled('position') ? trim($request->position) : null,
            'phone' => $request->filled('phone') ? trim($request->phone) : null,
            'notes' => $request->filled('notes') ? trim($request->notes) : null,
            'active' => $request->boolean('active', true),
        ]);

        $officer->sessions_count = 0;

        AuditLog::log(
            $request->user()?->id,
            'CREATE_SECURITY_OFFICER',
            'SECURITY_OFFICER',
            "Menambahkan master petugas security: {$officer->name}."
        );

        return response()->json([
            'message' => 'Data petugas security berhasil ditambahkan.',
            'officer' => $officer,
        ], 201);
    }

    public function update(Request $request, $id)
    {
        self::ensureOfficerSchema();

        if ($request->user()?->role !== 'admin') {
            return response()->json(['message' => 'Hanya Super Admin yang berwenang mengubah Master Security.'], 403);
        }

        $officer = SecurityOfficer::findOrFail($id);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:150',
            'badge_number' => 'nullable|string|max:60',
            'position' => 'nullable|string|max:100',
            'phone' => 'nullable|string|max:50',
            'notes' => 'nullable|string',
            'active' => 'boolean',
        ], [
            'name.required' => 'Nama petugas security wajib diisi.',
        ]);

        $newName = trim($validated['name'] ?? $officer->name);
        $duplicate = SecurityOfficer::whereRaw('LOWER(TRIM(name)) = ?', [strtolower($newName)])
            ->where('id', '!=', $id)
            ->exists();
        if ($duplicate) {
            return response()->json([
                'message' => "Petugas security bernama \"{$newName}\" sudah terdaftar di Master Security.",
            ], 422);
        }

        $officer->update([
            'name' => $newName,
            'badge_number' => $request->has('badge_number') ? ($request->filled('badge_number') ? trim($request->badge_number) : null) : $officer->badge_number,
            'position' => $request->has('position') ? ($request->filled('position') ? trim($request->position) : null) : $officer->position,
            'phone' => $request->has('phone') ? ($request->filled('phone') ? trim($request->phone) : null) : $officer->phone,
            'notes' => $request->has('notes') ? ($request->filled('notes') ? trim($request->notes) : null) : $officer->notes,
            'active' => $request->has('active') ? $request->boolean('active') : $officer->active,
        ]);

        $sessionsCount = 0;
        if (Schema::hasTable('security_check_sessions')) {
            $sessionsCount = SecurityCheckSession::whereRaw('LOWER(TRIM(officer_name)) = ?', [strtolower($officer->name)])->count();
        }
        $officer->sessions_count = $sessionsCount;

        AuditLog::log(
            $request->user()?->id,
            'UPDATE_SECURITY_OFFICER',
            'SECURITY_OFFICER',
            "Memperbarui master petugas security ID {$officer->id} ({$officer->name})."
        );

        return response()->json([
            'message' => 'Data petugas security berhasil diperbarui.',
            'officer' => $officer,
        ]);
    }

    public function destroy(Request $request, $id)
    {
        self::ensureOfficerSchema();

        if ($request->user()?->role !== 'admin') {
            return response()->json(['message' => 'Hanya Super Admin yang berwenang menghapus Master Security.'], 403);
        }

        $officer = SecurityOfficer::findOrFail($id);
        $hasSessions = Schema::hasTable('security_check_sessions')
            && SecurityCheckSession::whereRaw('LOWER(TRIM(officer_name)) = ?', [strtolower(trim($officer->name))])->exists();

        if ($hasSessions) {
            return response()->json([
                'message' => "Petugas \"{$officer->name}\" memiliki riwayat pemeriksaan Security Book. Nonaktifkan statusnya alih-alih menghapus permanen.",
            ], 422);
        }

        $name = $officer->name;
        $officer->delete();

        AuditLog::log(
            $request->user()?->id,
            'DELETE_SECURITY_OFFICER',
            'SECURITY_OFFICER',
            "Menghapus petugas security {$name} (ID: {$id})."
        );

        return response()->json(['message' => 'Data petugas security berhasil dihapus.']);
    }

    public function bulkDestroy(Request $request)
    {
        self::ensureOfficerSchema();

        $user = $request->user();
        if ($user?->role !== 'admin') {
            return response()->json(['message' => 'Hanya Super Admin yang berwenang menghapus Master Security.'], 403);
        }

        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|distinct',
        ]);

        $ids = array_values(array_unique(array_map('intval', $validated['ids'])));
        $officers = SecurityOfficer::whereIn('id', $ids)->get();

        if ($officers->isEmpty()) {
            return response()->json(['message' => 'Data petugas yang dipilih tidak ditemukan.'], 422);
        }

        $usedNamesSet = [];
        if (Schema::hasTable('security_check_sessions')) {
            $usedNames = SecurityCheckSession::whereNotNull('officer_name')->pluck('officer_name');
            foreach ($usedNames as $un) {
                $usedNamesSet[strtolower(trim((string) $un))] = true;
            }
        }

        $deletableIds = [];
        $deletableLabels = [];
        $blockedOfficers = [];

        foreach ($officers as $of) {
            if (isset($usedNamesSet[strtolower(trim($of->name))])) {
                $blockedOfficers[] = [
                    'id' => $of->id,
                    'name' => $of->name,
                    'active' => (bool) $of->active,
                ];
            } else {
                $deletableIds[] = $of->id;
                $deletableLabels[] = "{$of->name} (#{$of->id})";
            }
        }

        if (empty($deletableIds)) {
            $blockedNames = implode(', ', array_map(fn ($b) => $b['name'], $blockedOfficers));
            return response()->json([
                'message' => "Data tidak dapat dihapus karena masih memiliki riwayat pemeriksaan Security Book ({$blockedNames}). Gunakan opsi Nonaktifkan agar riwayat lama tetap aman.",
                'deleted_count' => 0,
                'deleted_ids' => [],
                'blocked_officers' => $blockedOfficers,
            ], 422);
        }

        $deletedCount = DB::transaction(function () use ($deletableIds, $deletableLabels, $user) {
            $count = SecurityOfficer::whereIn('id', $deletableIds)->delete();
            $labelText = implode(', ', array_slice($deletableLabels, 0, 10));
            if (count($deletableLabels) > 10) {
                $labelText .= ', ...';
            }
            AuditLog::log(
                $user->id,
                'BULK_DELETE_SECURITY_OFFICER',
                'SECURITY_OFFICER',
                "{$count} master petugas security dihapus sekaligus oleh {$user->name}: {$labelText}."
            );
            return $count;
        });

        $message = "{$deletedCount} data petugas security berhasil dihapus.";
        if (!empty($blockedOfficers)) {
            $blockedNames = implode(', ', array_map(fn ($b) => $b['name'], $blockedOfficers));
            $message .= " Sebagian data tidak dihapus karena sudah digunakan pada riwayat pemeriksaan: {$blockedNames}.";
        }

        return response()->json([
            'message' => $message,
            'deleted_count' => $deletedCount,
            'deleted_ids' => $deletableIds,
            'blocked_officers' => $blockedOfficers,
        ]);
    }

    public function bulkDeactivate(Request $request)
    {
        self::ensureOfficerSchema();

        $user = $request->user();
        if ($user?->role !== 'admin') {
            return response()->json(['message' => 'Hanya Super Admin yang berwenang menonaktifkan Master Security.'], 403);
        }

        $validated = $request->validate([
            'ids' => 'required|array|min:1',
            'ids.*' => 'integer|distinct',
        ]);

        $ids = array_values(array_unique(array_map('intval', $validated['ids'])));
        $updated = SecurityOfficer::whereIn('id', $ids)->update(['active' => false]);

        AuditLog::log(
            $user->id,
            'BULK_DEACTIVATE_SECURITY_OFFICER',
            'SECURITY_OFFICER',
            "{$updated} data petugas security dinonaktifkan oleh {$user->name}."
        );

        return response()->json([
            'message' => "{$updated} petugas security berhasil dinonaktifkan.",
            'updated_count' => $updated,
        ]);
    }
}
